import { libraryMaster } from "./cine-library";
import { markStoryboardStale } from "./cine-storyboard";
import {
  CINE_STATUS_LABELS,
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
  type CineVideoPlan,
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
  if (chapter.script.scriptMode === "technical" && chapter.approvals.planning !== "approved") return "La planificación técnica todavía no está aprobada";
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
    universe: data.universe,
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

export type OriginFrameDelivery = {
  chapterId?: string;
  sceneId: string;
  role: CineFrame["role"];
  /** Imagen que había al empezar. Solo se compara si `baselineKnown`. */
  baselineAssetId?: string;
  baselineKnown?: boolean;
  assetId: string;
  s3Key?: string;
  mode: "generate" | "edit";
  prompt?: string;
  negativePrompt?: string;
  controlIndex?: number;
};

export type OriginVideoDelivery = {
  chapterId?: string;
  sceneId: string;
  baselineVideoAssetId?: string;
  baselineKnown?: boolean;
  plan: CineVideoPlan;
};

function patchOriginScene(data: CineNodeData, chapterId: string | undefined, sceneId: string, map: (scene: CineScene) => CineScene): CineNodeData {
  const apply = (scenes: CineScene[]): CineScene[] | null => {
    if (!scenes.some((scene) => scene.id === sceneId)) return null;
    return scenes.map((scene) => scene.id === sceneId ? map(scene) : scene);
  };
  if (chapterId) {
    if (!chaptersOf(data).some((chapter) => chapter.id === chapterId)) return data;
    return replaceChapters(data, chaptersOf(data).map((chapter) => {
      if (chapter.id !== chapterId) return chapter;
      const scenes = apply(chapter.scenes);
      return scenes ? { ...chapter, scenes } : chapter;
    }));
  }
  const scenes = apply(data.scenes);
  return scenes ? { ...data, scenes } : data;
}

function assetVersion(assetId: string, s3Key?: string, note?: string): CineAssetVersion {
  return { id: makeCineId("cine_version"), assetId, s3Key, source: "generate", note, createdAt: new Date().toISOString() };
}

function placeFrame(scene: CineScene, delivery: OriginFrameDelivery, frame: CineFrame | undefined, write: (next: CineFrame) => CineScene): CineScene {
  const current = frame?.imageAssetId || undefined;
  const baseline = delivery.baselineAssetId || undefined;
  const diverged = Boolean(delivery.baselineKnown) && current !== baseline;
  if (frame?.status === "approved" && delivery.mode === "edit" && frame) {
    return write({ ...frame, versions: [...(frame.versions ?? []), assetVersion(delivery.assetId, delivery.s3Key, "corrección")] });
  }
  if (diverged) {
    if (!frame) return scene;
    return write({ ...frame, versions: [...(frame.versions ?? []), assetVersion(delivery.assetId, delivery.s3Key, "alternativa")] });
  }
  const existing = frame ?? {
    id: makeCineId("cine_frame"),
    role: delivery.role,
    prompt: delivery.prompt || "",
    negativePrompt: delivery.negativePrompt,
    status: "draft" as const,
  };
  const frameChanged = Boolean(existing.imageAssetId && existing.imageAssetId !== delivery.assetId);
  const remembered = frameChanged && existing.imageAssetId ? assetVersion(existing.imageAssetId, existing.imageS3Key) : undefined;
  return write({
    ...existing,
    prompt: delivery.prompt || existing.prompt,
    negativePrompt: delivery.negativePrompt || existing.negativePrompt,
    imageAssetId: delivery.mode === "generate" ? delivery.assetId : existing.imageAssetId,
    imageS3Key: delivery.mode === "generate" ? delivery.s3Key : existing.imageS3Key,
    editedImageAssetId: delivery.mode === "edit" ? delivery.assetId : existing.editedImageAssetId,
    editedImageS3Key: delivery.mode === "edit" ? delivery.s3Key : existing.editedImageS3Key,
    approvedImageAssetId: existing.approvedImageAssetId,
    approvedImageS3Key: existing.approvedImageS3Key,
    status: existing.status === "approved" && frameChanged ? "generated" : delivery.mode === "edit" ? "edited" : "generated",
    outdated: false,
    versions: remembered ? [...(existing.versions ?? []), remembered] : existing.versions,
  });
}

export function deliverOriginFrame(data: CineNodeData, delivery: OriginFrameDelivery): CineNodeData {
  const placed = patchOriginScene(data, delivery.chapterId, delivery.sceneId, (scene) => {
    if (delivery.controlIndex != null) {
      const controls = [...(scene.frames.controls ?? [])];
      const frame = controls[delivery.controlIndex];
      return placeFrame(scene, delivery, frame, (next) => {
        controls[delivery.controlIndex!] = next;
        return { ...scene, frames: { ...scene.frames, controls }, videoOutdated: Boolean(scene.video?.videoAssetId) || scene.videoOutdated };
      });
    }
    const frame = scene.frames[delivery.role];
    const before = frame?.imageAssetId;
    return placeFrame(scene, delivery, frame, (next) => {
      const frameChanged = Boolean(before && before !== next.imageAssetId);
      return {
        ...scene,
        frames: { ...scene.frames, [delivery.role]: next },
        status: delivery.role === "single" ? "frame_generated" : scene.status,
        video: scene.video,
        videoOutdated: frameChanged && scene.video?.videoAssetId ? true : scene.videoOutdated,
        approvals: frameChanged
          ? { ...scene.approvals, frames: "pending", video: scene.video?.videoAssetId ? "pending" : scene.approvals?.video }
          : scene.approvals,
      };
    });
  });
  const activeChanged = findDeliveredFrame(placed, delivery);
  return activeChanged ? markStoryboardStale(placed, delivery.chapterId, delivery.sceneId, { role: delivery.role, controlIndex: delivery.controlIndex }) : placed;
}

function findDeliveredFrame(data: CineNodeData, delivery: OriginFrameDelivery): boolean {
  const scenes = delivery.chapterId
    ? data.chapters?.find((chapter) => chapter.id === delivery.chapterId)?.scenes ?? []
    : data.scenes;
  const scene = scenes.find((item) => item.id === delivery.sceneId);
  const frame = delivery.controlIndex != null ? scene?.frames.controls?.[delivery.controlIndex] : scene?.frames[delivery.role];
  return frame?.imageAssetId === delivery.assetId || frame?.editedImageAssetId === delivery.assetId;
}

export function deliverOriginVideo(data: CineNodeData, delivery: OriginVideoDelivery): CineNodeData {
  return patchOriginScene(data, delivery.chapterId, delivery.sceneId, (scene) => {
    const current = scene.video?.videoAssetId || undefined;
    const baseline = delivery.baselineVideoAssetId || undefined;
    const incoming = delivery.plan.videoAssetId;
    const diverged = Boolean(delivery.baselineKnown) && current !== baseline;
    if (diverged) {
      if (!incoming || !scene.video || incoming === current) return scene;
      return {
        ...scene,
        video: { ...scene.video, versions: [...(scene.video.versions ?? []), assetVersion(incoming, delivery.plan.videoS3Key, "alternativa")] },
      };
    }
    const remembered = current && incoming && current !== incoming ? assetVersion(current, scene.video?.videoS3Key) : undefined;
    return {
      ...scene,
      video: {
        ...delivery.plan,
        sceneId: scene.id,
        approvedVideoAssetId: scene.video?.approvedVideoAssetId ?? delivery.plan.approvedVideoAssetId,
        approvedVideoS3Key: scene.video?.approvedVideoS3Key ?? delivery.plan.approvedVideoS3Key,
        versions: remembered ? [...(scene.video?.versions ?? []), remembered] : scene.video?.versions ?? delivery.plan.versions,
      },
      status: delivery.plan.status === "generated" || delivery.plan.status === "prepared" ? "ready_for_video" : scene.status,
    };
  });
}

export function markOriginFrameStatus(data: CineNodeData, input: { chapterId?: string; sceneId: string; role: CineFrame["role"]; status: CineFrame["status"]; prompt?: string; negativePrompt?: string }): CineNodeData {
  return patchOriginScene(data, input.chapterId, input.sceneId, (scene) => {
    const existing = scene.frames[input.role] ?? {
      id: makeCineId("cine_frame"),
      role: input.role,
      prompt: input.prompt || "",
      negativePrompt: input.negativePrompt,
      status: "draft" as const,
    };
    return { ...scene, frames: { ...scene.frames, [input.role]: { ...existing, status: input.status } } };
  });
}

export function applyImageResultToChapter(data: CineNodeData, session: CineImageStudioSession, result: CineImageStudioResult): CineNodeData {
  if (!session.chapterId || session.kind !== "frame" || !session.sceneId || !result.assetId) return data;
  return deliverOriginFrame(data, {
    chapterId: session.chapterId,
    sceneId: session.sceneId,
    role: session.frameRole || "single",
    baselineAssetId: session.baselineAssetId,
    baselineKnown: session.baselineAssetId !== undefined,
    assetId: result.assetId,
    s3Key: result.s3Key,
    mode: result.mode,
    prompt: result.promptUsed || session.prompt,
    negativePrompt: result.negativePromptUsed || session.negativePrompt,
  });
}

export function chapterPhaseLabel(chapter: CineChapter): string {
  const hasScript = Boolean(chapter.script.text.trim() || chapter.documents?.length);
  if (!hasScript && !chapter.scenes.length) return "Sin guion";
  if (chapter.script.scriptMode === "technical" && chapter.scenes.length && chapter.approvals.planning !== "approved") return "Planificación preparada";
  if (chapter.approvals.planning === "approved" && chapter.approvals.frames !== "approved") return "Planificación confirmada";
  return CINE_STATUS_LABELS[chapter.status];
}

export function chapterProgress(chapter: CineChapter): { shots: number; duration: number; frames: number; videos: number } {
  return {
    shots: chapter.scenes.length,
    duration: chapter.scenes.reduce((sum, scene) => sum + (scene.shot?.durationSeconds ?? scene.durationSeconds ?? 0), 0),
    frames: chapter.scenes.filter(hasFrameAsset).length,
    videos: chapter.scenes.filter((scene) => scene.video?.videoAssetId).length,
  };
}
