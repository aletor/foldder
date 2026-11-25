import { NextRequest, NextResponse } from "next/server";
import { requireSpacesAuthUser } from "@/lib/spaces-access-control";
import { extractProductionPdf } from "@/app/spaces/cine-script-pdf";

export const runtime = "nodejs";

const MAX_BYTES = 12_000_000;

/** Lectura local de un PDF de guion. No llama a un modelo y no reserva créditos. */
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
  try {
    const document = await extractProductionPdf(body?.name || "Guion.pdf", new Uint8Array(buffer));
    return NextResponse.json({ document });
  } catch {
    return NextResponse.json({ error: "No he podido leer el PDF. Puedes pegar el texto. No se ha creado ningún plano." }, { status: 422 });
  }
}
