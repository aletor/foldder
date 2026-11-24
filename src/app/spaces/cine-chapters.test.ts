import { describe, expect, it } from "vitest";

import { analyzeCineScript, applyCineAnalysisToData, buildCineMediaListOutput } from "./cine-engine";
import {
  applyChapterAnalysis,
  applyImageResultToChapter,
  deliverOriginFrame,
  deliverOriginVideo,
  approveChapterLevel,
  associateChapterMention,
  chapterSceneBlocked,
  commitChapterView,
  createCineChapter,
  deleteCineChapter,
  duplicateCineChapter,
  projectChapterStudio,
  reorderCineChapters,
  restoreChapterPlan,
  updateCineChapter,
} from "./cine-chapters";
import { createLibraryEntity, importLibraryImages, saveFrameAsReusableReference } from "./cine-library";
import { chooseCineSeriesProduction } from "./cine-series-setup";
import { createEmptyCineNodeData, normalizeCineData, type CineImageStudioSession, type CineNodeData } from "./cine-types";

function claymation(): CineNodeData {
  let data = chooseCineSeriesProduction(createEmptyCineNodeData(), { chapterId: "seed" });
  data = createCineChapter(data, "Primeiro día de Brais", "chapter_1");
  data = deleteCineChapter(data, data.chapters?.find((chapter) => chapter.id !== "chapter_1")?.id || "");
  for (const [id, name, asset] of [
    ["lara", "Lara", "asset://lara"],
    ["brais", "Brais", "asset://brais"],
    ["xose", "Xosé", "asset://xose"],
  ] as const) {
    data = createLibraryEntity(data, "character", name, id).data;
    data = importLibraryImages(data, "character", id, [{ assetId: asset }]);
  }
  data = createLibraryEntity(data, "location", "Oficina compartida", "office").data;
  data = importLibraryImages(data, "location", "office", [{ assetId: "asset://office" }]);
  for (const [id, name, asset] of [
    ["tablet", "Tableta gris", "asset://tablet"],
    ["mug", "Taza", "asset://mug"],
    ["folders", "Carpetas de colores", "asset://folders"],
  ] as const) {
    data = createLibraryEntity(data, "prop", name, id).data;
    data = importLibraryImages(data, "prop", id, [{ assetId: asset }]);
  }
  return data;
}

describe("cine chapters", () => {
  it("creates, renames, reorders and duplicates chapters without colliding ids", () => {
    let data = createCineChapter(chooseCineSeriesProduction(createEmptyCineNodeData()), "Uno", "chapter_1");
    data = createCineChapter(data, "Dos", "chapter_2");
    data = updateCineChapter(data, "chapter_2", { title: "A máquina das cartas", description: "Cartas" });
    data = reorderCineChapters(data, "chapter_2", -1);
    expect(data.chapters?.map((chapter) => chapter.id)).toEqual(["chapter_2", "chapter_1"]);
    expect(data.chapters?.map((chapter) => chapter.order)).toEqual([1, 2]);
    expect(data.chapters?.[0]?.description).toBe("Cartas");
    const copy = duplicateCineChapter(data, "chapter_2");
    const duplicated = copy.chapters?.find((chapter) => chapter.title === "A máquina das cartas copia");
    expect(duplicated?.id).not.toBe("chapter_2");
    expect(duplicated?.approvals).toEqual({});
    expect(duplicated?.scenes.every((scene) => !scene.video && !scene.frames.single)).toBe(true);
    const stored = normalizeCineData(copy);
    expect(stored.activeChapterId).toBe(duplicated?.id);
    expect(normalizeCineData(stored).chapters?.map((chapter) => chapter.id)).toEqual(stored.chapters?.map((chapter) => chapter.id));
  });

  it("deletes a chapter and keeps the shared universe", () => {
    const data = claymation();
    const removed = deleteCineChapter(data, "chapter_1");
    expect(removed.chapters?.some((chapter) => chapter.id === "chapter_1")).toBe(false);
    expect(removed.universe?.characters.map((character) => character.id)).toEqual(["lara", "brais", "xose"]);
    expect(removed.universe?.locations[0]?.approvedImageAssetId || removed.universe?.locations[0]?.referenceImageAssetId).toBeTruthy();
  });

  it("analyzes one chapter against the universe and leaves the other chapter untouched", () => {
    let data = claymation();
    data = createCineChapter(data, "A máquina das cartas", "chapter_2");
    data = updateCineChapter(data, "chapter_1", { script: "Lara entra en la oficina con Brais. La tableta gris está junto a la taza." });
    data = updateCineChapter(data, "chapter_2", { script: "Xosé abre las carpetas de colores en la oficina. Lara mira." });
    const before = data.chapters?.find((chapter) => chapter.id === "chapter_1");
    data = applyChapterAnalysis(data, "chapter_2", analyzeCineScript(data.chapters?.find((chapter) => chapter.id === "chapter_2")?.script.text || ""));
    const first = data.chapters?.find((chapter) => chapter.id === "chapter_1");
    const second = data.chapters?.find((chapter) => chapter.id === "chapter_2");
    expect(first).toEqual(before);
    expect(data.universe?.characters).toHaveLength(3);
    expect(second?.scenes[0]?.characters).toEqual(expect.arrayContaining(["lara", "xose"]));
    expect(second?.scenes[0]?.backgroundId).toBe("office");
    expect(second?.scenes[0]?.propIds).toEqual(expect.arrayContaining(["folders"]));
    expect(second?.unresolvedMentions).toEqual([]);
  });

  it("keeps an unknown name out of the universe until it is associated", () => {
    let data = claymation();
    data = updateCineChapter(data, "chapter_1", { script: "Nerea cruza la oficina con Lara." });
    data = applyChapterAnalysis(data, "chapter_1", analyzeCineScript("Nerea cruza la oficina con Lara."));
    const chapter = data.chapters?.[0];
    expect(data.universe?.characters.map((character) => character.name)).toEqual(["Lara", "Brais", "Xosé"]);
    const mention = chapter?.unresolvedMentions.find((item) => item.name === "Nerea");
    expect(mention?.kind).toBe("character");
    expect(chapterSceneBlocked(data, "chapter_1", chapter!.scenes[0]!)).toMatch(/Nerea/);
    data = associateChapterMention(data, "chapter_1", mention!.id, "lara");
    expect(data.chapters?.[0]?.unresolvedMentions.some((item) => item.name === "Nerea")).toBe(false);
    expect(data.chapters?.[0]?.scenes[0]?.characters).toContain("lara");
  });

  it("keeps the previous plan recoverable and does not drop an approved video", () => {
    let data = claymation();
    data = applyChapterAnalysis(data, "chapter_1", analyzeCineScript("Lara entra en la oficina."));
    const sceneId = data.chapters?.[0]?.scenes[0]?.id || "";
    data = commitChapterView(data, {
      ...projectChapterStudio(data, "chapter_1"),
      scenes: data.chapters![0]!.scenes.map((scene) => ({
        ...scene,
        frames: { single: { id: "frame_1", role: "single", prompt: "Lara", imageAssetId: "asset://frame", approvedImageAssetId: "asset://frame", status: "approved" } },
        video: { sceneId: scene.id, mode: "image_to_video", status: "generated", durationSeconds: 4, aspectRatio: "16:9", prompt: "camina", videoAssetId: "asset://video" },
        approvals: { frames: "approved", video: "approved" },
      })),
    }, "chapter_1");
    data = applyChapterAnalysis(data, "chapter_1", analyzeCineScript("Lara entra en la oficina.\n\nBrais responde desde la mesa."));
    const chapter = data.chapters?.[0];
    expect(chapter?.planArchive?.length).toBe(1);
    expect(chapter?.scenes[0]?.id).toBe(sceneId);
    expect(chapter?.scenes[0]?.video?.videoAssetId).toBe("asset://video");
    expect(chapter?.scenes[0]?.frames.single?.approvedImageAssetId).toBe("asset://frame");
    const restored = restoreChapterPlan(data, "chapter_1");
    expect(restored.chapters?.[0]?.scenes).toHaveLength(1);
  });

  it("writes an image result to the chapter that started it", () => {
    let data = claymation();
    data = createCineChapter(data, "A máquina das cartas", "chapter_2");
    data = applyChapterAnalysis(data, "chapter_1", analyzeCineScript("Lara entra en la oficina."));
    data = applyChapterAnalysis(data, "chapter_2", analyzeCineScript("Brais mira la tableta gris."));
    data = { ...data, activeChapterId: "chapter_2" };
    const sceneId = data.chapters?.find((chapter) => chapter.id === "chapter_1")?.scenes[0]?.id || "";
    const session: CineImageStudioSession = {
      cineNodeId: "cine_1",
      nanoNodeId: "nano_1",
      kind: "frame",
      sceneId,
      frameRole: "single",
      chapterId: "chapter_1",
      prompt: "Lara",
      returnTab: "storyboard",
      mode: "generate",
    };
    const next = applyImageResultToChapter(data, session, { assetId: "asset://frame-1", mode: "generate" });
    expect(next.activeChapterId).toBe("chapter_2");
    expect(next.chapters?.find((chapter) => chapter.id === "chapter_1")?.scenes[0]?.frames.single?.imageAssetId).toBe("asset://frame-1");
    expect(next.chapters?.find((chapter) => chapter.id === "chapter_2")?.scenes[0]?.frames.single).toBeUndefined();
    expect(next.scenes).toEqual(data.scenes);
    expect(next.universe?.characters.find((character) => character.id === "lara")?.approvedImageAssetId).toBeUndefined();
  });

  it("keeps approvals independent and marks only the affected video when the frame changes", () => {
    let data = claymation();
    data = applyChapterAnalysis(data, "chapter_1", analyzeCineScript("Lara entra en la oficina."));
    const scene = data.chapters![0]!.scenes[0]!;
    data = commitChapterView(data, {
      ...projectChapterStudio(data, "chapter_1"),
      scenes: [{
        ...scene,
        frames: { single: { id: "frame_1", role: "single", prompt: "Lara", imageAssetId: "asset://frame-a", status: "generated" } },
        video: { sceneId: scene.id, mode: "image_to_video", status: "generated", durationSeconds: 4, aspectRatio: "16:9", prompt: "camina", videoAssetId: "asset://video" },
      }],
    }, "chapter_1");
    data = approveChapterLevel(data, "chapter_1", "planning");
    expect(data.chapters?.[0]?.approvals.planning).toBe("approved");
    expect(data.chapters?.[0]?.approvals.video).not.toBe("approved");
    const session: CineImageStudioSession = {
      cineNodeId: "cine_1",
      nanoNodeId: "nano_1",
      kind: "frame",
      sceneId: scene.id,
      frameRole: "single",
      chapterId: "chapter_1",
      prompt: "Lara",
      returnTab: "storyboard",
      mode: "generate",
    };
    const next = applyImageResultToChapter(data, session, { assetId: "asset://frame-b", mode: "generate" });
    const updated = next.chapters?.[0]?.scenes[0];
    expect(updated?.frames.single?.imageAssetId).toBe("asset://frame-b");
    expect(updated?.frames.single?.versions?.some((version) => version.assetId === "asset://frame-a")).toBe(true);
    expect(updated?.video?.videoAssetId).toBe("asset://video");
    expect(updated?.videoOutdated).toBe(true);
    expect(updated?.approvals?.video).toBe("pending");
    expect(next.chapters?.[0]?.approvals.planning).toBe("approved");
  });

  it("stores a reusable frame without changing the master and leaves media_list on the root", () => {
    const data = claymation();
    const rootList = buildCineMediaListOutput(data, "cine_1");
    const saved = saveFrameAsReusableReference(data, {
      assetId: "asset://frame",
      chapterId: "chapter_1",
      sceneId: "scene_1",
      frameId: "frame_1",
      characterIds: ["lara"],
      locationId: "office",
      note: "Lara en la oficina",
    });
    expect(saved.universe?.reusableReferences[0]?.origin).toMatchObject({ chapterId: "chapter_1", characterIds: ["lara"], locationId: "office" });
    expect(saved.universe?.characters.find((character) => character.id === "lara")?.referenceImageAssetId).toBe("asset://lara");
    const analyzed = applyChapterAnalysis(saved, "chapter_1", analyzeCineScript("Lara entra en la oficina."));
    expect(buildCineMediaListOutput(analyzed, "cine_1").items).toEqual(rootList.items);
    expect(analyzed.scenes).toEqual(saved.scenes);
  });

  it("keeps edits on other shots when a frame result arrives", () => {
    let data = claymation();
    data = applyChapterAnalysis(data, "chapter_1", analyzeCineScript("Lara entra en la oficina."));
    const origin = data.chapters![0]!.scenes[0]!;
    const other = { ...origin, id: "scene_other", order: 2, title: "Otro plano", frames: {}, video: undefined };
    data = commitChapterView(data, { ...projectChapterStudio(data, "chapter_1"), scenes: [origin, other] }, "chapter_1");
    data = {
      ...data,
      chapters: data.chapters!.map((chapter) => chapter.id === "chapter_1"
        ? { ...chapter, scenes: chapter.scenes.map((scene) => scene.id === "scene_other" ? { ...scene, title: "Editado mientras generaba" } : scene) }
        : chapter),
    };
    const next = deliverOriginFrame(data, {
      chapterId: "chapter_1",
      sceneId: origin.id,
      role: "single",
      baselineAssetId: "",
      baselineKnown: true,
      assetId: "asset://frame-new",
      mode: "generate",
    });
    const scenes = next.chapters![0]!.scenes;
    expect(scenes).toHaveLength(2);
    expect(scenes[1]?.title).toBe("Editado mientras generaba");
    expect(scenes[0]?.frames.single?.imageAssetId).toBe("asset://frame-new");
    expect(scenes.find((scene) => scene.id === "scene_missing")).toBeUndefined();
  });

  it("stores a concurrent frame as an alternative and does not recreate a deleted shot", () => {
    let data = claymation();
    data = applyChapterAnalysis(data, "chapter_1", analyzeCineScript("Lara entra en la oficina."));
    const origin = data.chapters![0]!.scenes[0]!;
    data = commitChapterView(data, {
      ...projectChapterStudio(data, "chapter_1"),
      scenes: [{
        ...origin,
        frames: { single: { id: "frame_1", role: "single", prompt: "Lara", imageAssetId: "asset://frame-c", approvedImageAssetId: "asset://frame-c", status: "approved" } },
      }],
    }, "chapter_1");
    const alternative = deliverOriginFrame(data, {
      chapterId: "chapter_1",
      sceneId: origin.id,
      role: "single",
      baselineAssetId: "asset://frame-a",
      baselineKnown: true,
      assetId: "asset://frame-b",
      mode: "generate",
    });
    const frame = alternative.chapters![0]!.scenes[0]!.frames.single;
    expect(frame?.imageAssetId).toBe("asset://frame-c");
    expect(frame?.approvedImageAssetId).toBe("asset://frame-c");
    expect(frame?.status).toBe("approved");
    expect(frame?.versions?.some((version) => version.assetId === "asset://frame-b" && version.note === "alternativa")).toBe(true);
    const removed = {
      ...alternative,
      chapters: alternative.chapters!.map((chapter) => ({ ...chapter, scenes: [] })),
    };
    const afterDelete = deliverOriginFrame(removed, {
      chapterId: "chapter_1",
      sceneId: origin.id,
      role: "single",
      baselineKnown: true,
      baselineAssetId: "asset://frame-c",
      assetId: "asset://frame-b",
      mode: "generate",
    });
    expect(afterDelete.chapters![0]!.scenes).toHaveLength(0);
  });

  it("keeps another shot and the current video when a video result returns", () => {
    let data = claymation();
    data = applyChapterAnalysis(data, "chapter_1", analyzeCineScript("Lara entra en la oficina."));
    const origin = data.chapters![0]!.scenes[0]!;
    const other = { ...origin, id: "scene_other", order: 2, title: "Plano tocado", frames: {} };
    const withVideo = {
      ...origin,
      video: { sceneId: origin.id, mode: "image_to_video" as const, status: "generated" as const, durationSeconds: 6, aspectRatio: "16:9" as const, prompt: "camina", videoAssetId: "asset://video-live" },
    };
    data = commitChapterView(data, { ...projectChapterStudio(data, "chapter_1"), scenes: [withVideo, other] }, "chapter_1");
    const next = deliverOriginVideo(data, {
      chapterId: "chapter_1",
      sceneId: origin.id,
      baselineVideoAssetId: "asset://video-old",
      baselineKnown: true,
      plan: { ...withVideo.video, videoAssetId: "asset://video-new", status: "generated" },
    });
    expect(next.chapters![0]!.scenes[1]?.title).toBe("Plano tocado");
    expect(next.chapters![0]!.scenes[0]?.video?.videoAssetId).toBe("asset://video-live");
    expect(next.chapters![0]!.scenes[0]?.video?.versions?.some((version) => version.assetId === "asset://video-new")).toBe(true);
    const gone = deliverOriginVideo({ ...next, chapters: next.chapters!.map((chapter) => ({ ...chapter, scenes: chapter.scenes.filter((scene) => scene.id !== origin.id) })) }, {
      chapterId: "chapter_1",
      sceneId: origin.id,
      baselineKnown: true,
      baselineVideoAssetId: "asset://video-live",
      plan: { ...withVideo.video, videoAssetId: "asset://video-new", status: "generated" },
    });
    expect(gone.chapters![0]!.scenes.some((scene) => scene.id === origin.id)).toBe(false);
  });

  it("keeps individual analysis on the root", () => {
    const data = createEmptyCineNodeData();
    const next = applyCineAnalysisToData(data, analyzeCineScript("Lara mira la mesa."));
    expect(next.productionMode).not.toBe("series");
    expect(next.scenes.length).toBeGreaterThan(0);
    expect(next.chapters).toBeUndefined();
  });
});
