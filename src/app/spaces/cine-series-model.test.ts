import { describe, expect, it } from "vitest";

import { buildCineMediaListOutput } from "./cine-engine";
import {
  createEmptyCineNodeData,
  normalizeCineData,
  readActiveCineChapter,
  readCineProductionMode,
} from "./cine-types";

const LEGACY_NODE = {
  label: "Cine",
  manualScript: "Sara baja la escalera.",
  mode: "short_film",
  status: "frames_ready",
  visualDirection: {
    mode: "short_film",
    aspectRatio: "16:9",
    realismLevel: "realistic",
    visualStyle: "naturalistic_realistic",
    colorGrading: "film_emulation_kodak_fuji",
    lightingStyle: "normal",
  },
  characters: [
    {
      id: "sara",
      name: "Sara",
      role: "protagonist",
      description: "Protagonista",
      visualPrompt: "Sara, abrigo azul",
      lockedTraits: ["abrigo azul"],
      generatedImageAssetId: "asset://sara",
      generatedImageS3Key: "knowledge-files/sara.png",
    },
  ],
  backgrounds: [
    {
      id: "stairs",
      name: "Escalera",
      description: "Escalera de madera",
      visualPrompt: "escalera antigua",
      approvedImageAssetId: "asset://stairs",
    },
  ],
  scenes: [
    {
      id: "scene_1",
      order: 1,
      title: "Bajada",
      sourceText: "Sara baja la escalera.",
      visualSummary: "Sara baja.",
      durationSeconds: 10,
      characters: ["sara"],
      backgroundId: "stairs",
      shot: { shotType: "medium", durationSeconds: 10 },
      framesMode: "single",
      frames: {
        single: {
          id: "frame_1",
          role: "single",
          prompt: "Sara baja",
          imageAssetId: "asset://frame",
          imageS3Key: "knowledge-files/frame.png",
          status: "generated",
        },
      },
      video: {
        sceneId: "scene_1",
        mode: "image_to_video",
        status: "generated",
        durationSeconds: 10,
        aspectRatio: "16:9",
        prompt: "baja",
        characters: ["sara"],
        referenceAssetIds: [],
        generatedVideoAssetId: "asset://video",
        videoS3Key: "knowledge-files/video.mp4",
      },
      status: "ready_for_video",
    },
  ],
};

describe("Cine series model — fase 1", () => {
  it("abre un proyecto antiguo como producción individual, sin universo ni capítulos", () => {
    const data = normalizeCineData(LEGACY_NODE);

    expect(readCineProductionMode(data)).toBe("single");
    expect(readActiveCineChapter(data)).toBeNull();
    expect(data.universe).toBeUndefined();
    expect(data.chapters).toBeUndefined();
    expect(data.characters[0]?.generatedImageAssetId).toBe("asset://sara");
    expect(data.characters[0]?.generatedImageS3Key).toBe("knowledge-files/sara.png");
    expect(data.characters[0]?.versions).toBeUndefined();
    expect(data.backgrounds[0]?.approvedImageAssetId).toBe("asset://stairs");
    expect(data.scenes[0]?.frames.single?.imageAssetId).toBe("asset://frame");
    expect(data.scenes[0]?.video?.generatedVideoAssetId).toBe("asset://video");
    expect(data.scenes[0]?.durationSeconds).toBe(10);
  });

  it("no cambia la media_list de un nodo individual, aunque haya capítulos guardados al lado", () => {
    const legacy = normalizeCineData(LEGACY_NODE);
    const withStoredChapter = normalizeCineData({
      ...LEGACY_NODE,
      productionMode: "single",
      chapters: [
        {
          id: "chapter_2",
          order: 2,
          title: "Capítulo que no debe salir",
          script: { text: "Otro guion", sourceKind: "text", scriptMode: "literary" },
          status: "frames_ready",
          scenes: [
            {
              id: "hidden_scene",
              order: 1,
              title: "Oculta",
              sourceText: "No sale",
              visualSummary: "No sale",
              characters: [],
              shot: { shotType: "wide", durationSeconds: 4 },
              framesMode: "single",
              frames: {
                single: { id: "hidden_frame", role: "single", prompt: "oculta", imageAssetId: "asset://hidden", status: "generated" },
              },
              status: "frame_generated",
            },
          ],
        },
      ],
    });

    const legacyList = buildCineMediaListOutput(legacy, "cine_1");
    const mixedList = buildCineMediaListOutput(withStoredChapter, "cine_1");

    expect(legacyList.items.map((item) => item.assetId)).toEqual(mixedList.items.map((item) => item.assetId));
    expect(mixedList.items.some((item) => item.assetId === "asset://hidden")).toBe(false);
    expect(mixedList.items.some((item) => item.assetId === "asset://video")).toBe(true);
    expect(legacyList.status).toBe(mixedList.status);
  });

  it("conserva universo, versiones, continuidad y el capítulo al normalizar dos veces", () => {
    const raw = {
      productionMode: "series",
      activeChapterId: "chapter_1",
      selectedChapterIds: ["chapter_1"],
      manualScript: "",
      universe: {
        characters: [
          {
            id: "lara",
            name: "Lara",
            role: "protagonist",
            description: "Plastilina, bufanda roja",
            visualPrompt: "Lara en plastilina",
            lockedTraits: ["bufanda roja"],
            libraryStatus: "locked",
            isLocked: true,
            versions: [
              { id: "lara_v1", assetId: "asset://lara-1", source: "import", createdAt: "2026-01-01T00:00:00.000Z" },
              { id: "lara_v2", assetId: "asset://lara-2", source: "edit", createdAt: "2026-02-01T00:00:00.000Z" },
            ],
            references: [
              { id: "lara_ref", assetId: "asset://lara-2", role: "master", versionId: "lara_v2" },
            ],
          },
        ],
        locations: [
          { id: "kitchen", name: "Cociña", description: "Cociña de plastilina", visualPrompt: "cociña", libraryStatus: "approved" },
        ],
        props: [
          { id: "cup", name: "Taza", description: "Taza azul", visualPrompt: "taza azul", libraryStatus: "approved", isLocked: true },
        ],
        voices: [
          { id: "voice_lara", name: "Lara", characterId: "lara", language: "gl" },
        ],
        lookRefs: [
          { id: "look_clay", name: "Plastilina", kind: "style", libraryStatus: "approved" },
        ],
        reusableReferences: [
          { id: "saved_frame", assetId: "asset://saved", role: "saved_frame", origin: { chapterId: "chapter_1", sceneId: "shot_1", frameId: "frame_1" } },
        ],
        importProposals: [
          {
            id: "import_1",
            sourceName: "biblia.pdf",
            sourceKind: "pdf",
            status: "pending_review",
            items: [{ id: "item_brais", kind: "character", name: "Brais", accepted: null }],
          },
        ],
      },
      chapters: [
        {
          id: "chapter_1",
          order: 1,
          title: "Capítulo 1",
          script: { text: "Oito planos.", sourceName: "cap1.docx", sourceKind: "docx", scriptMode: "technical" },
          targetDurationSeconds: 60,
          status: "storyboard_ready",
          approvals: { planning: "approved", frames: "pending", video: "pending" },
          pinnedReferences: [{ entityId: "lara", entityKind: "character", versionId: "lara_v1" }],
          voiceTracks: [{ id: "vo_1", voiceId: "voice_lara", characterId: "lara", text: "Ola", language: "gl", sceneId: "shot_1", durationSeconds: 6 }],
          audioAssets: [{ id: "audio_1", assetId: "asset://vo", s3Key: "knowledge-files/vo.wav", durationSeconds: 6, characterId: "lara", voiceId: "voice_lara" }],
          postNotes: [{ id: "note_1", kind: "title", text: "Capítulo 1", sceneId: "shot_1" }],
          unresolvedMentions: [{ id: "mention_xose", kind: "character", name: "Xosé", sceneIds: ["shot_8"] }],
          scenes: [
            {
              id: "shot_1",
              order: 1,
              title: "Plano 1",
              sourceText: "Lara entra.",
              visualSummary: "Entrada",
              durationSeconds: 6,
              characters: ["lara"],
              backgroundId: "kitchen",
              propIds: ["cup"],
              voiceId: "voice_lara",
              shot: { shotType: "medium", durationSeconds: 6 },
              framesMode: "single",
              continuity: {
                start: { characterPlacements: [{ characterId: "lara", position: "porta", wardrobe: "bufanda roja", expression: "calma", gaze: "á cociña" }], actionState: "entra" },
                end: { characterPlacements: [{ characterId: "lara", position: "mesa", gaze: "á taza" }], propPlacements: [{ propId: "cup", position: "mesa", state: "quieta" }], lighting: "mañá", spatialOrientation: "de fronte" },
              },
              frames: {
                single: {
                  id: "frame_1",
                  role: "single",
                  prompt: "Lara entra",
                  imageAssetId: "asset://shot1",
                  status: "approved",
                  versions: [{ id: "frame_v1", assetId: "asset://shot1", source: "generate" }],
                },
              },
              video: {
                sceneId: "shot_1",
                mode: "image_to_video",
                status: "generated",
                durationSeconds: 6,
                generatedDurationSeconds: 8,
                aspectRatio: "16:9",
                prompt: "entra",
                characters: ["lara"],
                referenceAssetIds: [],
                versions: [{ id: "video_v1", assetId: "asset://clip", source: "generate", generatedDurationSeconds: 8 }],
              },
              videoSegments: [
                {
                  sceneId: "shot_1",
                  mode: "image_to_video",
                  status: "prepared",
                  durationSeconds: 6,
                  generatedDurationSeconds: 8,
                  aspectRatio: "16:9",
                  prompt: "tramo",
                  characters: ["lara"],
                  referenceAssetIds: [],
                },
              ],
              approvals: { frames: "approved" },
              status: "approved",
            },
          ],
        },
      ],
      batchQueue: {
        status: "paused",
        cursor: 1,
        targets: [{ id: "job_1", kind: "video", chapterId: "chapter_1", sceneId: "shot_1", approved: true }],
      },
      mediaListOutputConfig: { scope: "active_chapter", package: "full", includeAudio: true },
    };

    const once = normalizeCineData(raw);
    const twice = normalizeCineData(once);

    expect(twice).toEqual(once);
    expect(readCineProductionMode(once)).toBe("series");
    expect(readActiveCineChapter(once)?.id).toBe("chapter_1");
    expect(once.universe?.characters[0]?.versions?.map((version) => version.id)).toEqual(["lara_v1", "lara_v2"]);
    expect(once.universe?.characters[0]?.libraryStatus).toBe("locked");
    expect(once.universe?.reusableReferences[0]?.role).toBe("saved_frame");
    expect(once.universe?.reusableReferences[0]?.versionId).toBeUndefined();
    expect(once.universe?.importProposals?.[0]?.status).toBe("pending_review");
    expect(once.chapters?.[0]?.script.scriptMode).toBe("technical");
    expect(once.chapters?.[0]?.script.sourceKind).toBe("docx");
    expect(once.chapters?.[0]?.pinnedReferences[0]?.versionId).toBe("lara_v1");
    expect(once.chapters?.[0]?.audioAssets[0]?.durationSeconds).toBe(6);
    expect(once.chapters?.[0]?.voiceTracks[0]?.language).toBe("gl");
    expect(once.chapters?.[0]?.scenes[0]?.durationSeconds).toBe(6);
    expect(once.chapters?.[0]?.scenes[0]?.video?.generatedDurationSeconds).toBe(8);
    expect(once.chapters?.[0]?.scenes[0]?.video?.durationSeconds).toBe(6);
    expect(once.chapters?.[0]?.scenes[0]?.continuity?.end?.propPlacements?.[0]?.state).toBe("quieta");
    expect(once.chapters?.[0]?.approvals.planning).toBe("approved");
    expect(once.chapters?.[0]?.approvals.video).toBe("pending");
    expect(once.batchQueue?.status).toBe("paused");
    expect(once.mediaListOutputConfig?.scope).toBe("active_chapter");
    expect(once.mediaListOutputConfig?.includeAudio).toBe(true);

    const masterChanged = normalizeCineData({
      ...once,
      universe: {
        ...once.universe,
        characters: once.universe!.characters.map((character) =>
          character.id === "lara" ? { ...character, versions: character.versions?.slice(1) } : character,
        ),
        locations: once.universe!.locations,
        props: once.universe!.props,
        voices: once.universe!.voices,
        lookRefs: once.universe!.lookRefs,
        reusableReferences: once.universe!.reusableReferences,
      },
    });
    expect(masterChanged.chapters?.[0]?.pinnedReferences[0]?.versionId).toBe("lara_v1");
    expect(masterChanged.universe?.characters[0]?.versions?.map((version) => version.id)).toEqual(["lara_v2"]);
  });

  it("un nodo vacío nuevo sigue siendo producción individual", () => {
    const data = normalizeCineData(createEmptyCineNodeData());
    expect(readCineProductionMode(data)).toBe("single");
    expect(data.chapters).toBeUndefined();
    expect(buildCineMediaListOutput(data, "cine_new").status).toBe("empty");
    expect(buildCineMediaListOutput(data, "cine_new").items).toEqual([]);
  });
});
