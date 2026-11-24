import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { requireSpacesAuthUser } from "@/lib/spaces-access-control";
import { configurePdfJsForNodeServer, pdfJsGetDocumentInit } from "@/lib/brain/pdfjs-server";
import { extractPdfDocumentImagesWithPlacement } from "@/lib/pdf-scan/pdf-document-images";
import { splitGridCells } from "@/app/spaces/cine-universe-import";

export const runtime = "nodejs";

const MAX_BYTES = 12_000_000;
const MAX_IMAGES = 40;

type ExtractImage = {
  page: number;
  index: number;
  width: number;
  height: number;
  x: number;
  y: number;
  w: number;
  h: number;
  assetId: string;
  parentIndex?: number;
};

/** Lectura local del PDF. No llama a ningún modelo y no reserva créditos. */
export async function POST(request: NextRequest) {
  const authState = await requireSpacesAuthUser(request);
  if (!authState.ok) return authState.response;

  const body = await request.json().catch(() => null) as { name?: string; data?: string } | null;
  const encoded = typeof body?.data === "string" ? body.data.replace(/^data:application\/pdf;base64,/, "") : "";
  if (!encoded) return NextResponse.json({ error: "El PDF está vacío." }, { status: 400 });
  const buffer = Buffer.from(encoded, "base64");
  if (!buffer.length || buffer.length > MAX_BYTES) {
    return NextResponse.json({ error: "El PDF supera el tamaño que se puede leer en local." }, { status: 400 });
  }

  const pdfjs = await configurePdfJsForNodeServer();
  const doc = await pdfjs.getDocument(pdfJsGetDocumentInit(buffer) as Parameters<typeof pdfjs.getDocument>[0]).promise;
  const pageCount = doc.numPages;
  const pages: Array<{ page: number; labels: Array<{ text: string; x: number; y: number }> }> = [];
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const text = await page.getTextContent();
    const labels = text.items.flatMap((item) => {
      if (!("str" in item) || !item.str.trim() || !("transform" in item)) return [];
      return [{ text: item.str.trim(), x: item.transform[4] ?? 0, y: viewport.height - (item.transform[5] ?? 0) }];
    });
    pages.push({ page: pageNumber, labels });
  }
  await doc.destroy();

  const placed = await extractPdfDocumentImagesWithPlacement(buffer, { dpi: 72, maxPages: pageCount, maxImages: 80 });
  const images: ExtractImage[] = [];
  let index = 0;
  for (const source of placed) {
    if (images.length >= MAX_IMAGES) break;
    index += 1;
    const parentIndex = index;
    const parent = await jpegItem(source.buffer, { page: source.page, index, x: source.x, y: source.y, w: source.w, h: source.h });
    images.push(parent);
    const cells = await gridCells(source.buffer);
    for (const cell of cells) {
      if (images.length >= MAX_IMAGES) break;
      index += 1;
      const crop = await sharp(source.buffer).extract({ left: cell.x, top: cell.y, width: cell.w, height: cell.h }).jpeg({ quality: 92 }).toBuffer();
      const meta = await sharp(crop).metadata();
      images.push({
        page: source.page,
        index,
        parentIndex,
        width: meta.width ?? cell.w,
        height: meta.height ?? cell.h,
        x: source.x + (cell.x / (parent.width || 1)) * source.w,
        y: source.y + (cell.y / (parent.height || 1)) * source.h,
        w: (cell.w / (parent.width || 1)) * source.w,
        h: (cell.h / (parent.height || 1)) * source.h,
        assetId: `data:image/jpeg;base64,${crop.toString("base64")}`,
      });
    }
  }

  return NextResponse.json({ name: body?.name || "documento.pdf", pages, images });
}

async function jpegItem(buffer: Buffer, box: { page: number; index: number; x: number; y: number; w: number; h: number }): Promise<ExtractImage> {
  const jpeg = await sharp(buffer).jpeg({ quality: 92 }).toBuffer();
  const meta = await sharp(jpeg).metadata();
  return {
    ...box,
    width: meta.width ?? box.w,
    height: meta.height ?? box.h,
    assetId: `data:image/jpeg;base64,${jpeg.toString("base64")}`,
  };
}

async function gridCells(buffer: Buffer): Promise<Array<{ x: number; y: number; w: number; h: number }>> {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const corner = pixel(data, info.width, 2, 2);
  const isBackground = (x: number, y: number) => {
    const sample = pixel(data, info.width, x, y);
    return Math.abs(sample[0] - corner[0]) < 28 && Math.abs(sample[1] - corner[1]) < 28 && Math.abs(sample[2] - corner[2]) < 28;
  };
  let background = 0;
  let sampled = 0;
  for (let y = 0; y < info.height; y += 4) {
    for (let x = 0; x < info.width; x += 4) {
      sampled += 1;
      if (isBackground(x, y)) background += 1;
    }
  }
  const ratio = sampled ? background / sampled : 0;
  if (ratio < 0.28 || ratio > 0.9 || Math.min(info.width, info.height) < 700) return [];
  const cells = splitGridCells(info.width, info.height, isBackground);
  const narrow = cells.filter((cell) => cell.w < info.width * 0.75 && cell.h < info.height * 0.75);
  const pool = narrow.length >= 2 ? narrow : cells;
  const widths = pool.map((cell) => cell.w);
  const heights = pool.map((cell) => cell.h);
  const uniform = pool.length >= 2
    && Math.max(...widths) <= Math.min(...widths) * 1.8
    && Math.max(...heights) <= Math.min(...heights) * 1.8;
  if (!uniform) return [];
  return pool.map((cell) => ({
    x: Math.max(0, cell.x),
    y: Math.max(0, cell.y),
    w: Math.min(info.width - cell.x, cell.w),
    h: Math.min(info.height - cell.y, cell.h),
  })).filter((cell) => cell.w > 8 && cell.h > 8);
}

function pixel(data: Buffer, width: number, x: number, y: number): [number, number, number] {
  const offset = (y * width + x) * 4;
  return [data[offset] ?? 255, data[offset + 1] ?? 255, data[offset + 2] ?? 255];
}
