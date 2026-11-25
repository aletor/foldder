import { tryExtractKnowledgeFilesKeyFromUrl } from "@/lib/s3-media-hydrate";
import { presentNames } from "./cine-script-structure";
import type { CineBackground, CineCharacter, CineNodeData, CineScene } from "./cine-types";

function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function wardrobeForFrame(value?: string): string | undefined {
  if (!value?.trim()) return undefined;
  const kept = value
    .split(/\n|(?<=\.)\s+/)
    .map((part) => part.trim())
    .filter((part) => part && !/acredit|r[oó]tulo|cr[eé]dito|lower third|texto en pantalla|logotipo|subt[ií]tulo|cartel/i.test(part));
  const text = kept.join(" ").trim();
  return text || undefined;
}

export function charactersOnCamera(scene: CineScene, cast: CineCharacter[], options?: { strict?: boolean }): string[] {
  const camera = fold(presentNames([scene.shot.action, scene.document?.framing].filter(Boolean).join(" ")));
  const voice = fold(scene.voiceOver || "");
  const raw = fold([scene.shot.action, scene.document?.framing, scene.voiceOver].filter(Boolean).join(" "));
  const named = cast.filter((person) => camera.includes(fold(person.name))).map((person) => person.id);
  if (options?.strict) return named.length ? named : scene.characters;
  const manual = scene.characters.filter((id) => {
    const person = cast.find((item) => item.id === id);
    if (!person) return false;
    const name = fold(person.name);
    const onlyVoice = voice.includes(name) && !camera.includes(name);
    const onlyViewpoint = raw.includes(name) && !camera.includes(name);
    return !onlyVoice && !onlyViewpoint;
  });
  const ids = [...new Set([...named, ...manual])];
  return ids.length ? ids : scene.characters;
}

export function referenceStorageKey(assetId?: string, s3Key?: string): string | undefined {
  const direct = s3Key?.trim();
  if (direct) return direct;
  if (!assetId) return undefined;
  return tryExtractKnowledgeFilesKeyFromUrl(assetId) ?? undefined;
}

export function referenceIsDirectFile(assetId?: string): boolean {
  if (!assetId) return false;
  if (assetId.startsWith("data:image/")) return true;
  return /^https?:\/\//i.test(assetId) && !tryExtractKnowledgeFilesKeyFromUrl(assetId);
}

export function referenceLoaded(
  assetId: string | undefined,
  s3Key: string | undefined,
  signed: Array<{ key: string; url?: string | null }>,
): boolean {
  if (referenceIsDirectFile(assetId)) return true;
  const key = referenceStorageKey(assetId, s3Key);
  return Boolean(key && signed.some((pair) => pair.key === key && pair.url));
}

function cameraText(scene: CineScene): string {
  return fold([scene.shot.action, scene.visualSummary, scene.document?.framing, scene.document?.locationZone, scene.title].filter(Boolean).join(" "));
}

export function shotReadsInterior(scene: CineScene): boolean {
  return /puesto|oficina|mesa|sentad|pantalla|pasillo|despacho|ventanal|interior/.test(cameraText(scene));
}

export function placeLooksExterior(location: CineBackground): boolean {
  if (location.type === "exterior" || location.type === "natural") return true;
  const blob = fold(`${location.name} ${location.description || ""} ${location.visualPrompt || ""}`);
  return /fachada|calle|exterior|plaza/.test(blob);
}

function genericPlaceName(name: string): boolean {
  return /^(interior|exterior|localizacion)\s*\d*$/.test(fold(name));
}

export function rankLocations(scene: CineScene, locations: CineBackground[]): Array<{ id: string; score: number; zone?: string }> {
  const text = cameraText(scene);
  const interior = shotReadsInterior(scene);
  return locations.map((location) => {
    let score = 0;
    let zone: string | undefined;
    for (const item of location.zones ?? []) {
      const name = fold(item.name);
      if (name.length > 4 && text.includes(name)) {
        score += 10;
        zone = item.name;
      }
    }
    const name = fold(location.name);
    if (!genericPlaceName(location.name) && name.length > 3 && text.includes(name)) score += 6;
    if (interior && placeLooksExterior(location)) score -= 8;
    if (interior && location.type === "interior") score += 2;
    if (genericPlaceName(location.name) && score < 10) score = Math.min(score, 0);
    return { id: location.id, score, ...(zone ? { zone } : {}) };
  }).sort((left, right) => right.score - left.score);
}

export function resolveScenePlace(data: CineNodeData, scene: CineScene): { locationId: string; zone?: string } | null {
  const locations = data.universe?.locations?.length ? data.universe.locations : data.backgrounds;
  const ranked = rankLocations(scene, locations);
  const best = ranked[0];
  const second = ranked[1];
  if (best && best.score >= 10 && (!second || second.score < best.score)) return { locationId: best.id, ...(best.zone ? { zone: best.zone } : {}) };
  const current = scene.backgroundId ? ranked.find((item) => item.id === scene.backgroundId) : undefined;
  const currentPlace = locations.find((item) => item.id === scene.backgroundId);
  const mismatch = Boolean(currentPlace && shotReadsInterior(scene) && placeLooksExterior(currentPlace));
  if (current && current.score > 0 && !mismatch) return { locationId: current.id, zone: current.zone ?? scene.document?.locationZone };
  if (best && best.score >= 6 && (!second || best.score >= second.score + 4)) return { locationId: best.id, ...(best.zone ? { zone: best.zone } : {}) };
  return null;
}
