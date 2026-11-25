import {
  makeCineId,
  type CineAssetVersion,
  type CineBackground,
  type CineCharacter,
  type CineIdentityVariant,
  type CineLibraryReference,
  type CineLibraryStatus,
  type CineLocationZone,
  type CineLookKind,
  type CineLookRef,
  type CineNodeData,
  type CineProp,
  type CineUniverse,
  type CineVisualDirection,
  type CineVoice,
} from "./cine-types";

export type LibraryVisualKind = "character" | "location" | "prop" | "look";
export type LibraryKind = LibraryVisualKind | "voice";

export type LibraryGenerateRequest = {
  kind: LibraryVisualKind;
  id: string;
  intent: "version" | "complement";
  classification?: string;
};

export type LibraryImage = {
  assetId: string;
  s3Key?: string;
  name?: string;
};

export type LibraryWrite =
  | { ok: true; data: CineNodeData }
  | { ok: false; reason: "confirm-master" | "locked" | "missing" | "dependencies"; data: CineNodeData; dependents?: string[] };

type VisualCard = {
  id: string;
  name: string;
  isLocked?: boolean;
  libraryStatus?: CineLibraryStatus;
  references?: CineLibraryReference[];
  versions?: CineAssetVersion[];
  approvedImageAssetId?: string;
  approvedImageS3Key?: string;
  referenceImageAssetId?: string;
  referenceImageS3Key?: string;
};

export const CHARACTER_REFERENCE_VIEWS: Array<[string, string]> = [
  ["full_body", "Cuerpo entero"],
  ["face", "Rostro"],
  ["front", "Frontal"],
  ["profile", "Perfil"],
  ["back", "Trasera"],
  ["three_quarter", "Tres cuartos"],
  ["expression", "Expresiones"],
  ["wardrobe", "Vestuario"],
  ["texture", "Textura"],
  ["sheet", "Hoja de personaje"],
  ["other", "Otra"],
];

export const LOCATION_REFERENCE_VIEWS: Array<[string, string]> = [
  ["wide", "Vista general"],
  ["interior", "Interior"],
  ["exterior", "Exterior"],
  ["perspective", "Perspectiva"],
  ["zone", "Zona"],
  ["detail", "Detalle arquitectónico"],
  ["other", "Otra"],
];

export const PROP_REFERENCE_VIEWS: Array<[string, string]> = [
  ["wide", "Vista general"],
  ["detail", "Detalle"],
  ["perspective", "Perspectiva"],
  ["material", "Material"],
  ["context", "Referencia contextual"],
];

export const LOOK_REFERENCE_VIEWS: Array<[string, string]> = [
  ["style", "Estilo"],
  ["composition", "Composición"],
  ["lighting", "Iluminación"],
  ["color", "Color"],
  ["texture", "Textura"],
  ["photography", "Fotografía"],
  ["continuity", "Continuidad"],
];

export const LOOK_KIND_LABELS: Record<CineLookKind, string> = {
  style: "Estilo",
  lighting: "Iluminación",
  photography: "Fotografía",
  animation: "Animación",
  composition: "Composición",
  texture: "Textura",
  color: "Color",
  framing: "Encuadre",
};

function clone<T>(value: T): T {
  return structuredClone(value);
}

function nowStamp(): string {
  return new Date().toISOString();
}

function ensureUniverse(data: CineNodeData): CineUniverse {
  return data.universe ?? {
    visualDirection: clone(data.visualDirection),
    characters: [],
    locations: [],
    props: [],
    voices: [],
    lookRefs: [],
    reusableReferences: [],
  };
}

function cards(data: CineNodeData, kind: LibraryVisualKind): VisualCard[] {
  const universe = data.universe;
  if (!universe) return [];
  if (kind === "character") return universe.characters;
  if (kind === "location") return universe.locations;
  if (kind === "prop") return universe.props;
  return universe.lookRefs;
}

function writeCards(data: CineNodeData, kind: LibraryVisualKind, next: VisualCard[]): CineNodeData {
  const universe = ensureUniverse(data);
  if (kind === "character") return { ...data, universe: { ...universe, characters: next as CineCharacter[] } };
  if (kind === "location") return { ...data, universe: { ...universe, locations: next as CineBackground[] } };
  if (kind === "prop") return { ...data, universe: { ...universe, props: next as CineProp[] } };
  return { ...data, universe: { ...universe, lookRefs: next as CineLookRef[] } };
}

function mapCard(data: CineNodeData, kind: LibraryVisualKind, id: string, update: (card: VisualCard) => VisualCard): CineNodeData | null {
  const list = cards(data, kind);
  if (!list.some((card) => card.id === id)) return null;
  return writeCards(data, kind, list.map((card) => (card.id === id ? update(card) : card)));
}

export function libraryMaster(card?: {
  approvedImageAssetId?: string;
  approvedImageS3Key?: string;
  referenceImageAssetId?: string;
  referenceImageS3Key?: string;
  references?: Array<{ role: string; assetId?: string; s3Key?: string }>;
} | null): { assetId?: string; s3Key?: string } {
  if (!card) return {};
  if (card.approvedImageAssetId) return { assetId: card.approvedImageAssetId, s3Key: card.approvedImageS3Key };
  const masterRef = card.references?.find((reference) => reference.role === "master" && reference.assetId);
  if (masterRef?.assetId) return { assetId: masterRef.assetId, s3Key: masterRef.s3Key };
  if (card.referenceImageAssetId) return { assetId: card.referenceImageAssetId, s3Key: card.referenceImageS3Key };
  return {};
}

function hasApprovedMaster(card: VisualCard): boolean {
  return Boolean(card.approvedImageAssetId) || card.libraryStatus === "approved" || card.libraryStatus === "locked" || Boolean(card.isLocked);
}

function versionFrom(image: LibraryImage, source: CineAssetVersion["source"], note?: string): CineAssetVersion {
  return {
    id: makeCineId("cine_version"),
    assetId: image.assetId,
    s3Key: image.s3Key,
    source,
    note,
    createdAt: nowStamp(),
  };
}

function masterReference(image: LibraryImage): CineLibraryReference {
  return {
    id: makeCineId("cine_ref"),
    assetId: image.assetId,
    s3Key: image.s3Key,
    role: "master",
    createdAt: nowStamp(),
  };
}

export function libraryDependents(data: CineNodeData, kind: LibraryKind, id: string): string[] {
  const labels: string[] = [];
  const chapters = data.chapters ?? [];
  for (const chapter of chapters) {
    if (chapter.pinnedReferences.some((pin) => pin.entityId === id)) labels.push(`Pin · ${chapter.title}`);
    for (const scene of chapter.scenes) {
      const used = kind === "character"
        ? scene.characters.includes(id)
        : kind === "location"
          ? scene.backgroundId === id
          : kind === "prop"
            ? scene.propIds?.includes(id)
            : false;
      if (used) labels.push(`${chapter.title} · ${scene.title || `Plano ${scene.order}`}`);
    }
  }
  for (const scene of data.scenes) {
    const used = kind === "character"
      ? scene.characters.includes(id)
      : kind === "location"
        ? scene.backgroundId === id
        : kind === "prop"
          ? scene.propIds?.includes(id)
          : false;
    if (used) labels.push(`Producción · ${scene.title || `Plano ${scene.order}`}`);
  }
  for (const voice of data.universe?.voices ?? []) {
    if (voice.characterId === id) labels.push(`Voz · ${voice.name}`);
  }
  for (const prop of data.universe?.props ?? []) {
    if (prop.characterId === id || prop.locationId === id) labels.push(`Atrezo · ${prop.name}`);
  }
  return labels;
}

export function createLibraryEntity(data: CineNodeData, kind: LibraryKind, name?: string, id = makeCineId(`cine_${kind}`)): { data: CineNodeData; id: string } {
  const universe = ensureUniverse(data);
  if (kind === "voice") {
    const voice: CineVoice = { id, name: name?.trim() || "Voz", language: "gl" };
    return { id, data: { ...data, universe: { ...universe, voices: [...universe.voices, voice] } } };
  }
  if (kind === "character") {
    const character: CineCharacter = {
      id,
      name: name?.trim() || "Personaje",
      role: "secondary",
      description: "",
      visualPrompt: "",
      lockedTraits: [],
      libraryStatus: "draft",
      references: [],
      versions: [],
    };
    return { id, data: { ...data, universe: { ...universe, characters: [...universe.characters, character] } } };
  }
  if (kind === "location") {
    const location: CineBackground = {
      id,
      name: name?.trim() || "Localización",
      type: "interior",
      description: "",
      visualPrompt: "",
      libraryStatus: "draft",
      references: [],
      versions: [],
    };
    return { id, data: { ...data, universe: { ...universe, locations: [...universe.locations, location] } } };
  }
  if (kind === "prop") {
    const prop: CineProp = {
      id,
      name: name?.trim() || "Atrezo",
      description: "",
      visualPrompt: "",
      libraryStatus: "draft",
      references: [],
      versions: [],
    };
    return { id, data: { ...data, universe: { ...universe, props: [...universe.props, prop] } } };
  }
  const look: CineLookRef = {
    id,
    name: name?.trim() || "Referencia",
    kind: "style",
    libraryStatus: "draft",
    references: [],
    versions: [],
  };
  return { id, data: { ...data, universe: { ...universe, lookRefs: [...universe.lookRefs, look] } } };
}

export function updateLibraryEntity(
  data: CineNodeData,
  kind: LibraryKind,
  id: string,
  patch: Record<string, unknown>,
): CineNodeData {
  const universe = ensureUniverse(data);
  if (kind === "voice") {
    return {
      ...data,
      universe: {
        ...universe,
        voices: universe.voices.map((voice) => (voice.id === id ? { ...voice, ...patch } : voice)),
      },
    };
  }
  const next = mapCard(data, kind, id, (card) => ({ ...card, ...patch }));
  return next ?? data;
}

export function duplicateLibraryEntity(data: CineNodeData, kind: LibraryKind, id: string): CineNodeData {
  const universe = ensureUniverse(data);
  if (kind === "voice") {
    const voice = universe.voices.find((item) => item.id === id);
    if (!voice) return data;
    return { ...data, universe: { ...universe, voices: [...universe.voices, { ...clone(voice), id: makeCineId("cine_voice"), name: `${voice.name} copia` }] } };
  }
  const card = cards(data, kind).find((item) => item.id === id);
  if (!card) return data;
  const copy = { ...clone(card), id: makeCineId(`cine_${kind}`), name: `${card.name} copia`, isLocked: false, libraryStatus: "draft" as const };
  return writeCards(data, kind, [...cards(data, kind), copy]);
}

export function removeLibraryReference(data: CineNodeData, kind: LibraryVisualKind, id: string, referenceId: string): LibraryWrite {
  const card = cards(data, kind).find((item) => item.id === id);
  const reference = card?.references?.find((item) => item.id === referenceId);
  if (!card || !reference) return { ok: false, reason: "missing", data };
  if (reference.role === "master" && (card.isLocked || card.libraryStatus === "locked")) return { ok: false, reason: "locked", data };
  const dependents = reference.role === "master" ? libraryDependents(data, kind, id) : [];
  if (dependents.length) return { ok: false, reason: "dependencies", data, dependents };
  const remaining = (card.references ?? []).filter((item) => item.id !== referenceId);
  const nextMaster = remaining.find((item) => item.role === "master") ?? remaining[0];
  const next = mapCard(data, kind, id, (current) => ({
    ...current,
    references: remaining.map((item) => item.id === nextMaster?.id ? { ...item, role: "master" as const } : { ...item, role: item.role === "master" ? "extra" as const : item.role }),
    referenceImageAssetId: nextMaster?.assetId,
    referenceImageS3Key: nextMaster?.s3Key,
    ...(reference.role === "master" && current.approvedImageAssetId === reference.assetId ? { approvedImageAssetId: undefined, approvedImageS3Key: undefined, libraryStatus: "draft" as const } : {}),
  }));
  return { ok: true, data: next ?? data };
}

export function deleteLibraryEntity(data: CineNodeData, kind: LibraryKind, id: string): LibraryWrite {
  const dependents = libraryDependents(data, kind, id);
  if (dependents.length) return { ok: false, reason: "dependencies", data, dependents };
  const universe = ensureUniverse(data);
  if (kind === "voice") {
    return { ok: true, data: { ...data, universe: { ...universe, voices: universe.voices.filter((voice) => voice.id !== id) } } };
  }
  return { ok: true, data: writeCards(data, kind, cards(data, kind).filter((card) => card.id !== id)) };
}

export function importLibraryImages(
  data: CineNodeData,
  kind: LibraryVisualKind,
  id: string,
  images: LibraryImage[],
  classification?: string,
): CineNodeData {
  const files = images.filter((image) => image.assetId);
  if (!files.length) return data;
  const next = mapCard(data, kind, id, (card) => {
    let current = card;
    for (const image of files) {
      const master = libraryMaster(current);
      if (!master.assetId) {
        current = {
          ...current,
          referenceImageAssetId: image.assetId,
          referenceImageS3Key: image.s3Key,
          references: [...(current.references ?? []).filter((reference) => reference.role !== "master"), masterReference(image)],
          versions: [...(current.versions ?? []), versionFrom(image, "import", image.name)],
          libraryStatus: current.libraryStatus ?? "draft",
        };
        continue;
      }
      current = {
        ...current,
        references: [
          ...(current.references ?? []),
          {
            id: makeCineId("cine_ref"),
            assetId: image.assetId,
            s3Key: image.s3Key,
            role: "extra" as const,
            classification,
            note: image.name,
            createdAt: nowStamp(),
          },
        ],
      };
    }
    return current;
  });
  return next ?? data;
}

export function classifyLibraryReference(
  data: CineNodeData,
  kind: LibraryVisualKind,
  id: string,
  referenceId: string,
  classification: string,
): CineNodeData {
  const next = mapCard(data, kind, id, (card) => ({
    ...card,
    references: (card.references ?? []).map((reference) => (
      reference.id === referenceId ? { ...reference, classification } : reference
    )),
  }));
  return next ?? data;
}

export function setLibraryMaster(
  data: CineNodeData,
  kind: LibraryVisualKind,
  id: string,
  image: LibraryImage,
  confirmed = false,
): LibraryWrite {
  const card = cards(data, kind).find((item) => item.id === id);
  if (!card) return { ok: false, reason: "missing", data };
  if (card.isLocked || card.libraryStatus === "locked") return { ok: false, reason: "locked", data };
  if (hasApprovedMaster(card) && card.approvedImageAssetId && card.approvedImageAssetId !== image.assetId && !confirmed) {
    return { ok: false, reason: "confirm-master", data };
  }
  const previous = libraryMaster(card);
  const next = mapCard(data, kind, id, (current) => ({
    ...current,
    approvedImageAssetId: image.assetId,
    approvedImageS3Key: image.s3Key,
    references: [
      ...(current.references ?? []).filter((reference) => reference.role !== "master"),
      masterReference(image),
    ],
    versions: previous.assetId && previous.assetId !== image.assetId
      ? [...(current.versions ?? []), versionFrom({ assetId: previous.assetId, s3Key: previous.s3Key }, "restore", "Maestra anterior")]
      : current.versions ?? [],
    libraryStatus: current.libraryStatus === "draft" || !current.libraryStatus ? "approved" : current.libraryStatus,
  }));
  return { ok: true, data: next ?? data };
}

export function approveLibraryEntity(data: CineNodeData, kind: LibraryVisualKind, id: string): CineNodeData {
  const card = cards(data, kind).find((item) => item.id === id);
  if (!card || card.isLocked) return data;
  const master = libraryMaster(card);
  const next = mapCard(data, kind, id, (current) => ({
    ...current,
    libraryStatus: "approved",
    ...(master.assetId && !current.approvedImageAssetId
      ? { approvedImageAssetId: master.assetId, approvedImageS3Key: master.s3Key }
      : {}),
  }));
  return next ?? data;
}

export function lockLibraryEntity(data: CineNodeData, kind: LibraryVisualKind, id: string, locked: boolean): CineNodeData {
  const next = mapCard(data, kind, id, (card) => ({
    ...card,
    isLocked: locked,
    libraryStatus: locked ? "locked" : card.libraryStatus === "locked" ? "approved" : card.libraryStatus ?? "draft",
  }));
  return next ?? data;
}

export function restoreLibraryVersion(
  data: CineNodeData,
  kind: LibraryVisualKind,
  id: string,
  versionId: string,
  confirmed = false,
): LibraryWrite {
  const card = cards(data, kind).find((item) => item.id === id);
  const version = card?.versions?.find((item) => item.id === versionId);
  if (!card || !version?.assetId) return { ok: false, reason: "missing", data };
  return setLibraryMaster(data, kind, id, { assetId: version.assetId, s3Key: version.s3Key }, confirmed);
}

export function addLibraryVariant(data: CineNodeData, characterId: string, name: string): CineNodeData {
  const variant: CineIdentityVariant = { id: makeCineId("cine_variant"), name: name.trim() || "Variante" };
  const next = mapCard(data, "character", characterId, (card) => {
    const character = card as CineCharacter;
    return { ...character, variants: [...(character.variants ?? []), variant] };
  });
  return next ?? data;
}

export function addLocationZone(data: CineNodeData, locationId: string, name: string): CineNodeData {
  const zone: CineLocationZone = { id: makeCineId("cine_zone"), name: name.trim() || "Zona" };
  const next = mapCard(data, "location", locationId, (card) => {
    const location = card as CineBackground;
    return { ...location, zones: [...(location.zones ?? []), zone] };
  });
  return next ?? data;
}

/** Copia la ficha del universo sobre la raíz para reutilizar los prompts de Cine. */
export function libraryPromptScope(data: CineNodeData, kind: LibraryVisualKind, id: string): CineNodeData {
  const universe = data.universe;
  if (!universe) return data;
  const visualDirection = universe.visualDirection ?? data.visualDirection;
  if (kind === "character") {
    const character = universe.characters.find((item) => item.id === id);
    return { ...data, visualDirection, characters: character ? [character] : data.characters };
  }
  if (kind === "location") {
    const location = universe.locations.find((item) => item.id === id);
    return { ...data, visualDirection, backgrounds: location ? [location] : data.backgrounds };
  }
  return { ...data, visualDirection };
}

export function updateUniverseVisualDirection(data: CineNodeData, patch: Partial<CineVisualDirection>): CineNodeData {
  const universe = ensureUniverse(data);
  const visualDirection = { ...(universe.visualDirection ?? data.visualDirection), ...patch };
  return {
    ...data,
    visualDirection,
    universe: { ...universe, visualDirection },
  };
}

export function importDirectionReferences(data: CineNodeData, images: LibraryImage[], kind: CineLookKind = "style"): CineNodeData {
  const universe = ensureUniverse(data);
  const looks = images.filter((image) => image.assetId).map((image): CineLookRef => ({
    id: makeCineId("cine_look"),
    name: image.name?.trim() || LOOK_KIND_LABELS[kind],
    kind,
    libraryStatus: "draft",
    referenceImageAssetId: image.assetId,
    referenceImageS3Key: image.s3Key,
    references: [{ id: makeCineId("cine_ref"), assetId: image.assetId, s3Key: image.s3Key, role: "style", createdAt: nowStamp() }],
    versions: [],
  }));
  if (!looks.length) return data;
  return { ...data, universe: { ...universe, lookRefs: [...universe.lookRefs, ...looks] } };
}

/** El fotograma entra en la biblioteca. No cambia ninguna maestra ni los pins. */
export function saveFrameAsReusableReference(
  data: CineNodeData,
  frame: { assetId: string; s3Key?: string; chapterId?: string; sceneId?: string; frameId?: string; note?: string; characterIds?: string[]; locationId?: string },
): CineNodeData {
  if (!frame.assetId) return data;
  const universe = ensureUniverse(data);
  const already = universe.reusableReferences.some((reference) => reference.origin?.frameId && reference.origin.frameId === frame.frameId);
  if (already) return data;
  return {
    ...data,
    universe: {
      ...universe,
      reusableReferences: [
        ...universe.reusableReferences,
        {
          id: makeCineId("cine_ref"),
          assetId: frame.assetId,
          s3Key: frame.s3Key,
          role: "saved_frame",
          note: frame.note,
          origin: {
            chapterId: frame.chapterId,
            sceneId: frame.sceneId,
            frameId: frame.frameId,
            characterIds: frame.characterIds,
            locationId: frame.locationId,
          },
          createdAt: nowStamp(),
        },
      ],
    },
  };
}

export function applyLibraryImageResult(
  data: CineNodeData,
  target: { kind: LibraryVisualKind; id: string; intent: "version" | "complement"; classification?: string },
  result: { assetId: string; s3Key?: string; mode?: "generate" | "edit" },
): CineNodeData {
  if (!result.assetId) return data;
  const source = result.mode === "edit" ? "edit" : "generate";
  const next = mapCard(data, target.kind, target.id, (card) => {
    const image = { assetId: result.assetId, s3Key: result.s3Key };
    const master = libraryMaster(card);
    const withVersion = { ...card, versions: [...(card.versions ?? []), versionFrom(image, source)] };
    if (!master.assetId) {
      return {
        ...withVersion,
        referenceImageAssetId: image.assetId,
        referenceImageS3Key: image.s3Key,
        references: [...(card.references ?? []).filter((reference) => reference.role !== "master"), masterReference(image)],
        libraryStatus: card.libraryStatus && card.libraryStatus !== "draft" ? card.libraryStatus : "generated",
      };
    }
    if (target.intent === "complement") {
      return {
        ...withVersion,
        references: [
          ...(card.references ?? []),
          {
            id: makeCineId("cine_ref"),
            assetId: image.assetId,
            s3Key: image.s3Key,
            role: "extra" as const,
            classification: target.classification,
            createdAt: nowStamp(),
          },
        ],
      };
    }
    return withVersion;
  });
  return next ?? data;
}
