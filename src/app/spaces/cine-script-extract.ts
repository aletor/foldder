import JSZip from "jszip";
import {
  makeCineId,
  type CineScriptDocument,
  type CineScriptPage,
  type CineScriptSourceKind,
} from "./cine-types";

function documentFromPages(name: string, sourceKind: CineScriptSourceKind, pages: CineScriptPage[], origin?: string): CineScriptDocument {
  const extractedText = pages.map((page) => page.text).filter(Boolean).join("\n\n");
  const needsVisual = sourceKind === "image" || (sourceKind === "pdf" && !extractedText.trim());
  return {
    id: makeCineId("cine_script_doc"),
    name,
    sourceKind,
    origin,
    extractedText,
    pages,
    ...(needsVisual ? { needsVisualAnalysis: true } : {}),
    importedAt: new Date().toISOString(),
  };
}

function splitPages(text: string): string[] {
  const chunks = text.split(/\f|\n---\s*p[aá]gina\s*---\n/i).map((chunk) => chunk.replace(/\s+$/u, ""));
  return chunks.length ? chunks : [text];
}

export function extractPlainScript(name: string, text: string, sourceKind: "text" | "markdown" | "connected" = "text", origin?: string): CineScriptDocument {
  const pages = splitPages(text).map((page, index) => ({ index: index + 1, text: page }));
  return documentFromPages(name, sourceKind, pages, origin);
}

/** PDF sin comprimir: cada página es un flujo con cadenas `(texto) Tj`. La extracción local no llama a ningún modelo. */
export function buildLiteralPdf(pages: string[]): Uint8Array {
  const pageIds: number[] = [];
  const rest: Array<{ id: number; body: string }> = [];
  let id = 4;
  for (const page of pages) {
    const contentId = id++;
    const pageId = id++;
    pageIds.push(pageId);
    const lines = page.split("\n").map((line) => line.replace(/[()\\]/g, " ")).slice(0, 48);
    const commands = ["BT /F1 11 Tf 48 760 Td"];
    lines.forEach((line, index) => {
      if (index > 0) commands.push("0 -16 Td");
      commands.push(`(${line}) Tj`);
    });
    commands.push("ET");
    const stream = commands.join("\n");
    rest.push({ id: contentId, body: `<< /Length ${stream.length} >> stream\n${stream}\nendstream` });
    rest.push({ id: pageId, body: `<< /Type /Page /Parent 3 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 2 0 R >> >> >>` });
  }
  const objects = [
    { id: 1, body: "<< /Type /Catalog /Pages 3 0 R >>" },
    { id: 2, body: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>" },
    { id: 3, body: `<< /Type /Pages /Kids [${pageIds.map((pageId) => `${pageId} 0 R`).join(" ")}] /Count ${pageIds.length} >>` },
    ...rest,
  ].sort((a, b) => a.id - b.id);
  let body = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(body.length);
    body += `${object.id} 0 obj ${object.body} endobj\n`;
  }
  const xrefAt = body.length;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index += 1) {
    xref += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  body += `${xref}trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  return new TextEncoder().encode(body);
}

export function extractPdfBytes(name: string, bytes: Uint8Array): CineScriptDocument {
  const source = new TextDecoder("latin1").decode(bytes);
  const pages: CineScriptPage[] = [];
  const streams = source.match(/stream\r?\n([\s\S]*?)endstream/g) ?? [];
  streams.forEach((stream) => {
    const lines: string[] = [];
    for (const match of stream.matchAll(/\(([^)]*)\)\s*Tj/g)) lines.push(match[1] ?? "");
    const text = lines.join("\n").trim();
    if (!text) return;
    pages.push({ index: pages.length + 1, text });
  });
  return documentFromPages(name, "pdf", pages.length ? pages : [{ index: 1, text: "", illegible: true }]);
}

function cellText(xml: string): string {
  return [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((match) => match[1] ?? "").join("").replace(/\s+/g, " ").trim();
}

export function extractDocxXml(xml: string): CineScriptPage[] {
  const pages: CineScriptPage[] = [{ index: 1, text: "", table: [] }];
  const tokens = xml.split(/(<w:tbl[\s\S]*?<\/w:tbl>|<w:p[\s\S]*?<\/w:p>|<w:br[^>]*w:type="page"[^>]*\/>)/g);
  for (const token of tokens) {
    if (/w:type="page"/.test(token)) {
      pages.push({ index: pages.length + 1, text: "", table: [] });
      continue;
    }
    const page = pages[pages.length - 1]!;
    if (token.startsWith("<w:tbl")) {
      const rows = [...token.matchAll(/<w:tr[\s\S]*?<\/w:tr>/g)].map((row) =>
        [...row[0].matchAll(/<w:tc[\s\S]*?<\/w:tc>/g)].map((cell) => cellText(cell[0])),
      );
      page.table = [...(page.table ?? []), ...rows];
      page.text = [page.text, ...rows.map((row) => row.join(" | "))].filter(Boolean).join("\n");
      continue;
    }
    if (token.startsWith("<w:p")) {
      const line = cellText(token);
      if (line) page.text = [page.text, line].filter(Boolean).join("\n");
    }
  }
  return pages.map((page) => ({ ...page, table: page.table?.length ? page.table : undefined }));
}

export async function extractDocxBytes(name: string, bytes: Uint8Array): Promise<CineScriptDocument> {
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file("word/document.xml")?.async("string");
  const pages = xml ? extractDocxXml(xml) : [{ index: 1, text: "", illegible: true }];
  return documentFromPages(name, "docx", pages);
}

export function extractImageScript(name: string, images: Array<{ assetId: string }>): CineScriptDocument {
  const pages = images.map((image, index) => ({
    index: index + 1,
    text: "",
    imageAssetId: image.assetId,
    illegible: true,
  }));
  return documentFromPages(name, "image", pages);
}

export function attachVisualTranscript(document: CineScriptDocument, transcript: string): CineScriptDocument {
  const pages = document.pages.length ? document.pages.map((page, index) => index === 0 ? { ...page, text: transcript, illegible: false } : page) : [{ index: 1, text: transcript }];
  return { ...document, id: makeCineId("cine_script_doc"), extractedText: transcript, pages, needsVisualAnalysis: false };
}

export async function extractScriptFile(name: string, bytes: Uint8Array): Promise<CineScriptDocument> {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return extractPdfBytes(name, bytes);
  if (lower.endsWith(".docx")) return extractDocxBytes(name, bytes);
  if (/\.(png|jpe?g|webp|gif)$/.test(lower)) return extractImageScript(name, [{ assetId: name }]);
  const text = new TextDecoder("utf-8").decode(bytes);
  return extractPlainScript(name, text, lower.endsWith(".md") ? "markdown" : "text");
}
