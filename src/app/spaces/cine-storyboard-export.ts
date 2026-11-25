import { jsPDF } from "jspdf";
import JSZip from "jszip";
import type { StoryboardExportShot } from "./cine-storyboard";

function line(doc: jsPDF, text: string, x: number, y: number, width: number): number {
  const rows = doc.splitTextToSize(text || "—", width) as string[];
  doc.text(rows, x, y);
  return y + rows.length * 5;
}

export function storyboardPdfBytes(shots: StoryboardExportShot[], mode: "compact" | "detailed", images?: Record<string, string>): Uint8Array {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = 210;
  const margin = 14;
  if (mode === "compact") {
    shots.forEach((shot, index) => {
      if (index > 0 && index % 4 === 0) doc.addPage();
      const slot = index % 4;
      const y = 16 + slot * 68;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text(`${String(shot.order).padStart(2, "0")}  ${shot.title}`, margin, y);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.text(`${shot.timecode} · ${shot.duration} s · ${shot.framing} · ${shot.camera}`, margin, y + 5);
      line(doc, shot.action, margin, y + 11, pageWidth - margin * 2 - 70);
      const image = images?.[`${shot.order}`];
      if (image) doc.addImage(image, "JPEG", pageWidth - margin - 62, y - 2, 62, 36);
      else doc.rect(pageWidth - margin - 62, y - 2, 62, 36);
    });
  } else {
    shots.forEach((shot, index) => {
      if (index > 0) doc.addPage();
      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.text(`Plano ${String(shot.order).padStart(2, "0")}`, margin, 20);
      doc.setFontSize(12);
      doc.text(shot.title, margin, 28);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      let y = 38;
      const fields = [
        `Timecode ${shot.timecode} · ${shot.duration} s`,
        `Encuadre ${shot.framing}`,
        `Cámara ${shot.camera}`,
        `Acción ${shot.action}`,
        `Locución ${shot.voiceOver}`,
        `Posproducción ${shot.postNotes}`,
      ];
      for (const field of fields) y = line(doc, field, margin, y, pageWidth - margin * 2) + 2;
      shot.images.forEach((image, imageIndex) => {
        const src = images?.[`${shot.order}-${image.label}`] || images?.[`${shot.order}`];
        const x = margin + (imageIndex % 2) * 92;
        const top = y + Math.floor(imageIndex / 2) * 58;
        if (src) doc.addImage(src, "JPEG", x, top, 86, 48);
        else doc.rect(x, top, 86, 48);
        doc.text(image.label, x, top + 54);
      });
    });
  }
  return new Uint8Array(doc.output("arraybuffer") as ArrayBuffer);
}

export function storyboardPdf(shots: StoryboardExportShot[], mode: "compact" | "detailed", images?: Record<string, string>): Blob {
  return new Blob([storyboardPdfBytes(shots, mode, images) as BlobPart], { type: "application/pdf" });
}

export async function storyboardZipBytes(shots: StoryboardExportShot[], files: Array<{ name: string; data: Blob | Uint8Array }>): Promise<Uint8Array> {
  const zip = new JSZip();
  const manifest = shots.map((shot) => [
    `${String(shot.order).padStart(2, "0")} ${shot.timecode} ${shot.duration}s`,
    shot.title,
    shot.action,
    shot.voiceOver,
    shot.postNotes,
  ].filter(Boolean).join("\n")).join("\n\n");
  zip.file("storyboard.txt", manifest);
  for (const file of files) zip.file(file.name, file.data);
  return zip.generateAsync({ type: "uint8array" });
}

export async function storyboardZip(shots: StoryboardExportShot[], files: Array<{ name: string; data: Blob | Uint8Array }>): Promise<Blob> {
  return new Blob([await storyboardZipBytes(shots, files) as BlobPart], { type: "application/zip" });
}
