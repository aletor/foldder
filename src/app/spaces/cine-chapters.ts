import { applyCineImageStudioResult } from "./cine-engine";
import { libraryMaster } from "./cine-library";
import {
  makeCineId,
  type CineAnalysisResult,
  type CineApprovals,
  type CineAssetVersion,
  type CineChapter,
  type CineFrame,
  type CineImageStudioResult,
  type CineImageStudioSession,
  type CineNodeData,
  type CinePinnedReference,
  type CineScene,
  type CineUnresolvedMention,
} from "./cine-types";

function chaptersOf(data: CineNodeData): CineChapter[] {
  return data.chapters ?? [];
}

function replaceChapters(data: CineNodeData, chapters: CineChapter[], activeChapterId = data.activeChapterId): CineNodeData {
  return { ...data, chapters, activeChapterId };
}

function withOrders(chapters: CineChapter[]): CineChapter[] {
  return chapters.map((chapter, index) => ({ ...chapter, order: index + 1 }));
}

export function createCineChapter(data: CineNodeData, title?: string, id = makeCineId("cine_chapter")): CineNodeData {
  const chapters = chaptersOf(data);
  const chapter: CineChapter = {
    id,
    order: chapters.length + 1,
    title: title?.trim() || `Capítulo ${chapters.length + 1}`,
    script: { text: "", sourceKind: "text", scriptMode: "literary" },
    status: "empty",
    scenes: [],
    voiceTracks: [],
    audioAssets: [],
    postNotes: [],
    unresolvedMentions: [],
    approvals: {},
    pinnedReferences: [],
  };
  return replaceChapters(data, [...chapters, chapter], id);
}

export function updateCineChapter(data: CineNodeData, chapterId: string, patch: { title?: string; description?: string; script?: string }): CineNodeData {
  return replaceChapters(data, chaptersOf(data).map((chapter) => {
    if (chapter.id !== chapterId) return chapter;
    const text = patch.script ?? chapter.script.text;
    const textChanged = patch.script !== undefined && patch.script !== chapter.script.text;
    return {
      ...chapter,
      title: patch.title?.trim() || chapter.title,
      description: patch.description !== undefined ? patch.description : chapter.description,
      script: { ...chapter.script, text },
      planningStale: textChanged && chapter.scenes.length > 0 ? true : chapter.planningStale,
      approvals: textChanged ? { ...chapter.approvals, planning: "pending" } : chapter.approvals,
      status: text.trim() && chapter.status === "empty" ? "script_received" : chapter.status,
    };
  }));
}

export function reorderCineChapters(data: CineNodeData, chapterId: string, direction: -1 | 1): CineNodeData {
  const chapters = [...chaptersOf(data)];
  const index = chapters.findIndex((chapter) => chapter.id === chapterId);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= chapters.length) return data;
  const [item] = chapters.splice(index, 1);
  chapters.splice(next, 0, item!);
  return replaceChapters(data, withOrders(chapters));
}

export function deleteCineChapter(data: CineNodeData, chapterId: string): CineNodeData {
  const chapters = withOrders(chaptersOf(data).filter((chapter) => chapter.id !== chapterId));
  const activeChapterId = data.activeChapterId === chapterId ? chapters[0]?.id : data.activeChapterId;
  return replaceChapters(data, chapters, activeChapterId);
}

function cloneFrame(frame: CineFrame | undefined, copyMedia: boolean): CineFrame | undefined {
  if (!frame || !copyMedia) return undefined;
  return {
    ...frame,
    id: makeCineId("cine_frame"),
    status: frame.imageAssetId || frame.editedImageAssetId || frame.approvedImageAssetId ? "generated" : "draft",
    approvedImageAssetId: undefined,
    approvedImageS3Key: undefined,
  };
}

export function duplicateCineChapter(data: CineNodeData, chapterId: string, options: { copyMedia?: boolean } = {}): CineNodeData {
  const source = chaptersOf(data).find((chapter) => chapter.id === chapterId);
  if (!source) return data;
  const copyMedia = Boolean(options.copyMedia);
  const sceneIds = new Map<string, string>();
  const scenes = source.scenes.map((scene) => {
    const id = makeCineId("cine_scene");
    sceneIds.set(scene.id, id);
    return {
      ...scene,
      id,
      frames: copyMedia
        ? {
            single: cloneFrame(scene.frames.single, true),
            start: cloneFrame(scene.frames.start, true),
            end: cloneFrame(scene.frames.end, true),
          }
        : {},
      video: copyMedia && scene.video
        ? { ...scene.video, sceneId: id, status: scene.video.videoAssetId ? "generated" as const : scene.video.status }
        : undefined,
      videoSegments: undefined,
      approvals: {},
      pinnedReferences: undefined,
      videoOutdated: undefined,
      status: "draft" as const,
    };
  });
  const chapter: CineChapter = {
    ...source,
    id: makeCineId("cine_chapter"),
    order: chaptersOf(data).length + 1,
    title: `${source.title} copia`,
    status: source.script.text.trim() ? "script_received" : "empty",
    scenes,
    approvals: {},
    pinnedReferences: [],
    planningStale: false,
    planArchive: undefined,
    unresolvedMentions: source.unresolvedMentions.map((mention) => ({
      ...mention,
      id: makeCineId("cine_mention"),
      sceneIds: mention.sceneIds.map((sceneId) => sceneIds.get(sceneId) || sceneId),
    })),
  };
  return replaceChapters(data, [...chaptersOf(data), chapter], chapter.id);
}

function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function textMentions(text: string, name: string): boolean {
  const hay = fold(text);
  const needle = fold(name);
  if (!hay || needle.length < 3) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(hay);
}

function entityMentioned(text: string, name: string, aliases: string[] = []): boolean {
  if ([name, ...aliases].some((item) => textMentions(text, item))) return true;
  const head = name.split(/\s+/)[0] || "";
  return head.length >= 5 && textMentions(text, head);
}

const GENERIC_NAMES = new Set(["protagonista", "personaje", "hombre", "mujer", "nino", "nina", "localizacion principal"]);

function emptyScene(partial: Partial<CineScene>, index: number): CineScene {
  return {
    id: partial.id || makeCineId("cine_scene"),
    order: partial.order || index + 1,
    title: partial.title || `Plano ${index + 1}`,
    sourceText: partial.sourceText || "",
    visualSummary: partial.visualSummary || "",
    voiceOver: partial.voiceOver,
    onScreenText: partial.onScreenText,
    visualNotes: partial.visualNotes,
    durationSeconds: partial.durationSeconds,
    sceneKind: partial.sceneKind,
    visualOverride: partial.visualOverride,
    characters: partial.characters ?? [],
    backgroundId: partial.backgroundId,
    propIds: partial.propIds,
    shot: partial.shot ?? { shotType: "medium", cameraMovementType: "static_subtle", durationSeconds: partial.durationSeconds ?? 5, action: partial.visualSummary || partial.title || "" },
    framesMode: partial.framesMode || "single",
    frames: partial.frames || {},
    status: partial.status || "draft",
  };
}

function carryScene(previous: CineScene | undefined, next: CineScene): CineScene {
  if (!previous) return next;
  const video = previous.video;
  return {
    ...next,
    id: previous.id,
    frames: previous.frames,
    video,
    videoSegments: previous.videoSegments,
    approvals: previous.approvals,
    pinnedReferences: previous.pinnedReferences,
    status: previous.status === "draft" ? next.status : previous.status,
    videoOutdated: Boolean(video?.videoAssetId) || previous.videoOutdated,
  };
}

export function applyChapterAnalysis(data: CineNodeData, chapterId: string, analysis: CineAnalysisResult): CineNodeData {
  const universe = data.universe;
  const characters = universe?.characters ?? [];
  const locations = universe?.locations ?? [];
  const props = universe?.props ?? [];
  const drafted = analysis.scenes.map((scene, index) => {
    const text = [scene.sourceText, scene.visualSummary, scene.title].filter(Boolean).join(" ");
    const resolvedCharacters = characters
      .filter((character) => entityMentioned(text, character.name, character.aliases))
      .map((character) => character.id);
    const resolvedBackground = locations.find((location) => entityMentioned(text, location.name, location.aliases))?.id;
    const propIds = props.filter((prop) => entityMentioned(text, prop.name, prop.aliases)).map((prop) => prop.id);
    return emptyScene({
      ...scene,
      sourceText: scene.sourceText || text,
      characters: resolvedCharacters,
      backgroundId: resolvedBackground,
      propIds,
      frames: {},
      status: "draft",
    }, index);
  });
  const isKnown = (name: string) => (
    characters.some((character) => entityMentioned(name, character.name, character.aliases))
    || locations.some((location) => entityMentioned(name, location.name, location.aliases))
    || props.some((prop) => entityMentioned(name, prop.name, prop.aliases))
  );

  return replaceChapters(data, chaptersOf(data).map((chapter) => {
    if (chapter.id !== chapterId) return chapter;
    const hasMedia = chapter.scenes.some((scene) => hasFrameAsset(scene) || Boolean(scene.video?.videoAssetId));
    const incompatible = chapter.scenes.length > 0 && (chapter.scenes.length !== drafted.length || hasMedia);
    const scenes = drafted.map((scene, index) => carryScene(chapter.scenes[index], scene));
    const proposed = new Set<string>();
    for (const scene of scenes) {
      for (const name of scene.sourceText.match(/\p{Lu}\p{Ll}{2,}/gu) ?? []) proposed.add(name);
    }
    for (const character of analysis.characters) {
      if (character.name) proposed.add(character.name);
    }
    const mentions: CineUnresolvedMention[] = [...proposed]
      .filter((name) => !GENERIC_NAMES.has(fold(name)) && !isKnown(name))
      .map((name) => ({
        id: makeCineId("cine_mention"),
        kind: "character" as const,
        name,
        sceneIds: scenes.filter((scene) => textMentions(scene.sourceText, name)).map((scene) => scene.id),
      }));
    return {
      ...chapter,
      scenes,
      unresolvedMentions: mentions,
      planningStale: false,
      planArchive: incompatible ? chapter.scenes : chapter.planArchive,
      approvals: { ...chapter.approvals, planning: "pending" },
      status: scenes.length ? "analyzed" : chapter.status,
    };
  }));
}

export function associateChapterMention(data: CineNodeData, chapterId: string, mentionId: string, entityId: string): CineNodeData {
  return replaceChapters(data, chaptersOf(data).map((chapter) => {
    if (chapter.id !== chapterId) return chapter;
    const mention = chapter.unresolvedMentions.find((item) => item.id === mentionId);
    if (!mention) return chapter;
    return {
      ...chapter,
      unresolvedMentions: chapter.unresolvedMentions.filter((item) => item.id !== mentionId),
      scenes: chapter.scenes.map((scene) => {
        if (!mention.sceneIds.includes(scene.id)) return scene;
        if (mention.kind === "character") {
          return scene.characters.includes(entityId) ? scene : { ...scene, characters: [...scene.characters, entityId] };
        }
        if (mention.kind === "location") return { ...scene, backgroundId: entityId };
        const propIds = scene.propIds ?? [];
        return propIds.includes(entityId) ? scene : { ...scene, propIds: [...propIds, entityId] };
      }),
    };
  }));
}

export function restoreChapterPlan(data: CineNodeData, chapterId: string): CineNodeData {
  return replaceChapters(data, chaptersOf(data).map((chapter) => {
    if (chapter.id !== chapterId || !chapter.planArchive?.length) return chapter;
    return { ...chapter, scenes: chapter.planArchive, planArchive: chapter.scenes, planningStale: false };
  }));
}

function frameApproved(scene: CineScene): boolean {
  return [scene.frames.single, scene.frames.start, scene.frames.end].some((frame) => frame?.status === "approved" && (frame.approvedImageAssetId || frame.imageAssetId));
}

export function approveChapterLevel(data: CineNodeData, chapterId: string, level: keyof CineApprovals): CineNodeData {
  return replaceChapters(data, chaptersOf(data).map((chapter) => {
    if (chapter.id !== chapterId) return chapter;
    if (level === "planning") {
      return { ...chapter, planningStale: false, approvals: { ...chapter.approvals, planning: "approved" }, scenes: chapter.scenes.map((scene) => ({ ...scene, approvals: { ...scene.approvals, planning: "approved" } })) };
    }
    if (level === "frames") {
      const scenes = chapter.scenes.map((scene) => frameApproved(scene) || hasFrameAsset(scene)
        ? { ...scene, approvals: { ...scene.approvals, frames: "approved" as const } }
        : scene);
      const ready = scenes.length > 0 && scenes.every((scene) => scene.approvals?.frames === "approved");
      return { ...chapter, scenes, approvals: { ...chapter.approvals, frames: ready ? "approved" : "pending" } };
    }
    const scenes = chapter.scenes.map((scene) => scene.video?.videoAssetId && !scene.videoOutdated
      ? { ...scene, approvals: { ...scene.approvals, video: "approved" as const } }
      : scene);
    const ready = scenes.length > 0 && scenes.every((scene) => scene.approvals?.video === "approved");
    return { ...chapter, scenes, approvals: { ...chapter.approvals, video: ready ? "approved" : "pending" } };
  }));
}

function hasFrameAsset(scene: CineScene): boolean {
  return [scene.frames.single, scene.frames.start, scene.frames.end].some((frame) => frame?.approvedImageAssetId || frame?.editedImageAssetId || frame?.imageAssetId);
}

export function chapterSceneBlocked(data: CineNodeData, chapterId: string, scene: CineScene): string | null {
  const chapter = chaptersOf(data).find((item) => item.id === chapterId);
  const universe = data.universe;
  if (!chapter || !universe) return null;
  const pending = chapter.unresolvedMentions.filter((mention) => mention.sceneIds.includes(scene.id));
  if (pending.length) return `Falta asociar: ${pending.map((mention) => mention.name).join(", ")}`;
  for (const id of scene.characters) {
    const character = universe.characters.find((item) => item.id === id);
    if (!character || !libraryMaster(character).assetId) return `Falta la imagen de ${character?.name || "un personaje"}`;
  }
  if (scene.backgroundId) {
    const location = universe.locations.find((item) => item.id === scene.backgroundId);
    if (!location || !libraryMaster(location).assetId) return `Falta la imagen de ${location?.name || "la localización"}`;
  }
  return null;
}

function pinFor(entityId: string, kind: CinePinnedReference["entityKind"], assetId?: string, versions?: CineAssetVersion[]): CinePinnedReference | null {
  if (!assetId) return null;
  return { entityId, entityKind: kind, versionId: versions?.find((version) => version.assetId === assetId)?.id || assetId };
}

function stampPins(scene: CineScene, data: CineNodeData): CineScene {
  if (!frameApproved(scene) && scene.approvals?.frames !== "approved") return scene;
  const universe = data.universe;
  if (!universe) return scene;
  const pins = [...(scene.pinnedReferences ?? [])];
  const have = new Set(pins.map((pin) => pin.entityId));
  for (const id of scene.characters) {
    if (have.has(id)) continue;
    const character = universe.characters.find((item) => item.id === id);
    const pin = character ? pinFor(character.id, "character", libraryMaster(character).assetId, character.versions) : null;
    if (pin) pins.push(pin);
  }
  if (scene.backgroundId && !have.has(scene.backgroundId)) {
    const location = universe.locations.find((item) => item.id === scene.backgroundId);
    const pin = location ? pinFor(location.id, "location", libraryMaster(location).assetId, location.versions) : null;
    if (pin) pins.push(pin);
  }
  return { ...scene, pinnedReferences: pins };
}

export function projectChapterStudio(data: CineNodeData, chapterId: string): CineNodeData {
  const chapter = chaptersOf(data).find((item) => item.id === chapterId);
  if (!chapter) return data;
  const direction = data.universe?.visualDirection ?? data.visualDirection;
  return {
    ...data,
    productionMode: "single",
    productionChoice: undefined,
    chapters: undefined,
    universe: undefined,
    seriesTitle: undefined,
    activeChapterId: undefined,
    manualScript: chapter.script.text,
    visualDirection: direction,
    mode: direction.mode,
    characters: data.universe?.characters ?? [],
    backgrounds: data.universe?.locations ?? [],
    scenes: chapter.scenes,
    selectedSceneId: chapter.scenes[0]?.id,
    status: chapter.status,
    continuity: data.universe?.continuity ?? data.continuity,
  };
}

export function commitChapterView(root: CineNodeData, view: CineNodeData, chapterId: string): CineNodeData {
  return replaceChapters(root, chaptersOf(root).map((chapter) => {
    if (chapter.id !== chapterId) return chapter;
    const text = view.manualScript ?? chapter.script.text;
    const textChanged = text !== chapter.script.text;
    const scenes = view.scenes.map((scene) => stampPins(scene, root));
    return {
      ...chapter,
      script: { ...chapter.script, text },
      scenes,
      status: view.status,
      planningStale: textChanged && (chapter.scenes.length > 0 || scenes.length > 0) ? true : chapter.planningStale,
      approvals: {
        ...chapter.approvals,
        planning: textChanged ? "pending" : chapter.approvals.planning,
        frames: scenes.length > 0 && scenes.every(frameApproved) ? "approved" : "pending",
      },
    };
  }));
}

export function applyImageResultToChapter(data: CineNodeData, session: CineImageStudioSession, result: CineImageStudioResult): CineNodeData {
  if (!session.chapterId || session.kind !== "frame" || !session.sceneId || !result.assetId) return data;
  const chapter = chaptersOf(data).find((item) => item.id === session.chapterId);
  if (!chapter) return data;
  const before = chapter.scenes.find((scene) => scene.id === session.sceneId);
  const projected = projectChapterStudio(data, session.chapterId);
  const applied = applyCineImageStudioResult(projected, session, result);
  const scene = applied.scenes.find((item) => item.id === session.sceneId);
  if (!scene) return data;
  const role = session.frameRole || "single";
  const previousFrame = before?.frames[role];
  const remembered = previousFrame?.imageAssetId && previousFrame.imageAssetId !== result.assetId
    ? {
        id: makeCineId("cine_version"),
        assetId: previousFrame.imageAssetId,
        s3Key: previousFrame.imageS3Key,
        source: "generate" as const,
        createdAt: new Date().toISOString(),
      }
    : undefined;
  const currentFrame = scene.frames[role];
  const nextFrame = currentFrame
    ? { ...currentFrame, versions: remembered ? [...(previousFrame?.versions ?? []), remembered] : currentFrame.versions }
    : currentFrame;
  const frameChanged = Boolean(previousFrame?.imageAssetId && previousFrame.imageAssetId !== result.assetId);
  const nextScene: CineScene = {
    ...scene,
    frames: { ...scene.frames, [role]: nextFrame ? { ...nextFrame, status: previousFrame?.status === "approved" && frameChanged ? "generated" : nextFrame.status } : nextFrame },
    videoOutdated: frameChanged && Boolean(before?.video?.videoAssetId) ? true : before?.videoOutdated,
    approvals: frameChanged
      ? { ...scene.approvals, frames: "pending", video: before?.video?.videoAssetId ? "pending" : scene.approvals?.video }
      : scene.approvals,
    video: before?.video,
  };
  return replaceChapters(data, chaptersOf(data).map((item) => item.id === session.chapterId
    ? { ...item, scenes: item.scenes.map((candidate) => candidate.id === nextScene.id ? nextScene : candidate) }
    : item));
}

export function chapterProgress(chapter: CineChapter): { shots: number; duration: number; frames: number; videos: number } {
  return {
    shots: chapter.scenes.length,
    duration: chapter.scenes.reduce((sum, scene) => sum + (scene.shot?.durationSeconds ?? scene.durationSeconds ?? 0), 0),
    frames: chapter.scenes.filter(hasFrameAsset).length,
    videos: chapter.scenes.filter((scene) => scene.video?.videoAssetId).length,
  };
}
