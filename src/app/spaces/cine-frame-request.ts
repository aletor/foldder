import { buildCineFramePrompt } from "./cine-engine";
import { libraryMaster } from "./cine-library";
import { charactersOnCamera, referenceIsDirectFile, referenceStorageKey, resolveScenePlace } from "./cine-shot-resolve";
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
  castIds?: string[];
  blocked: string | null;
};

const ART_DIRECTION_FROM_REFERENCES = "La dirección es la de las referencias visuales aprobadas. El medio, los materiales, las proporciones y el acabado son los de esas imágenes.";

export function artDirectionFromReferences(): string {
  return ART_DIRECTION_FROM_REFERENCES;
}

export function referenceIsSendable(assetId?: string, s3Key?: string): boolean {
  return referenceIsDirectFile(assetId) || Boolean(referenceStorageKey(assetId, s3Key));
}

function shotNeedsPlace(scene: CineScene): boolean {
  return scene.shot.shotType !== "extreme_closeup" && scene.shot.shotType !== "detail" && scene.shot.shotType !== "closeup";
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
  const cast = data.universe?.characters?.length ? data.universe.characters : data.characters;
  const onCamera = charactersOnCamera(scene, cast);
  const framed = onCamera.join() === scene.characters.join() ? scene : { ...scene, characters: onCamera };
  const place = resolveScenePlace(data, framed);
  const placed = place
    ? { ...framed, backgroundId: place.locationId, document: { ...framed.document, locationZone: place.zone ?? framed.document?.locationZone } }
    : framed;
  const hosted: CineNodeData = { ...data, scenes: data.scenes.map((item) => item.id === scene.id ? placed : item) };
  const plan = planChapterStoryboard(hosted, hosted.scenes);
  const shot = plan.shots.find((item) => item.sceneId === placed.id) ?? plan.shots[0];
  const ranked = [...(shot?.references ?? [])].sort((a, b) => Number(b.required) - Number(a.required));
  const mapped: CineProviderReference[] = ranked.map((pick) => {
    const cast = data.universe?.characters?.length ? data.universe.characters : data.characters;
    const places = data.universe?.locations?.length ? data.universe.locations : data.backgrounds;
    const card = cast.find((item) => item.id === pick.entityId) || places.find((item) => item.id === pick.entityId) || data.universe?.lookRefs?.find((item) => item.id === pick.entityId);
    const master = libraryMaster(card);
    const owned = card && "references" in card ? card.references?.find((item) => item.assetId === pick.assetId && item.s3Key) : undefined;
    const s3Key = (pick.assetId && pick.assetId === master.assetId ? master.s3Key : undefined) || owned?.s3Key || referenceStorageKey(pick.assetId);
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
  const written = buildCineFramePrompt({ data: hosted, sceneId: placed.id, frameRole: role, cineNodeId: "cine" });
  const prompt = written.includes("attached references")
    ? written
    : `${written}\nMatch the medium, materials, proportions, textures and finish of the attached references. Do not replace that visual world with a different one.`;
  const missingIdentity = mapped.find((item) => item.required && item.kind === "character" && !item.sendable);
  const locations = data.universe?.locations?.length ? data.universe.locations : data.backgrounds;
  const identityReady = mapped.some((item) => item.kind === "character" && item.sendable);
  let blocked: string | null = null;
  if (missingIdentity) {
    blocked = `Falta una imagen utilizable de ${missingIdentity.label}. Elige otra referencia de ese personaje. No se ha hecho ninguna llamada de pago.`;
  } else if (!directionIsOpen(data) && !identityReady && !(data.universe?.lookRefs ?? []).some((item) => libraryMaster(item).assetId)) {
    blocked = "La dirección artística sigue en los valores iniciales. Confírmala una vez para toda la producción, con las referencias que ya tienes.";
  } else if (shotNeedsPlace(placed) && locations.length > 0 && !place) {
    blocked = "Este plano necesita un decorado. Elige la imagen del espacio, no un nombre de la lista.";
  }
  return {
    model: "flash31",
    resolution: "2k",
    aspectRatio: data.visualDirection.aspectRatio,
    prompt,
    references: kept,
    omitted: shot?.overflow ?? [],
    ...(place && place.locationId !== scene.backgroundId ? { suggestedLocationId: place.locationId, suggestedZone: place.zone } : {}),
    ...(onCamera.join() !== scene.characters.join() ? { castIds: onCamera } : {}),
    blocked,
  };
}
