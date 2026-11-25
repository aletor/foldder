import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { parseGeminiUsageMetadata, recordApiUsage } from "@/lib/api-usage";
import { ApiServiceDisabledError, assertApiServiceEnabled } from "@/lib/api-usage-controls";
import { estimateGeminiUsd } from "@/lib/pricing-config";
import { requireSpacesAuthUser } from "@/lib/spaces-access-control";
import {
  releaseApiWalletChargeOnError,
  reserveApiWalletCharge,
  reserveUsdToMicros,
  walletGateErrorResponse,
  type ApiWalletCharge,
} from "@/lib/wallet-api-gate";
import { GEMINI_VISION_ANALYSIS_SERVICE_ID } from "@/lib/brain/brain-vision-usage";
import {
  extractUniverseVisionJson,
  sanitizeUniverseVision,
  universeVisionEstimateUsd,
  universeVisionPrompt,
  UNIVERSE_VISION_MAX_IMAGES,
  UNIVERSE_VISION_MODEL,
  UNIVERSE_VISION_ROUTE,
  type UniverseVisionBody,
} from "@/app/spaces/cine-universe-vision";

function geminiResponseText(response: unknown): { text: string; finishReason?: string } {
  const row = response && typeof response === "object" ? response as {
    text?: string;
    candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string }> } }>;
  } : {};
  const direct = typeof row.text === "string" ? row.text : "";
  if (direct.trim()) return { text: direct, finishReason: row.candidates?.[0]?.finishReason };
  const parts = row.candidates?.[0]?.content?.parts ?? [];
  const joined = parts.map((part) => part.text || "").filter(Boolean).join("\n");
  return { text: joined, finishReason: row.candidates?.[0]?.finishReason };
}

export const runtime = "nodejs";
export const maxDuration = 120;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

async function jpeg(dataUrl: string): Promise<string | null> {
  const match = /^data:image\/[a-zA-Z0-9.+-]+;base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!match) return null;
  const source = Buffer.from(match[1].replace(/\s/g, ""), "base64");
  if (!source.length) return null;
  const resized = await sharp(source).rotate().resize({ width: 768, height: 768, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
  return resized.toString("base64");
}

/**
 * Una llamada de visión sobre las imágenes ya extraídas.
 * No genera imágenes. No reintenta. La confirmación de coste ocurre antes, en el cliente.
 */
export async function POST(request: NextRequest) {
  let walletCharge: ApiWalletCharge | null = null;
  let releaseWalletOnError = true;
  try {
    await assertApiServiceEnabled("gemini-vision-analysis");
    const auth = await requireSpacesAuthUser(request);
    if (!auth.ok) return auth.response;
    const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY)?.trim();
    if (!apiKey) return NextResponse.json({ error: "GEMINI_API_KEY no configurada." }, { status: 503 });

    const body = asRecord(await request.json().catch(() => null));
    const images = (Array.isArray(body.images) ? body.images : []).slice(0, UNIVERSE_VISION_MAX_IMAGES).flatMap((entry) => {
      const row = asRecord(entry);
      const dataUrl = typeof row.dataUrl === "string" ? row.dataUrl : "";
      const index = typeof row.index === "number" ? row.index : Number(row.index);
      if (!dataUrl.startsWith("data:image") || !Number.isFinite(index)) return [];
      return [{
        index,
        page: typeof row.page === "number" ? row.page : 1,
        x: typeof row.x === "number" ? row.x : 0,
        y: typeof row.y === "number" ? row.y : 0,
        w: typeof row.w === "number" ? row.w : 1,
        h: typeof row.h === "number" ? row.h : 1,
        dataUrl,
      }];
    });
    if (!images.length) return NextResponse.json({ error: "No hay imágenes para analizar." }, { status: 400 });

    const prepared: Array<{ index: number; page: number; x: number; y: number; w: number; h: number; data: string }> = [];
    for (const image of images) {
      const data = await jpeg(image.dataUrl);
      if (data) prepared.push({ index: image.index, page: image.page, x: image.x, y: image.y, w: image.w, h: image.h, data });
    }
    if (!prepared.length) return NextResponse.json({ error: "No he podido preparar las imágenes." }, { status: 400 });

    const visionBody: UniverseVisionBody = {
      images: prepared.map((image) => ({ ...image, dataUrl: "data:image/jpeg;base64,prepared" })),
      pages: (Array.isArray(body.pages) ? body.pages : []).flatMap((entry) => {
        const row = asRecord(entry);
        return typeof row.page === "number" && typeof row.text === "string" && row.text.trim() ? [{ page: row.page, text: row.text.slice(0, 1500) }] : [];
      }),
      existing: (Array.isArray(body.existing) ? body.existing : []).flatMap((entry) => {
        const row = asRecord(entry);
        const name = typeof row.name === "string" ? row.name.trim() : "";
        if (!name) return [];
        return [{ kind: typeof row.kind === "string" ? row.kind : "character", name, locked: row.locked === true }];
      }),
      known: (Array.isArray(body.known) ? body.known : []).flatMap((entry) => typeof entry === "string" && entry.trim() ? [entry.trim().slice(0, 80)] : []).slice(0, 40),
    };
    const prompt = universeVisionPrompt(visionBody);
    const estimatedCostUsd = universeVisionEstimateUsd(prepared.length);
    walletCharge = await reserveApiWalletCharge({
      req: request,
      userEmail: auth.user.email,
      serviceId: GEMINI_VISION_ANALYSIS_SERVICE_ID,
      provider: "gemini",
      route: UNIVERSE_VISION_ROUTE,
      maxCostMicros: reserveUsdToMicros(estimatedCostUsd, { multiplier: 1.5 }),
      metadata: { model: UNIVERSE_VISION_MODEL, images: prepared.length },
    });

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: UNIVERSE_VISION_MODEL,
      contents: [{
        role: "user",
        parts: [
          { text: prompt },
          ...prepared.map((image) => ({ inlineData: { mimeType: "image/jpeg", data: image.data } })),
        ],
      }],
      config: {
        systemInstruction: "Eres un director de arte. Respondes solo con JSON. No inventas personalidad ni pides generar imágenes.",
        temperature: 0.2,
      },
    });
    const usage = parseGeminiUsageMetadata(response);
    const actualCostUsd = usage
      ? estimateGeminiUsd(UNIVERSE_VISION_MODEL, usage.inputTokens ?? 0, usage.outputTokens ?? 0)
      : estimatedCostUsd;

    const { text: responseText, finishReason } = geminiResponseText(response);
    const parsed = extractUniverseVisionJson(responseText);
    const reading = sanitizeUniverseVision(parsed);
    if (!reading) {
      const parsedRow = parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed as Record<string, unknown>
        : {};
      const sampleList = (value: unknown) => Array.isArray(value)
        ? value.slice(0, 2).map((entry) => {
          if (!entry || typeof entry !== "object") return typeof entry;
          const row = entry as Record<string, unknown>;
          return {
            keys: Object.keys(row).slice(0, 10),
            nameType: typeof (row.name ?? row.nombre),
            viewsType: Array.isArray(row.views) ? `array:${row.views.length}` : typeof row.views,
            imagesType: Array.isArray(row.images) ? `array:${row.images.length}` : typeof (row.images ?? row.image),
          };
        })
        : typeof value;
      console.warn("[cine/universe-vision] unreadable response", {
        finishReason: finishReason || null,
        textChars: responseText.length,
        parsedKeys: Object.keys(parsedRow).slice(0, 12).join(",") || "null",
        characters: sampleList(parsedRow.characters),
        locations: sampleList(parsedRow.locations),
        props: sampleList(parsedRow.props),
        directionType: typeof parsedRow.direction,
      });
      const reason = !responseText.trim()
        ? `Gemini no devolvió texto utilizable${finishReason ? ` (${finishReason})` : ""}. No se reintenta.`
        : "La respuesta visual no se pudo interpretar. No se reintenta.";
      // Liberar reserva: la llamada falló al interpretar; no capturar ni reintentar.
      await releaseApiWalletChargeOnError(walletCharge, new Error(reason));
      releaseWalletOnError = false;
      return NextResponse.json({ error: reason }, { status: 422 });
    }

    releaseWalletOnError = false;
    await walletCharge?.capture({
      actualCostUsd,
      metadata: { model: UNIVERSE_VISION_MODEL, images: prepared.length },
    });
    await recordApiUsage({
      provider: "gemini",
      userEmail: auth.user.email,
      serviceId: GEMINI_VISION_ANALYSIS_SERVICE_ID,
      route: UNIVERSE_VISION_ROUTE,
      model: UNIVERSE_VISION_MODEL,
      operation: "cine_universe_vision",
      inputTokens: usage?.inputTokens,
      outputTokens: usage?.outputTokens,
      totalTokens: usage?.totalTokens,
    });

    return NextResponse.json({ reading });
  } catch (error: unknown) {
    if (error instanceof ApiServiceDisabledError) {
      return NextResponse.json({ error: `API bloqueada en admin: ${error.label}` }, { status: 423 });
    }
    if (releaseWalletOnError) await releaseApiWalletChargeOnError(walletCharge, error);
    const walletResponse = walletGateErrorResponse(error);
    if (walletResponse) return walletResponse;
    const message = error instanceof Error ? error.message : "El análisis visual se ha detenido.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
