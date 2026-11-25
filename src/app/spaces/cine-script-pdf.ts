import sharp from "sharp";
import { configurePdfJsForNodeServer, pdfJsGetDocumentInit } from "@/lib/brain/pdfjs-server";
import { extractPdfDocumentImagesWithPlacement } from "@/lib/pdf-scan/pdf-document-images";
import { assignCompositionPanels, alignSheetGrid } from "./cine-composition";
import { makeCineId, type CineCompositionPanel, type CineScriptDocument, type CineScriptPage } from "./cine-types";
import { buildScriptPages, readProductionDocument, type PositionedPage, type ProductionProposal } from "./cine-script-structure";
import { splitGridCells } from "./cine-universe-import";

/** Lee un PDF con capa de texto y recorta las viñetas del storyboard. No llama a ningún modelo y no reserva créditos. */
export async function extractProductionPdf(name: string, bytes: Uint8Array): Promise<CineScriptDocument> {
  const pdfjs = await configurePdfJsForNodeServer();
  const doc = await pdfjs.getDocument(pdfJsGetDocumentInit(Buffer.from(bytes)) as Parameters<typeof pdfjs.getDocument>[0]).promise;
  const positioned: PositionedPage[] = [];
  try {
    for (let index = 1; index <= doc.numPages; index += 1) {
      const page = await doc.getPage(index);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = content.items.flatMap((item) => {
        if (!("str" in item) || !item.str.trim() || !("transform" in item)) return [];
        return [{
          text: item.str,
          x: item.transform[4] ?? 0,
          y: viewport.height - (item.transform[5] ?? 0),
          width: "width" in item ? Number(item.width) || 0 : 0,
        }];
      });
      positioned.push({ index, width: viewport.width, height: viewport.height, items });
    }
  } finally {
    await doc.destroy();
  }
  const pages = buildScriptPages(positioned);
  const extractedText = pages.map((page) => page.text).filter(Boolean).join("\n\n");
  const compositionPanels = await compositionPanelsOf(name, bytes, pages, extractedText);
  return {
    id: makeCineId("cine_script_doc"),
    name,
    sourceKind: "pdf",
    extractedText,
    pages: pages.length ? pages : [{ index: 1, text: "", illegible: true }],
    ...(!extractedText.trim() ? { needsVisualAnalysis: true } : {}),
    ...(compositionPanels.length ? { compositionPanels } : {}),
    importedAt: new Date().toISOString(),
  };
}

function shotNumbersOf(pages: CineScriptPage[], proposal: ProductionProposal): string[] {
  return pages
    .filter((page) => proposal.pages.includes(page.index))
    .flatMap((page) => (page.table ?? []).slice(1))
    .map((row) => (row[0] || "").trim())
    .filter((item) => /^\d{1,2}$/.test(item));
}

async function compositionPanelsOf(name: string, bytes: Uint8Array, pages: CineScriptPage[], extractedText: string): Promise<CineCompositionPanel[]> {
  const read = readProductionDocument({ pages, extractedText });
  const targets = read.proposals.flatMap((proposal) => proposal.storyboardPage ? [proposal] : []);
  if (!targets.length) return [];
  const placed = await extractPdfDocumentImagesWithPlacement(Buffer.from(bytes), {
    dpi: 72,
    maxPages: Math.max(...pages.map((page) => page.index), 1),
    maxImages: 24,
    pages: targets.flatMap((proposal) => proposal.storyboardPage ? [proposal.storyboardPage] : []),
  });
  const panels: CineCompositionPanel[] = [];
  for (const proposal of targets) {
    const image = placed.find((item) => item.page === proposal.storyboardPage && item.width >= 900);
    if (!image) continue;
    const cells = await cropSheet(image.buffer);
    const sources = cells.length ? cells : [await wholeSheet(image.buffer, image.width, image.height)];
    panels.push(...assignCompositionPanels({
      documentName: name,
      proposalTitle: proposal.title,
      chapterTitle: proposal.chapterTitle,
      page: image.page,
      shotNumbers: shotNumbersOf(pages, proposal),
      cells: sources.map((cell) => ({
        assetId: `data:image/jpeg;base64,${cell.buffer.toString("base64")}`,
        width: cell.width,
        height: cell.height,
      })),
    }));
  }
  return panels;
}

async function wholeSheet(buffer: Buffer, width: number, height: number): Promise<{ buffer: Buffer; width: number; height: number }> {
  const jpeg = await sharp(buffer).jpeg({ quality: 84 }).toBuffer();
  const meta = await sharp(jpeg).metadata();
  return { buffer: jpeg, width: meta.width ?? width, height: meta.height ?? height };
}

async function cropSheet(buffer: Buffer): Promise<Array<{ buffer: Buffer; width: number; height: number }>> {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const corner = pixel(data, info.width, 2, 2);
  const isBackground = (x: number, y: number) => {
    const sample = pixel(data, info.width, x, y);
    return Math.abs(sample[0] - corner[0]) < 28 && Math.abs(sample[1] - corner[1]) < 28 && Math.abs(sample[2] - corner[2]) < 28;
  };
  const detected = splitGridCells(info.width, info.height, isBackground)
    .filter((cell) => cell.w < info.width * 0.8 && cell.h < info.height * 0.8);
  const cells = alignSheetGrid(detected);
  if (cells.length < 2) return [];
  const crops: Array<{ buffer: Buffer; width: number; height: number }> = [];
  for (const cell of cells) {
    const left = Math.max(0, Math.floor(cell.x));
    const top = Math.max(0, Math.floor(cell.y));
    const width = Math.min(info.width - left, Math.floor(cell.w));
    const height = Math.min(info.height - top, Math.floor(cell.h));
    if (width < 16 || height < 16) continue;
    const jpeg = await sharp(buffer).extract({ left, top, width, height }).jpeg({ quality: 84 }).toBuffer();
    const meta = await sharp(jpeg).metadata();
    crops.push({ buffer: jpeg, width: meta.width ?? width, height: meta.height ?? height });
  }
  return crops.length >= 2 ? crops : [];
}

function pixel(data: Buffer, width: number, x: number, y: number): [number, number, number] {
  const clampedX = Math.max(0, Math.min(width - 1, x));
  const clampedY = Math.max(0, Math.min(Math.floor(data.length / (width * 4)) - 1, y));
  const offset = (clampedY * width + clampedX) * 4;
  return [data[offset] ?? 255, data[offset + 1] ?? 255, data[offset + 2] ?? 255];
}

