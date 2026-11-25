import { configurePdfJsForNodeServer, pdfJsGetDocumentInit } from "@/lib/brain/pdfjs-server";
import { makeCineId, type CineScriptDocument } from "./cine-types";
import { buildScriptPages, type PositionedPage } from "./cine-script-structure";

/** Lee un PDF con capa de texto. No llama a ningún modelo y no reserva créditos. */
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
  return {
    id: makeCineId("cine_script_doc"),
    name,
    sourceKind: "pdf",
    extractedText,
    pages: pages.length ? pages : [{ index: 1, text: "", illegible: true }],
    ...(!extractedText.trim() ? { needsVisualAnalysis: true } : {}),
    importedAt: new Date().toISOString(),
  };
}
