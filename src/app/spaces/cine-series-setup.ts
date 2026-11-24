import {
  makeCineId,
  type CineChapter,
  type CineNodeData,
  type CineUniverse,
} from "./cine-types";

function clone<T>(value: T): T {
  return structuredClone(value);
}

function defaultSeriesTitle(data: CineNodeData): string {
  const fromScript = data.sourceScript?.title?.trim();
  if (fromScript) return fromScript;
  const label = data.label?.trim();
  if (label && label.toLowerCase() !== "cine") return label;
  return "Serie";
}

function scriptText(data: CineNodeData): string {
  return data.manualScript?.trim() || data.sourceScript?.text?.trim() || "";
}

/** Una individual ya tiene material que la conversión debe llevar al capítulo 1. */
export function cineIndividualHasProduction(data: CineNodeData): boolean {
  return (
    data.characters.length > 0 ||
    data.backgrounds.length > 0 ||
    data.scenes.length > 0 ||
    Boolean(scriptText(data)) ||
    Boolean(data.continuity?.characterSheet || data.continuity?.locationSheet)
  );
}

function emptyUniverse(data: CineNodeData): CineUniverse {
  return {
    visualDirection: clone(data.visualDirection),
    characters: [],
    locations: [],
    props: [],
    voices: [],
    lookRefs: [],
    reusableReferences: [],
    ...(data.continuity ? { continuity: clone(data.continuity) } : {}),
  };
}

function withoutSeriesShell(data: CineNodeData): CineNodeData {
  // undefined explícito: patchData hace merge con el data anterior y un `delete` no limpia la clave.
  return {
    ...data,
    productionMode: "single",
    productionChoice: undefined,
    seriesTitle: undefined,
    universe: undefined,
    chapters: undefined,
    activeChapterId: undefined,
    selectedChapterIds: undefined,
  };
}

export function commitCineIndividualProduction(data: CineNodeData): CineNodeData {
  return withoutSeriesShell(data);
}

export function commitCineSeriesProduction(data: CineNodeData): CineNodeData {
  if (data.productionMode === "series" && data.productionChoice !== "pending") return data;
  return {
    ...data,
    productionMode: "series",
    productionChoice: undefined,
    seriesTitle: data.seriesTitle?.trim() || defaultSeriesTitle(data),
    universe: emptyUniverse(data),
    chapters: [],
    activeChapterId: undefined,
  };
}

function seriesOnlyAssets(data: CineNodeData): boolean {
  const universe = data.universe;
  if (!universe) return false;
  if (universe.props.length > 0 || universe.voices.length > 0 || universe.lookRefs.length > 0) return true;
  if (universe.reusableReferences.length > 0) return true;
  if ((universe.importProposals?.length ?? 0) > 0) return true;
  const graphic = universe.graphicIdentity;
  return Boolean(
    graphic && (graphic.logoAssetId || graphic.logoS3Key || graphic.lowerThirdNotes || graphic.titleCardNotes),
  );
}

/** Reversible mientras no haya un segundo capítulo ni fichas que solo existen en la serie. */
export function canRevertCineSeries(data: CineNodeData): boolean {
  if (data.productionMode !== "series" || data.productionChoice === "pending") return false;
  if ((data.chapters?.length ?? 0) > 1) return false;
  return !seriesOnlyAssets(data);
}

export function revertCineSeriesToIndividual(data: CineNodeData): CineNodeData {
  if (!canRevertCineSeries(data)) return data;
  const universe = data.universe;
  return withoutSeriesShell({
    ...data,
    visualDirection: universe?.visualDirection ?? data.visualDirection,
    characters: universe?.characters?.length ? universe.characters : data.characters,
    backgrounds: universe?.locations?.length ? universe.locations : data.backgrounds,
    continuity: universe?.continuity ?? data.continuity,
  });
}

export function convertCineIndividualToSeries(
  data: CineNodeData,
  ids?: { chapterId?: string },
): CineNodeData {
  if (data.productionMode === "series" && data.productionChoice !== "pending") return data;
  const chapterId = ids?.chapterId || makeCineId("cine_chapter");
  const text = data.manualScript || data.sourceScript?.text || "";
  const chapter: CineChapter = {
    id: chapterId,
    order: 1,
    title: data.sourceScript?.title?.trim() || "Capítulo 1",
    script: {
      text,
      sourceName: data.sourceScript?.title,
      sourceKind: data.sourceScript?.nodeId ? "connected" : "text",
      scriptMode: "literary",
    },
    status: data.status,
    scenes: clone(data.scenes),
    voiceTracks: [],
    audioAssets: [],
    postNotes: [],
    unresolvedMentions: [],
    approvals: {},
    pinnedReferences: [],
  };
  return {
    ...data,
    productionMode: "series",
    productionChoice: undefined,
    seriesTitle: data.seriesTitle?.trim() || defaultSeriesTitle(data),
    universe: {
      visualDirection: clone(data.visualDirection),
      characters: clone(data.characters),
      locations: clone(data.backgrounds),
      props: [],
      voices: [],
      lookRefs: [],
      reusableReferences: [],
      ...(data.continuity ? { continuity: clone(data.continuity) } : {}),
    },
    chapters: [chapter],
    activeChapterId: chapterId,
  };
}

/** Serie nueva vacía, o conversión si la individual ya tiene material. */
export function chooseCineSeriesProduction(data: CineNodeData, ids?: { chapterId?: string }): CineNodeData {
  if (cineIndividualHasProduction(data)) return convertCineIndividualToSeries(data, ids);
  return commitCineSeriesProduction(data);
}

export function renameCineSeries(data: CineNodeData, title: string): CineNodeData {
  const nextTitle = title.trim();
  if (!nextTitle || nextTitle === data.seriesTitle) return data;
  return { ...data, seriesTitle: nextTitle };
}

export function renameActiveCineChapter(data: CineNodeData, chapterId: string, title: string): CineNodeData {
  const nextTitle = title.trim();
  if (!nextTitle) return data;
  const chapters = data.chapters ?? [];
  if (!chapters.some((chapter) => chapter.id === chapterId && chapter.title !== nextTitle)) return data;
  return {
    ...data,
    chapters: chapters.map((chapter) => (chapter.id === chapterId ? { ...chapter, title: nextTitle } : chapter)),
  };
}

export function selectCineChapter(data: CineNodeData, chapterId: string): CineNodeData {
  if (data.activeChapterId === chapterId) return data;
  if (!(data.chapters ?? []).some((chapter) => chapter.id === chapterId)) return data;
  return { ...data, activeChapterId: chapterId };
}
