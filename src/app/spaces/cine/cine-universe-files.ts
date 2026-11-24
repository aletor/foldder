import JSZip from "jszip";
import { extractDocxBytes } from "../cine-script-extract";
import type { UniverseExtractImage, UniverseExtractLabel } from "../cine-universe-import";

export type UniverseFileExtract = {
  sourceName: string;
  sourceKind: "pdf" | "image" | "docx";
  pages: Array<{ page: number; labels: UniverseExtractLabel[] }>;
  images: UniverseExtractImage[];
};

async function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function imageSize(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth || 1, height: image.naturalHeight || 1 });
    image.onerror = () => resolve({ width: 1, height: 1 });
    image.src = src;
  });
}

export async function readUniverseFiles(files: File[]): Promise<UniverseFileExtract> {
  const pages: UniverseFileExtract["pages"] = [];
  const images: UniverseExtractImage[] = [];
  const names: string[] = [];
  let sourceKind: UniverseFileExtract["sourceKind"] = "image";
  let page = 1;

  for (const file of files) {
    names.push(file.name);
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      sourceKind = "pdf";
      const extracted = await readPdf(file);
      const offset = page - 1;
      pages.push(...extracted.pages.map((item) => ({ ...item, page: item.page + offset })));
      images.push(...extracted.images.map((item) => ({ ...item, page: item.page + offset })));
      page += extracted.pages.length || 1;
      continue;
    }
    if (file.name.toLowerCase().endsWith(".docx")) {
      sourceKind = sourceKind === "pdf" ? "pdf" : "docx";
      const extracted = await readDocx(file, page);
      pages.push(...extracted.pages);
      images.push(...extracted.images);
      page += 1;
      continue;
    }
    if (!file.type.startsWith("image/")) continue;
    const assetId = await readDataUrl(file);
    const size = await imageSize(assetId);
    const stem = file.name.replace(/\.[^.]+$/, "");
    pages.push({ page, labels: stem ? [{ text: stem, x: 12, y: size.height + 12 }] : [] });
    images.push({ page, index: images.length + 1, x: 0, y: 0, w: size.width, h: size.height, width: size.width, height: size.height, assetId });
    page += 1;
  }

  return { sourceName: names.join(", ") || "universo", sourceKind, pages, images };
}

async function readPdf(file: File): Promise<UniverseFileExtract> {
  const data = await readDataUrl(file);
  const response = await fetch("/api/spaces/cine/universe-extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: file.name, data }),
  });
  const payload = await response.json().catch(() => ({})) as { error?: string; pages?: UniverseFileExtract["pages"]; images?: UniverseExtractImage[] };
  if (!response.ok) throw new Error(payload.error || "No se ha podido leer el PDF.");
  return { sourceName: file.name, sourceKind: "pdf", pages: payload.pages ?? [], images: payload.images ?? [] };
}

async function readDocx(file: File, page: number): Promise<Pick<UniverseFileExtract, "pages" | "images">> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const document = await extractDocxBytes(file.name, bytes);
  const labels = document.extractedText.split("\n").filter(Boolean).slice(0, 40).map((text, index) => ({ text, x: 12, y: 24 + index * 18 }));
  const zip = await JSZip.loadAsync(bytes);
  const media = zip.file(/word\/media\/.+\.(png|jpe?g|webp)$/i);
  const images: UniverseExtractImage[] = [];
  for (const entry of media) {
    const base64 = await entry.async("base64");
    const mime = entry.name.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
    const assetId = `data:${mime};base64,${base64}`;
    const size = await imageSize(assetId);
    images.push({ page, index: images.length + 1, x: images.length * 20, y: 0, w: size.width, h: size.height, width: size.width, height: size.height, assetId });
  }
  return { pages: [{ page, labels }], images };
}
