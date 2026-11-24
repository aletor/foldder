import { describe, expect, it } from "vitest";

import { defaultDataForCanvasDropNode } from "@/lib/canvas-connect-end-drop";
import { buildCineMediaListOutput } from "./cine-engine";
import {
  canRevertCineSeries,
  chooseCineSeriesProduction,
  commitCineIndividualProduction,
  commitCineSeriesProduction,
  convertCineIndividualToSeries,
  renameActiveCineChapter,
  renameCineSeries,
  revertCineSeriesToIndividual,
  selectCineChapter,
} from "./cine-series-setup";
import { createEmptyCineNodeData, normalizeCineData, type CineNodeData } from "./cine-types";
import type { MediaListOutput } from "./media-list-output";
import { touchStudioNodeData } from "./studio-node/foldder-studio-touched";

function withoutGeneratedAt(list: MediaListOutput) {
  const { generatedAt: _generatedAt, ...metadata } = list.metadata;
  return { ...list, metadata };
}

function production(): CineNodeData {
  return normalizeCineData({
    ...createEmptyCineNodeData(),
    label: "Cine",
    manualScript: "Lara mira la mesa.",
    status: "frames_ready",
    characters: [
      {
        id: "lara",
        name: "Lara",
        role: "protagonist",
        description: "Protagonista",
        visualPrompt: "Lara en plastilina",
        lockedTraits: ["bufanda roja"],
        generatedImageAssetId: "asset://lara",
        generatedImageS3Key: "knowledge-files/lara.png",
      },
    ],
    backgrounds: [
      {
        id: "kitchen",
        name: "Cocina",
        description: "Cocina de la casa",
        visualPrompt: "Cocina",
        generatedImageAssetId: "asset://kitchen",
        generatedImageS3Key: "knowledge-files/kitchen.png",
      },
    ],
    continuity: {
      useCharacterSheetForFrames: true,
      useLocationSheetForFrames: true,
      characterSheet: {
        id: "sheet_cast",
        cineNodeId: "cine_1",
        characterIds: ["lara"],
        assetId: "asset://cast-sheet",
        assetS3Key: "knowledge-files/cast-sheet.png",
        status: "ready",
        layout: "single",
        prompt: "Hoja de Lara",
      },
    },
    scenes: [
      {
        id: "shot_1",
        order: 1,
        title: "Mesa",
        sourceText: "Lara mira la mesa.",
        visualSummary: "Lara en la cocina",
        characters: ["lara"],
        backgroundId: "kitchen",
        shot: { shotType: "medium", durationSeconds: 6 },
        framesMode: "single",
        frames: {
          single: {
            id: "frame_1",
            role: "single",
            prompt: "Lara mira la mesa",
            imageAssetId: "asset://frame-1",
            imageS3Key: "knowledge-files/frame-1.png",
            status: "approved",
          },
        },
        video: { status: "generated", videoAssetId: "asset://video-1", videoS3Key: "knowledge-files/video-1.mp4" },
        approvals: { planning: "approved", frames: "approved", video: "approved" },
        status: "ready",
      },
    ],
  });
}

describe("cine series setup", () => {
  it("asks for a choice only on a newly dropped node", () => {
    const dropped = defaultDataForCanvasDropNode("cine");
    expect(dropped.productionChoice).toBe("pending");
    const opened = normalizeCineData(dropped);
    expect(opened.productionChoice).toBe("pending");
    expect(opened.productionMode).toBe("single");
    expect(opened.universe).toBeUndefined();
    expect(opened.chapters).toBeUndefined();

    const legacy = normalizeCineData({ label: "Cine", manualScript: "Un plano.", scenes: [] });
    expect(legacy.productionChoice).toBeUndefined();
    expect(legacy.productionMode).toBe("single");
    expect(createEmptyCineNodeData().productionChoice).toBeUndefined();
  });

  it("commits an individual or an empty series and keeps that choice after reload", () => {
    const pending = normalizeCineData(defaultDataForCanvasDropNode("cine"));
    const individual = normalizeCineData(commitCineIndividualProduction(pending));
    expect(individual.productionChoice).toBeUndefined();
    expect(individual.productionMode).toBe("single");
    expect(individual.universe).toBeUndefined();

    const series = normalizeCineData(chooseCineSeriesProduction(pending));
    expect(series.productionMode).toBe("series");
    expect(series.productionChoice).toBeUndefined();
    expect(series.seriesTitle).toBe("Serie");
    expect(series.chapters).toEqual([]);
    expect(series.universe?.characters).toEqual([]);
    expect(series.universe?.locations).toEqual([]);

    const reloaded = normalizeCineData(JSON.parse(JSON.stringify(series)));
    expect(reloaded.productionChoice).toBeUndefined();
    expect(reloaded.productionMode).toBe("series");
    expect(reloaded.chapters).toEqual([]);
    expect(reloaded.seriesTitle).toBe("Serie");
  });

  it("clears the pending choice when the studio merges the patch over the previous node data", () => {
    const pending = {
      ...normalizeCineData(defaultDataForCanvasDropNode("cine")),
      productionChoice: "pending" as const,
    };
    const individualPatch = commitCineIndividualProduction(pending);
    const individualMerged = normalizeCineData(touchStudioNodeData(pending as Record<string, unknown>, individualPatch as Record<string, unknown>));
    expect(individualMerged.productionChoice).toBeUndefined();
    expect(individualMerged.productionMode).toBe("single");

    const seriesPatch = chooseCineSeriesProduction(pending);
    const seriesMerged = normalizeCineData(touchStudioNodeData(pending as Record<string, unknown>, seriesPatch as Record<string, unknown>));
    expect(seriesMerged.productionChoice).toBeUndefined();
    expect(seriesMerged.productionMode).toBe("series");
    expect(seriesMerged.chapters).toEqual([]);
  });

  it("converts an individual production once, keeps every reference, and leaves media_list intact", () => {
    const before = production();
    const beforeList = buildCineMediaListOutput(before, "cine_1");
    const converted = convertCineIndividualToSeries(before, { chapterId: "chapter_1" });

    expect(converted.scenes).toBe(before.scenes);
    expect(converted.characters).toBe(before.characters);
    expect(converted.backgrounds).toBe(before.backgrounds);
    expect(converted.continuity).toBe(before.continuity);
    expect(converted.productionMode).toBe("series");
    expect(converted.activeChapterId).toBe("chapter_1");
    expect(converted.chapters).toHaveLength(1);
    expect(converted.chapters?.[0]?.script.text).toBe("Lara mira la mesa.");
    expect(converted.chapters?.[0]?.scenes[0]?.characters).toEqual(["lara"]);
    expect(converted.chapters?.[0]?.scenes[0]?.backgroundId).toBe("kitchen");
    expect(converted.chapters?.[0]?.scenes[0]?.frames.single?.imageAssetId).toBe("asset://frame-1");
    expect(converted.chapters?.[0]?.scenes[0]?.frames.single?.imageS3Key).toBe("knowledge-files/frame-1.png");
    expect(converted.chapters?.[0]?.scenes[0]?.video?.videoAssetId).toBe("asset://video-1");
    expect(converted.chapters?.[0]?.scenes[0]?.video?.videoS3Key).toBe("knowledge-files/video-1.mp4");
    expect(converted.chapters?.[0]?.scenes[0]?.approvals).toEqual({ planning: "approved", frames: "approved", video: "approved" });
    expect(converted.chapters?.[0]?.scenes[0]?.shot.durationSeconds).toBe(6);
    expect(converted.universe?.characters[0]?.generatedImageAssetId).toBe("asset://lara");
    expect(converted.universe?.characters[0]?.generatedImageS3Key).toBe("knowledge-files/lara.png");
    expect(converted.universe?.locations[0]?.generatedImageAssetId).toBe("asset://kitchen");
    expect(converted.universe?.continuity?.characterSheet?.assetId).toBe("asset://cast-sheet");
    expect(converted.universe?.continuity?.characterSheet?.assetS3Key).toBe("knowledge-files/cast-sheet.png");
    expect(withoutGeneratedAt(buildCineMediaListOutput(converted, "cine_1"))).toEqual(withoutGeneratedAt(beforeList));

    expect(convertCineIndividualToSeries(converted, { chapterId: "chapter_other" })).toBe(converted);

    const reloaded = normalizeCineData(JSON.parse(JSON.stringify(converted)));
    expect(reloaded.chapters).toHaveLength(1);
    expect(reloaded.chapters?.[0]?.id).toBe("chapter_1");
    expect(reloaded.universe?.characters).toHaveLength(1);
    expect(reloaded.universe?.locations).toHaveLength(1);
    expect(reloaded.chapters?.[0]?.scenes[0]?.frames.single?.imageAssetId).toBe("asset://frame-1");
    expect(reloaded.characters[0]?.generatedImageAssetId).toBe("asset://lara");
    expect(withoutGeneratedAt(buildCineMediaListOutput(reloaded, "cine_1"))).toEqual(withoutGeneratedAt(beforeList));
  });

  it("leaves an individual unchanged when the conversion is not confirmed", () => {
    const before = production();
    const list = buildCineMediaListOutput(before, "cine_1");
    expect(canRevertCineSeries(before)).toBe(false);
    expect(revertCineSeriesToIndividual(before)).toBe(before);
    expect(withoutGeneratedAt(buildCineMediaListOutput(before, "cine_1"))).toEqual(withoutGeneratedAt(list));
  });

  it("reverts a series that only holds the copied chapter and refuses a second chapter", () => {
    const before = production();
    const converted = normalizeCineData(convertCineIndividualToSeries(before, { chapterId: "chapter_1" }));
    expect(canRevertCineSeries(converted)).toBe(true);
    const reverted = revertCineSeriesToIndividual(converted);
    expect(reverted.productionMode).toBe("single");
    expect(reverted.universe).toBeUndefined();
    expect(reverted.chapters).toBeUndefined();
    expect(reverted.seriesTitle).toBeUndefined();
    expect(reverted.scenes).toEqual(converted.scenes);
    expect(reverted.characters).toEqual(converted.characters);
    expect(withoutGeneratedAt(buildCineMediaListOutput(reverted, "cine_1"))).toEqual(
      withoutGeneratedAt(buildCineMediaListOutput(converted, "cine_1")),
    );

    const second = {
      ...converted,
      chapters: [
        ...(converted.chapters ?? []),
        { ...(converted.chapters?.[0] as NonNullable<typeof converted.chapters>[number]), id: "chapter_2", order: 2, title: "Capítulo 2" },
      ],
    };
    expect(canRevertCineSeries(second)).toBe(false);
    expect(revertCineSeriesToIndividual(second)).toBe(second);
  });

  it("renames the series and the active chapter without duplicating them", () => {
    const converted = convertCineIndividualToSeries(production(), { chapterId: "chapter_1" });
    const renamed = renameCineSeries(converted, "Plastilina");
    expect(renamed.seriesTitle).toBe("Plastilina");
    expect(renamed.chapters).toHaveLength(1);
    expect(renameCineSeries(renamed, "Plastilina")).toBe(renamed);

    const chapter = renameActiveCineChapter(renamed, "chapter_1", "A mesa");
    expect(chapter.chapters?.[0]?.title).toBe("A mesa");
    expect(chapter.chapters).toHaveLength(1);
    const selected = selectCineChapter(chapter, "chapter_1");
    expect(selected).toBe(chapter);

    const saved = normalizeCineData(chapter);
    const reloaded = normalizeCineData(JSON.parse(JSON.stringify(saved)));
    expect(reloaded.seriesTitle).toBe("Plastilina");
    expect(reloaded.chapters?.[0]?.title).toBe("A mesa");
    expect(reloaded.chapters).toHaveLength(1);
  });

  it("turns a pending node that already has material into one chapter", () => {
    const pending = { ...production(), productionChoice: "pending" as const };
    const chosen = chooseCineSeriesProduction(pending, { chapterId: "chapter_1" });
    expect(chosen.productionChoice).toBeUndefined();
    expect(chosen.chapters).toHaveLength(1);
    expect(commitCineSeriesProduction(chosen)).toBe(chosen);
  });
});
