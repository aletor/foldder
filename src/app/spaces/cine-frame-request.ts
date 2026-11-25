import { buildCineFramePrompt } from "./cine-engine";
import { libraryMaster } from "./cine-library";
import { planChapterStoryboard, STORYBOARD_REFERENCE_CAP } from "./cine-storyboard";
import { createEmptyCineNodeData, type CineFrame, type CineNodeData, type CineScene } from "./cine-types";

export type CineProviderReference = {
  id: string;
  kind: "character" | "location" | "prop" | "style" | "composition" | "continuity";
  label: string;
  reason: string;
  required: boolean;
  assetId?: string;
  s3Key?: string;
  /** El proveedor puede recibir el archivo, no solo un identificador interno. */
  sendable: boolean;
};

export type CineFrameRequest = {
  model: "flash31";
  resolution: "2k";
  aspectRatio: string;
  prompt: string;
  references: CineProviderReference[];
  omitted: string[];
  suggestedLocationId?: string;
  suggestedZone?: string;
  blocked: string | null;
};

const ART_DIRECTION_FROM_REFERENCES = "La dirección es la de las referencias visuales aprobadas. El medio, los materiales, las proporciones y el acabado son los de esas imágenes.";

export function artDirectionFromReferences(): string {
  return ART_DIRECTION_FROM_REFERENCES;
}

export function referenceIsSendable(assetId?: string, s3Key?: string): boolean {
  if (s3Key?.trim()) return true;
  if (!assetId) return false;
  return assetId.startsWith("data:image/") || /^https?:\/\//i.test(assetId) || assetId.startsWith("/api/spaces/s3-file");
}

function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function shotNeedsPlace(scene: CineScene): boolean {
  return scene.shot.shotType !== "extreme_closeup" && scene.shot.shotType !== "detail" && scene.shot.shotType !== "closeup";
}

export function resolveScenePlace(data: CineNodeData, scene: CineScene): { locationId: string; zone?: string } | null {
  if (scene.backgroundId) return { locationId: scene.backgroundId, zone: scene.document?.locationZone };
  const locations = data.universe?.locations?.length ? data.universe.locations : data.backgrounds;
  const text = fold([scene.shot.action, scene.visualSummary, scene.document?.framing, scene.document?.locationZone, scene.title].filter(Boolean).join(" "));
  const zoneHits = locations.flatMap((location) => (location.zones ?? []).flatMap((zone) => {
    const name = fold(zone.name);
    return name.length > 3 && text.includes(name) ? [{ locationId: location.id, zone: zone.name }] : [];
  }));
  const zoneIds = [...new Set(zoneHits.map((item) => item.locationId))];
  if (zoneIds.length === 1) return zoneHits.find((item) => item.locationId === zoneIds[0]) ?? null;
  const nameHits = locations.filter((location) => {
    const name = fold(location.name);
    return name.length > 3 && text.includes(name);
  });
  if (nameHits.length === 1) return { locationId: nameHits[0]!.id };
  return null;
}

function directionIsOpen(data: CineNodeData): boolean {
  const factory = createEmptyCineNodeData().visualDirection;
  const direction = data.visualDirection;
  return Boolean(direction.globalStylePrompt?.trim())
    || direction.visualStyle !== factory.visualStyle
    || direction.colorGrading !== factory.colorGrading
    || direction.realismLevel !== factory.realismLevel;
}

function kindOf(entityKind: string, id: string): CineProviderReference["kind"] {
  if (id.startsWith("composition:")) return "composition";
  if (entityKind === "character") return "character";
  if (entityKind === "location") return "location";
  if (entityKind === "prop") return "prop";
  if (entityKind === "frame") return "continuity";
  return "style";
}

export function assembleCineFrameRequest(data: CineNodeData, scene: CineScene, role: CineFrame["role"]): CineFrameRequest {
  const place = resolveScenePlace(data, scene);
  const placed = place && !scene.backgroundId
    ? { ...scene, backgroundId: place.locationId, document: { ...scene.document, locationZone: place.zone ?? scene.document?.locationZone } }
    : scene;
  const hosted: CineNodeData = { ...data, scenes: data.scenes.map((item) => item.id === scene.id ? placed : item) };
  const plan = planChapterStoryboard(hosted, [placed]);
  const shot = plan.shots[0];
  const ranked = [...(shot?.references ?? [])].sort((a, b) => Number(b.required) - Number(a.required));
  const mapped: CineProviderReference[] = ranked.map((pick) => {
    const cast = data.universe?.characters?.length ? data.universe.characters : data.characters;
    const places = data.universe?.locations?.length ? data.universe.locations : data.backgrounds;
    const card = cast.find((item) => item.id === pick.entityId) || places.find((item) => item.id === pick.entityId) || data.universe?.lookRefs?.find((item) => item.id === pick.entityId);
    const master = libraryMaster(card);
    const s3Key = pick.assetId && pick.assetId === master.assetId ? master.s3Key : undefined;
    return {
      id: pick.entityId,
      kind: kindOf(pick.entityKind, pick.entityId),
      label: pick.label,
      reason: pick.reason,
      required: pick.required,
      assetId: pick.assetId,
      s3Key,
      sendable: referenceIsSendable(pick.assetId, s3Key),
    };
  });
  const sendable = mapped.filter((item) => item.sendable);
  const kept = sendable.slice(0, STORYBOARD_REFERENCE_CAP);
  const prompt = buildCineFramePrompt({ data: hosted, sceneId: placed.id, frameRole: role, cineNodeId: "cine" });
  const missingIdentity = mapped.find((item) => item.required && item.kind === "character" && !item.sendable);
  const locations = data.universe?.locations?.length ? data.universe.locations : data.backgrounds;
  let blocked: string | null = null;
  if (missingIdentity) {
    blocked = `Falta una imagen utilizable de ${missingIdentity.label}. No se genera el plano sin esa identidad.`;
  } else if (!directionIsOpen(data)) {
    blocked = "La dirección artística sigue en los valores iniciales. No se enviará como estilo aprobado. Confirma las referencias visuales como dirección antes de generar.";
  } else if (shotNeedsPlace(placed) && locations.length > 0 && !place) {
    blocked = "Este plano no tiene un decorado del universo. Elige la localización antes de generar.";
  }
  return {
    model: "flash31",
    resolution: "2k",
    aspectRatio: data.visualDirection.aspectRatio,
    prompt,
    references: kept,
    omitted: shot?.overflow ?? [],
    ...(place && !scene.backgroundId ? { suggestedLocationId: place.locationId, suggestedZone: place.zone } : {}),
    blocked,
  };
}
