import { estimateGeminiUsd } from "@/lib/pricing-config";
import type { CineNodeData, CineUniverseImportItem, CineUniverseImportProposal } from "./cine-types";
import { absorbAnalyzedUniverse, type UniverseExtractImage } from "./cine-universe-import";

export const UNIVERSE_VISION_ROUTE = "/api/spaces/cine/universe-vision";
export const UNIVERSE_VISION_MODEL = "gemini-2.5-flash";
export const UNIVERSE_VISION_MAX_IMAGES = 16;
/** Tope operativo: 4 llamadas por confirmación. Lo que sobre queda pendiente, a la vista. */
export const UNIVERSE_VISION_MAX_BATCHES = 4;

const VIEWS = new Set(["front", "profile", "back", "three_quarter", "expression", "face", "wardrobe", "texture"]);

const VIEW_ALIASES: Record<string, string> = {
  front: "front",
  frontal: "front",
  frente: "front",
  delantera: "front",
  profile: "profile",
  perfil: "profile",
  side: "profile",
  lateral: "profile",
  back: "back",
  espalda: "back",
  trasera: "back",
  rear: "back",
  three_quarter: "three_quarter",
  "three-quarter": "three_quarter",
  threequarter: "three_quarter",
  "3/4": "three_quarter",
  "tres cuartos": "three_quarter",
  trescuartos: "three_quarter",
  expression: "expression",
  expresion: "expression",
  face: "face",
  cara: "face",
  rostro: "face",
  wardrobe: "wardrobe",
  vestuario: "wardrobe",
  outfit: "wardrobe",
  texture: "texture",
  textura: "texture",
};

function normalizeView(value: unknown): string | null {
  const raw = text(value, 40).toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!raw) return null;
  const compact = raw.replace(/\s+/g, "_");
  const mapped = VIEW_ALIASES[raw] || VIEW_ALIASES[compact] || (VIEWS.has(compact) ? compact : null);
  return mapped && VIEWS.has(mapped) ? mapped : null;
}

/** Extrae el primer objeto JSON de una respuesta de modelo (texto plano o fence markdown). */
export function extractUniverseVisionJson(raw: string): unknown | null {
  const source = raw.trim();
  if (!source) return null;
  const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] || source).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const match = candidate.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

export type UniverseVisionView = {
  image: number;
  view: string;
  confidence: "high" | "review";
  note?: string;
};

export type UniverseVisionReading = {
  characters: Array<{
    name: string;
    appearance?: string;
    wardrobe?: string;
    colors?: string;
    materials?: string;
    traits?: string[];
    views: UniverseVisionView[];
  }>;
  locations: Array<{
    name: string;
    setting: "interior" | "exterior";
    description?: string;
    architecture?: string;
    furniture?: string;
    materials?: string;
    light?: string;
    colors?: string;
    zones?: string[];
    perspectives?: Array<{ image: number; zone: string }>;
    images: number[];
    confidence: "high" | "review";
  }>;
  props: Array<{
    name: string;
    description?: string;
    material?: string;
    color?: string;
    scale?: string;
    images: number[];
    confidence: "high" | "review";
  }>;
  direction?: {
    technique?: string;
    style?: string;
    realism?: string;
    materials?: string;
    textures?: string;
    palette?: string;
    lighting?: string;
    photography?: string;
    composition?: string;
    cinematic?: string;
    observable?: string;
    unverified?: string;
  };
  duplicates?: number[][];
  masterProposals?: number[];
};

export type UniverseVisionBody = {
  images: Array<{ index: number; page: number; x: number; y: number; w: number; h: number; dataUrl: string }>;
  pages: Array<{ page: number; text: string }>;
  existing: Array<{ kind: string; name: string; locked: boolean }>;
  /** Nombres ya leídos en lotes anteriores o en el universo. No se duplican. */
  known?: string[];
};

export function universeVisionEstimateUsd(imageCount: number): number {
  const images = Math.min(UNIVERSE_VISION_MAX_IMAGES, Math.max(1, Math.round(imageCount)));
  const inputTokens = 1200 + images * 1100;
  const outputTokens = 2800;
  return Math.round(estimateGeminiUsd(UNIVERSE_VISION_MODEL, inputTokens, outputTokens) * 10_000) / 10_000;
}

export function universeVisionScope(imageCount: number): { total: number; covered: number; waiting: number; calls: number; usd: number } {
  const total = Math.max(0, Math.round(imageCount));
  const covered = Math.min(total, UNIVERSE_VISION_MAX_IMAGES * UNIVERSE_VISION_MAX_BATCHES);
  const calls = covered === 0 ? 0 : Math.ceil(covered / UNIVERSE_VISION_MAX_IMAGES);
  let usd = 0;
  let left = covered;
  for (let call = 0; call < calls; call += 1) {
    const size = Math.min(UNIVERSE_VISION_MAX_IMAGES, left);
    usd += universeVisionEstimateUsd(size);
    left -= size;
  }
  return { total, covered, waiting: total - covered, calls, usd: Math.round(usd * 10_000) / 10_000 };
}

export function universeVisionCostLabel(imageCount: number): string {
  const scope = universeVisionScope(imageCount);
  const calls = Math.max(scope.calls, 1);
  const waiting = scope.waiting ? ` ${scope.waiting} superan el límite de ${UNIVERSE_VISION_MAX_IMAGES * UNIVERSE_VISION_MAX_BATCHES} y quedarán pendientes.` : "";
  return `${scope.covered} imágenes en ${calls} ${calls === 1 ? "llamada" : "llamadas"} a Gemini 2.5 Flash · estimación ${scope.usd.toFixed(4)} USD. No se generan imágenes. Si una falla, no se reintenta y se conservan los lotes ya hechos.${waiting}`;
}

type VisionImage = UniverseExtractImage & { deferred?: boolean };

/** Personajes y espacios primero. El storyboard solo entra si queda cupo. Nunca más de 16. */
export function selectUniverseVisionImages<T extends UniverseExtractImage>(images: T[]): T[] {
  const deferred = (image: T) => Boolean((image as VisionImage).deferred);
  const sorted = [...images].sort((a, b) => Number(deferred(a)) - Number(deferred(b)) || a.page - b.page || Number(a.parentIndex != null) - Number(b.parentIndex != null) || a.index - b.index);
  const primary = sorted.filter((image) => !deferred(image));
  const later = sorted.filter((image) => deferred(image));
  const chosen: T[] = [];
  const pool = primary.length ? primary : sorted;
  for (const page of [...new Set(pool.map((image) => image.page))]) {
    const first = pool.find((image) => image.page === page);
    if (first && chosen.length < UNIVERSE_VISION_MAX_IMAGES) chosen.push(first);
  }
  for (const image of [...primary, ...later]) {
    if (chosen.length >= UNIVERSE_VISION_MAX_IMAGES) break;
    if (!chosen.includes(image)) chosen.push(image);
  }
  return chosen;
}

export function planUniverseVisionBatches<T extends UniverseExtractImage>(images: T[]): { batches: T[][]; waiting: T[] } {
  const deferred = (image: T) => Boolean((image as VisionImage).deferred);
  const ordered = [...images].sort((a, b) => Number(deferred(a)) - Number(deferred(b)) || a.page - b.page || Number(a.parentIndex != null) - Number(b.parentIndex != null) || a.index - b.index);
  const cap = UNIVERSE_VISION_MAX_IMAGES * UNIVERSE_VISION_MAX_BATCHES;
  const covered = ordered.slice(0, cap);
  const batches: T[][] = [];
  for (let index = 0; index < covered.length; index += UNIVERSE_VISION_MAX_IMAGES) batches.push(covered.slice(index, index + UNIVERSE_VISION_MAX_IMAGES));
  return { batches, waiting: ordered.slice(cap) };
}

/** Lectura ya válida, incluida la importación hecha antes de guardar este campo. */
export function itemWasAnalyzed(item: CineUniverseImportItem): boolean {
  if (item.analyzed) return true;
  if (item.kind !== "location" && item.review === true) return true;
  if (item.appearance || item.wardrobe) return true;
  if (item.relation === "duplicate" || item.relation === "wardrobe" || item.relation === "complement" || item.relation === "master_proposal") return true;
  if (item.kind === "prop" && Boolean(item.description)) return true;
  return false;
}

export function universeVisionCandidates(items: CineUniverseImportItem[]): VisionImage[] {
  return items.flatMap((item) => {
    if (!item.assetId?.startsWith("data:image") || item.provenance?.image == null) return [];
    return [{
      page: item.provenance.page ?? item.page ?? 1,
      index: item.provenance.image,
      x: item.provenance.x ?? 0,
      y: item.provenance.y ?? 0,
      w: item.provenance.w ?? 1,
      h: item.provenance.h ?? 1,
      width: 1,
      height: 1,
      assetId: item.assetId,
      parentIndex: undefined,
      deferred: item.kind === "storyboard",
    }];
  });
}

export function universeVisionBody(data: CineNodeData, images: UniverseExtractImage[], pages: Array<{ page: number; text: string }> = [], known: string[] = []): UniverseVisionBody {
  const selected = images.filter((image) => image.assetId.startsWith("data:image")).slice(0, UNIVERSE_VISION_MAX_IMAGES);
  const universe = data.universe;
  return {
    images: selected.map((image) => ({
      index: image.index,
      page: image.page,
      x: image.x,
      y: image.y,
      w: image.w,
      h: image.h,
      dataUrl: image.assetId,
    })),
    pages: pages.map((page) => ({ page: page.page, text: page.text.slice(0, 1500) })).filter((page) => page.text),
    existing: [
      ...(universe?.characters ?? []).map((card) => ({ kind: "character", name: card.name, locked: Boolean(card.isLocked) })),
      ...(universe?.locations ?? []).map((card) => ({ kind: "location", name: card.name, locked: Boolean(card.isLocked) })),
      ...(universe?.props ?? []).map((card) => ({ kind: "prop", name: card.name, locked: Boolean(card.isLocked) })),
    ],
    known: [...new Set(known.map((name) => name.trim()).filter(Boolean))].slice(0, 40),
  };
}

export function universeVisionPrompt(body: UniverseVisionBody): string {
  const catalog = body.images.map((image) => `Imagen ${image.index}: página ${image.page}, posición ${Math.round(image.x)},${Math.round(image.y)}, tamaño ${Math.round(image.w)}×${Math.round(image.h)}.`).join("\n");
  const notes = body.pages.map((page) => `Página ${page.page}: ${page.text}`).join("\n");
  const existing = body.existing.map((card) => `${card.kind} ${card.name}${card.locked ? " (bloqueada, no sustituir la imagen maestra)" : ""}`).join("\n");
  return [
    "Observa estas imágenes juntas, con el texto y la posición de cada una en su página.",
    "No las interpretes como fotos sueltas si el significado depende de la composición de la página.",
    "Agrupa las vistas de un mismo personaje por apariencia, vestuario y contexto, no por el orden de las columnas.",
    "Describe solo lo que se ve o lo que el texto dice. No inventes personalidad, relaciones ni biografía.",
    "Distingue la materia visible de una técnica de animación que una imagen estática no puede demostrar.",
    "Si una asociación no es fiable, márcala como review.",
    "No propongas generar imágenes nuevas.",
    "Devuelve solo JSON con characters, locations, props, direction, duplicates y masterProposals.",
    "El número de cada imagen es el de «Imagen N» en el catálogo. No uses otro orden.",
    "characters[].views[].view es front, profile, back, three_quarter, expression, face, wardrobe o texture.",
    "Cada espacio visible va en locations, con setting interior o exterior. Una fachada, una calle o un paisaje es exterior. No uses interior si no se ve un interior.",
    "Si un espacio no tiene nombre escrito, propon un nombre descriptivo de lo que se ve, no un número.",
    "direction es obligatorio. Rellena technique, style, realism, materials, textures, palette, lighting, photography, composition, cinematic y observable.",
    "Si las figuras parecen plastilina, stop-motion o ilustración, escríbelo en technique y materials.",
    "Si no puedes determinar un campo, escribe exactamente: no se puede determinar.",
    "direction.unverified guarda lo que una imagen fija no puede demostrar.",
    "No repitas un nombre que ya esté identificado. Añade la vista a ese nombre.",
    "",
    "IMÁGENES",
    catalog || "Ninguna.",
    "",
    "TEXTO DEL DOCUMENTO",
    notes || "Ninguno.",
    "",
    "FICHAS QUE YA EXISTEN",
    existing || "Ninguna.",
    "",
    "YA IDENTIFICADOS — no crees otro recurso con el mismo nombre",
    body.known?.length ? body.known.join("\n") : "Ninguno.",
  ].join("\n");
}

function text(value: unknown, max = 400): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function observed(value: unknown, max = 400): string {
  const clean = text(value, max);
  return /no se puede determinar|desconocido|n\/a/i.test(clean) ? "" : clean;
}

function confidence(value: unknown): "high" | "review" {
  return value === "high" ? "high" : "review";
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/** Acepta 3, "3", "Imagen 3", etc. */
function numberFromUnknown(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const match = value.match(/-?\d+(\.\d+)?/);
    if (!match) return null;
    const n = Number(match[0]);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function numberList(value: unknown): number[] {
  if (typeof value === "number" || typeof value === "string") {
    const n = numberFromUnknown(value);
    return n == null ? [] : [n];
  }
  if (!Array.isArray(value)) return [];
  return value.map((item) => numberFromUnknown(item)).filter((item): item is number => item != null);
}

/** Acepta arrays o mapas { "Lara": { ... } } → [{ name: "Lara", ... }]. */
function rowsFromListOrMap(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  return Object.entries(value as Record<string, unknown>).map(([key, entry]) => {
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      const row = entry as Record<string, unknown>;
      if (typeof row.name === "string" || typeof row.nombre === "string") return row;
      return { ...row, name: key };
    }
    return { name: key, value: entry };
  });
}

/** Quita personalidad y relaciones. Una confianza ausente queda pendiente de revisión. */
export function sanitizeUniverseVision(raw: unknown): UniverseVisionReading | null {
  const row = record(raw);
  const characterRows = rowsFromListOrMap(row.characters ?? row.personajes ?? row.character);
  const locationRows = rowsFromListOrMap(row.locations ?? row.localizaciones ?? row.location);
  const propRows = rowsFromListOrMap(row.props ?? row.atrezo ?? row.prop);
  const characters = characterRows.flatMap((entry) => {
    const card = record(entry);
    const name = text(card.name ?? card.nombre, 80);
    if (!name) return [];
    const viewRows = Array.isArray(card.views)
      ? card.views
      : Array.isArray(card.vistas)
        ? card.vistas
        : card.views && typeof card.views === "object"
          ? [card.views]
          : [];
    const views = viewRows.flatMap((view) => {
      const item = record(view);
      const image = numberFromUnknown(item.image ?? item.imagen ?? item.index ?? item.imageIndex);
      const kind = normalizeView(item.view ?? item.vista ?? item.angle ?? item.tipo) || "front";
      if (image == null) {
        // Algunas respuestas ponen varias imágenes en una sola vista.
        return numberList(item.images ?? item.imagenes).slice(0, 8).map((img) => ({
          image: img,
          view: kind,
          confidence: "review" as const,
          ...(text(item.note, 160) ? { note: text(item.note, 160) } : {}),
        }));
      }
      return [{ image, view: kind, confidence: confidence(item.confidence), ...(text(item.note, 160) ? { note: text(item.note, 160) } : {}) }];
    });
    const traits = Array.isArray(card.traits) ? card.traits.map((trait) => text(trait, 80)).filter(Boolean).slice(0, 8) : [];
    let resolvedViews = views;
    if (!resolvedViews.length) {
      // Si el modelo lista imágenes sin vistas tipadas, conserva revisión pendiente.
      const fallbackImages = numberList(
        card.images ?? card.imageIndexes ?? card.image_indexes ?? card.imagenes ?? card.image ?? card.imagen,
      );
      if (!fallbackImages.length) return [];
      resolvedViews = fallbackImages.slice(0, 8).map((image) => ({
        image,
        view: "front",
        confidence: "review" as const,
      }));
    }
    return [{
      name,
      ...(text(card.appearance) ? { appearance: text(card.appearance) } : {}),
      ...(text(card.wardrobe) ? { wardrobe: text(card.wardrobe) } : {}),
      ...(text(card.colors, 120) ? { colors: text(card.colors, 120) } : {}),
      ...(text(card.materials, 120) ? { materials: text(card.materials, 120) } : {}),
      ...(traits.length ? { traits } : {}),
      views: resolvedViews,
    }];
  });
  const locations = locationRows.flatMap((entry) => {
    const card = record(entry);
    const name = text(card.name ?? card.nombre, 80);
    const images = numberList(
      card.images ?? card.imageIndexes ?? card.image_indexes ?? card.imagenes ?? card.image ?? card.imagen,
    );
    if (!name || !images.length) return [];
    const settingRaw = text(card.setting ?? card.tipo ?? card.kind, 40).toLowerCase();
    return [{
      name,
      setting: settingRaw.includes("ext") ? "exterior" as const : "interior" as const,
      ...(text(card.description) ? { description: text(card.description) } : {}),
      ...(text(card.architecture) ? { architecture: text(card.architecture) } : {}),
      ...(text(card.furniture) ? { furniture: text(card.furniture) } : {}),
      ...(text(card.materials) ? { materials: text(card.materials) } : {}),
      ...(text(card.light) ? { light: text(card.light) } : {}),
      ...(text(card.colors, 120) ? { colors: text(card.colors, 120) } : {}),
      ...(Array.isArray(card.zones) ? { zones: card.zones.map((zone) => text(zone, 80)).filter(Boolean).slice(0, 8) } : {}),
      ...(Array.isArray(card.perspectives) ? { perspectives: card.perspectives.flatMap((entry) => {
        const item = record(entry);
        const image = typeof item.image === "number" ? item.image : Number(item.image);
        const zone = text(item.zone, 80);
        return Number.isFinite(image) && zone ? [{ image, zone }] : [];
      }).slice(0, 8) } : {}),
      images,
      confidence: confidence(card.confidence),
    }];
  });
  const props = propRows.flatMap((entry) => {
    const card = record(entry);
    const name = text(card.name ?? card.nombre, 80);
    const images = numberList(
      card.images ?? card.imageIndexes ?? card.image_indexes ?? card.imagenes ?? card.image ?? card.imagen,
    );
    if (!name || !images.length) return [];
    return [{
      name,
      ...(text(card.description) ? { description: text(card.description) } : {}),
      ...(text(card.material, 80) ? { material: text(card.material, 80) } : {}),
      ...(text(card.color, 80) ? { color: text(card.color, 80) } : {}),
      ...(text(card.scale, 80) ? { scale: text(card.scale, 80) } : {}),
      images,
      confidence: confidence(card.confidence),
    }];
  });
  const directionRaw = row.direction ?? row.direccion ?? row.artDirection;
  const directionRow = typeof directionRaw === "string"
    ? { observable: directionRaw }
    : record(directionRaw);
  const direction = {
    technique: observed(directionRow.technique ?? directionRow.tecnica),
    style: observed(directionRow.style ?? directionRow.estilo),
    realism: observed(directionRow.realism ?? directionRow.realismo, 40),
    materials: observed(directionRow.materials ?? directionRow.materiales),
    textures: observed(directionRow.textures ?? directionRow.texturas),
    palette: observed(directionRow.palette ?? directionRow.paleta),
    lighting: observed(directionRow.lighting ?? directionRow.iluminacion ?? directionRow.luz),
    photography: observed(directionRow.photography ?? directionRow.fotografia),
    composition: observed(directionRow.composition ?? directionRow.composicion),
    cinematic: observed(directionRow.cinematic ?? directionRow.cinematografia),
    observable: observed(directionRow.observable ?? directionRow.observado ?? directionRow.summary ?? directionRow.resumen, 600),
    unverified: observed(directionRow.unverified ?? directionRow.noVerificable ?? directionRow.unverifiedNotes, 240),
  };
  const hasDirection = Object.values(direction).some(Boolean);
  if (!characters.length && !locations.length && !props.length && !hasDirection) return null;
  return {
    characters,
    locations,
    props,
    ...(hasDirection ? { direction } : {}),
    duplicates: (Array.isArray(row.duplicates) ? row.duplicates : []).flatMap((pair) => {
      const images = numberList(pair);
      return images.length >= 2 ? [images] : [];
    }),
    masterProposals: numberList(row.masterProposals),
  };
}

function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function observedText(parts: Array<string | undefined>): string {
  return parts.map((part) => part?.trim()).filter(Boolean).join(" ");
}

function directionText(direction: NonNullable<UniverseVisionReading["direction"]>): string {
  return [
    direction.observable,
    direction.technique,
    direction.style,
    direction.materials && `Materiales: ${direction.materials}`,
    direction.textures && `Texturas: ${direction.textures}`,
    direction.palette && `Paleta: ${direction.palette}`,
    direction.lighting && `Iluminación: ${direction.lighting}`,
    direction.photography && `Fotografía: ${direction.photography}`,
    direction.composition && `Composición: ${direction.composition}`,
    direction.cinematic && `Tratamiento: ${direction.cinematic}`,
    direction.unverified && `No se puede verificar con imágenes estáticas: ${direction.unverified}`,
  ].filter(Boolean).join("\n");
}

export function applyUniverseVision(data: CineNodeData, proposalId: string, raw: unknown): CineNodeData {
  const reading = sanitizeUniverseVision(raw);
  const proposal = data.universe?.importProposals?.find((item) => item.id === proposalId);
  if (!reading || !proposal || !data.universe) return data;
  if (proposal.status !== "pending_review" && proposal.status !== "applied") return data;
  const claimed = new Set<number>();
  let items = proposal.items.map((item) => ({ ...item }));
  const byImage = new Map<number, CineUniverseImportItem>();
  for (const item of items) {
    const image = item.provenance?.image;
    if (image != null && !byImage.has(image)) byImage.set(image, item);
  }
  const catalog = selectUniverseVisionImages(universeVisionCandidates(items)).map((image) => image.index);
  const resolve = (image: number): number | undefined => {
    if (byImage.has(image)) return image;
    if (Number.isInteger(image) && image >= 1 && image <= catalog.length) {
      const mapped = catalog[image - 1];
      if (mapped != null && byImage.has(mapped)) return mapped;
    }
    return undefined;
  };
  const patch = (id: string, values: Partial<CineUniverseImportItem>) => {
    items = items.map((item) => item.id === id ? { ...item, ...values, analyzed: true } : item);
  };
  const take = (image: number) => {
    const index = resolve(image);
    if (index == null || claimed.has(index)) return undefined;
    const item = byImage.get(index);
    if (!item || itemWasAnalyzed(item)) return undefined;
    claimed.add(index);
    return item;
  };

  for (const pair of reading.duplicates ?? []) {
    pair.slice(1).forEach((image) => {
      const index = resolve(image);
      const item = index == null ? undefined : byImage.get(index);
      if (!item || index == null) return;
      claimed.add(index);
      patch(item.id, { disposition: "discard", accepted: false, relation: "duplicate", review: false, description: "Imagen duplicada. No se añade otra vez." });
    });
  }

  for (const character of reading.characters) {
    const views = character.views.flatMap((view) => {
      const item = take(view.image);
      return item ? [{ item, view }] : [];
    });
    if (!views.length) continue;
    const viewOrder = ["front", "three_quarter", "face", "expression", "profile", "back", "wardrobe", "texture"];
    const ordered = [...views].sort((a, b) => viewOrder.indexOf(a.view.view) - viewOrder.indexOf(b.view.view));
    const existing = data.universe.characters.find((card) => fold(card.name) === fold(character.name));
    const groupId = existing?.id || `vision:${fold(character.name)}`;
    const appearance = observedText([character.appearance, character.colors, character.materials, character.traits?.join(", ")]);
    ordered.forEach((entry, index) => {
      const masterProposal = reading.masterProposals?.includes(entry.view.image) || reading.masterProposals?.includes(entry.item.provenance?.image ?? -1);
      const relation = masterProposal ? "master_proposal" : entry.view.view === "wardrobe" ? "wardrobe" : "complement";
      const lead = !existing && index === 0 && !masterProposal;
      patch(entry.item.id, {
        kind: "character",
        name: character.name,
        disposition: lead ? "new" : "complement",
        accepted: true,
        matchId: lead ? groupId : existing?.id || groupId,
        groupId,
        ...(lead ? {} : { relation }),
        view: entry.view.view,
        confidence: entry.view.confidence === "high" ? "visual" : "proposal",
        review: entry.view.confidence === "review",
        appearance,
        wardrobe: character.wardrobe,
        description: observedText([
          entry.view.note,
          masterProposal ? "Propuesta para sustituir la imagen maestra. No se sustituye." : undefined,
          existing?.isLocked ? "La ficha está bloqueada. Esta vista se añade sin cambiar la imagen maestra." : undefined,
          appearance,
          character.wardrobe && `Vestuario: ${character.wardrobe}`,
        ]),
      });
    });
  }

  for (const location of reading.locations) {
    const found = location.images.flatMap((image) => {
      const item = take(image);
      return item ? [item] : [];
    });
    if (!found.length) continue;
    const existing = data.universe.locations.find((card) => fold(card.name) === fold(location.name));
    const groupId = existing?.id || `vision:${fold(location.name)}`;
    const description = observedText([
      location.setting === "exterior" ? "Exterior." : "Interior.",
      location.description,
      location.architecture,
      location.furniture,
      location.materials,
      location.light,
      location.colors,
      location.zones?.length ? `Zonas: ${location.zones.join(", ")}` : undefined,
    ]);
    found.forEach((item, index) => {
      const lead = !existing && index === 0;
      patch(item.id, {
        kind: "location",
        name: location.name,
        disposition: lead ? "new" : "complement",
        accepted: true,
        matchId: lead ? groupId : existing?.id || groupId,
        groupId,
        relation: lead ? "other" : "complement",
        setting: location.setting,
        ...(location.perspectives?.find((entry) => entry.image === item.provenance?.image)?.zone
          ? { zones: [location.perspectives.find((entry) => entry.image === item.provenance?.image)!.zone] }
          : location.zones?.length ? { zones: location.zones } : {}),
        ...(location.materials ? { textures: [location.materials] } : {}),
        confidence: location.confidence === "high" ? "visual" : "proposal",
        review: location.confidence === "review",
        description,
      });
    });
  }

  for (const prop of reading.props) {
    const found = prop.images.flatMap((image) => {
      const item = take(image);
      return item ? [item] : [];
    });
    if (!found.length) continue;
    const existing = data.universe.props.find((card) => fold(card.name) === fold(prop.name));
    const groupId = existing?.id || `vision:${fold(prop.name)}`;
    const description = observedText([prop.description, prop.material, prop.color, prop.scale && `Escala: ${prop.scale}`]);
    found.forEach((item, index) => {
      const lead = !existing && index === 0;
      patch(item.id, {
        kind: "prop",
        name: prop.name,
        disposition: lead ? "new" : "complement",
        accepted: true,
        matchId: lead ? groupId : existing?.id || groupId,
        groupId,
        relation: lead ? "other" : "complement",
        confidence: prop.confidence === "high" ? "visual" : "proposal",
        review: prop.confidence === "review",
        description,
      });
    });
  }

  const freshDirection = reading.direction ? directionText(reading.direction) : "";
  const prompt = proposal.directionAccepted ? proposal.directionPrompt : freshDirection || proposal.directionPrompt;
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))];
  const omitted = items.flatMap((item) => item.assetId && item.disposition !== "discard" && !itemWasAnalyzed(item) && item.provenance?.image != null ? [item.provenance.image] : []);
  const next: CineUniverseImportProposal = {
    ...proposal,
    items,
    analysis: "intelligent",
    directionAccepted: Boolean(proposal.directionAccepted),
    visionReport: {
      analyzed: catalog.length,
      omitted,
      characters: unique(items.filter((item) => item.kind === "character" && item.disposition === "new").map((item) => item.name)),
      interiors: unique(items.filter((item) => item.kind === "location" && item.disposition === "new" && item.setting !== "exterior").map((item) => item.name)),
      exteriors: unique(items.filter((item) => item.kind === "location" && item.setting === "exterior").map((item) => item.name)),
      props: unique(items.filter((item) => item.kind === "prop" && item.disposition === "new").map((item) => item.name)),
      review: items.filter((item) => item.review).length,
      ...(prompt ? { direction: prompt.slice(0, 280) } : {}),
    },
    ...(prompt ? { directionPrompt: prompt } : {}),
    directionNote: "Propuesta visual editable. No sustituye una dirección ya aprobada y no entra hasta que la aceptes.",
  };
  const withProposal: CineNodeData = {
    ...data,
    universe: {
      ...data.universe,
      importProposals: data.universe.importProposals?.map((item) => item.id === proposalId ? next : item),
    },
  };
  return proposal.status === "applied" ? absorbAnalyzedUniverse(withProposal, proposalId) : withProposal;
}
