import { estimateGeminiUsd } from "@/lib/pricing-config";
import type { CineNodeData, CineUniverseImportItem, CineUniverseImportProposal } from "./cine-types";
import type { UniverseExtractImage } from "./cine-universe-import";

export const UNIVERSE_VISION_ROUTE = "/api/spaces/cine/universe-vision";
export const UNIVERSE_VISION_MODEL = "gemini-2.5-flash";
export const UNIVERSE_VISION_MAX_IMAGES = 16;

const VIEWS = new Set(["front", "profile", "back", "three_quarter", "expression", "face", "wardrobe", "texture"]);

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
};

export function universeVisionEstimateUsd(imageCount: number): number {
  const images = Math.min(UNIVERSE_VISION_MAX_IMAGES, Math.max(1, Math.round(imageCount)));
  const inputTokens = 1200 + images * 1100;
  const outputTokens = 2800;
  return Math.round(estimateGeminiUsd(UNIVERSE_VISION_MODEL, inputTokens, outputTokens) * 10_000) / 10_000;
}

export function universeVisionCostLabel(imageCount: number): string {
  const count = Math.min(UNIVERSE_VISION_MAX_IMAGES, Math.max(0, Math.round(imageCount)));
  const usd = universeVisionEstimateUsd(Math.max(count, 1));
  return `${count} imágenes en una llamada a Gemini 2.5 Flash · estimación ${usd.toFixed(4)} USD. No se generan imágenes. Si falla, no se reintenta.`;
}

/** Una imagen de cada página y, con el cupo que sobre, el resto. Nunca más de 16. */
export function selectUniverseVisionImages(images: UniverseExtractImage[]): UniverseExtractImage[] {
  const sorted = [...images].sort((a, b) => a.page - b.page || Number(a.parentIndex != null) - Number(b.parentIndex != null) || a.index - b.index);
  const chosen: UniverseExtractImage[] = [];
  for (const page of [...new Set(sorted.map((image) => image.page))]) {
    const first = sorted.find((image) => image.page === page);
    if (first && chosen.length < UNIVERSE_VISION_MAX_IMAGES) chosen.push(first);
  }
  for (const image of sorted) {
    if (chosen.length >= UNIVERSE_VISION_MAX_IMAGES) break;
    if (!chosen.includes(image)) chosen.push(image);
  }
  return chosen;
}

export function universeVisionBody(data: CineNodeData, images: UniverseExtractImage[], pages: Array<{ page: number; text: string }> = []): UniverseVisionBody {
  const selected = selectUniverseVisionImages(images).filter((image) => image.assetId.startsWith("data:image"));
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
    "characters[].views[].view es front, profile, back, three_quarter, expression, face, wardrobe o texture.",
    "locations[].setting es interior o exterior.",
    "direction.unverified guarda lo que no se puede comprobar en una imagen fija.",
    "",
    "IMÁGENES",
    catalog || "Ninguna.",
    "",
    "TEXTO DEL DOCUMENTO",
    notes || "Ninguno.",
    "",
    "FICHAS QUE YA EXISTEN",
    existing || "Ninguna.",
  ].join("\n");
}

function text(value: unknown, max = 400): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function confidence(value: unknown): "high" | "review" {
  return value === "high" ? "high" : "review";
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

/** Quita personalidad y relaciones. Una confianza ausente queda pendiente de revisión. */
export function sanitizeUniverseVision(raw: unknown): UniverseVisionReading | null {
  const row = record(raw);
  const characters = (Array.isArray(row.characters) ? row.characters : []).flatMap((entry) => {
    const card = record(entry);
    const name = text(card.name, 80);
    if (!name) return [];
    const views = (Array.isArray(card.views) ? card.views : []).flatMap((view) => {
      const item = record(view);
      const image = typeof item.image === "number" ? item.image : Number(item.image);
      const kind = text(item.view, 40);
      if (!Number.isFinite(image) || !VIEWS.has(kind)) return [];
      return [{ image, view: kind, confidence: confidence(item.confidence), ...(text(item.note, 160) ? { note: text(item.note, 160) } : {}) }];
    });
    if (!views.length) return [];
    const traits = Array.isArray(card.traits) ? card.traits.map((trait) => text(trait, 80)).filter(Boolean).slice(0, 8) : [];
    return [{
      name,
      ...(text(card.appearance) ? { appearance: text(card.appearance) } : {}),
      ...(text(card.wardrobe) ? { wardrobe: text(card.wardrobe) } : {}),
      ...(text(card.colors, 120) ? { colors: text(card.colors, 120) } : {}),
      ...(text(card.materials, 120) ? { materials: text(card.materials, 120) } : {}),
      ...(traits.length ? { traits } : {}),
      views,
    }];
  });
  const locations = (Array.isArray(row.locations) ? row.locations : []).flatMap((entry) => {
    const card = record(entry);
    const name = text(card.name, 80);
    const images = numberList(card.images);
    if (!name || !images.length) return [];
    return [{
      name,
      setting: text(card.setting) === "exterior" ? "exterior" as const : "interior" as const,
      ...(text(card.description) ? { description: text(card.description) } : {}),
      ...(text(card.architecture) ? { architecture: text(card.architecture) } : {}),
      ...(text(card.furniture) ? { furniture: text(card.furniture) } : {}),
      ...(text(card.materials) ? { materials: text(card.materials) } : {}),
      ...(text(card.light) ? { light: text(card.light) } : {}),
      ...(text(card.colors, 120) ? { colors: text(card.colors, 120) } : {}),
      ...(Array.isArray(card.zones) ? { zones: card.zones.map((zone) => text(zone, 80)).filter(Boolean).slice(0, 8) } : {}),
      images,
      confidence: confidence(card.confidence),
    }];
  });
  const props = (Array.isArray(row.props) ? row.props : []).flatMap((entry) => {
    const card = record(entry);
    const name = text(card.name, 80);
    const images = numberList(card.images);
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
  const directionRow = record(row.direction);
  const direction = {
    technique: text(directionRow.technique),
    style: text(directionRow.style),
    realism: text(directionRow.realism, 40),
    materials: text(directionRow.materials),
    textures: text(directionRow.textures),
    palette: text(directionRow.palette),
    lighting: text(directionRow.lighting),
    photography: text(directionRow.photography),
    composition: text(directionRow.composition),
    cinematic: text(directionRow.cinematic),
    observable: text(directionRow.observable, 600),
    unverified: text(directionRow.unverified, 240),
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

function numberList(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => typeof item === "number" ? item : Number(item)).filter((item) => Number.isFinite(item));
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
  if (!reading || !proposal || proposal.status !== "pending_review" || !data.universe) return data;
  const claimed = new Set<number>();
  let items = proposal.items.map((item) => ({ ...item }));
  const byImage = new Map<number, CineUniverseImportItem>();
  for (const item of items) {
    const image = item.provenance?.image;
    if (image != null && !byImage.has(image)) byImage.set(image, item);
  }
  const patch = (id: string, values: Partial<CineUniverseImportItem>) => {
    items = items.map((item) => item.id === id ? { ...item, ...values } : item);
  };
  const take = (image: number) => {
    if (claimed.has(image)) return undefined;
    const item = byImage.get(image);
    if (!item || item.kind === "storyboard") return undefined;
    claimed.add(image);
    return item;
  };

  for (const pair of reading.duplicates ?? []) {
    pair.slice(1).forEach((image) => {
      const item = byImage.get(image);
      if (!item) return;
      claimed.add(image);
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
      const masterProposal = reading.masterProposals?.includes(entry.view.image);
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

  const prompt = reading.direction ? directionText(reading.direction) : proposal.directionPrompt;
  const next: CineUniverseImportProposal = {
    ...proposal,
    items,
    analysis: "intelligent",
    directionAccepted: false,
    ...(prompt ? { directionPrompt: prompt } : {}),
    directionNote: "Propuesta visual editable. No sustituye una dirección ya aprobada y no entra hasta que la aceptes.",
  };
  return {
    ...data,
    universe: {
      ...data.universe,
      importProposals: data.universe.importProposals?.map((item) => item.id === proposalId ? next : item),
    },
  };
}
