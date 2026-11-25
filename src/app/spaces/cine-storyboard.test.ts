import { describe, expect, it } from "vitest";
import { deliverOriginFrame } from "./cine-chapters";
import { createLibraryEntity, importLibraryImages, updateLibraryEntity } from "./cine-library";
import { chooseCineSeriesProduction } from "./cine-series-setup";
import { createCineChapter } from "./cine-chapters";
import { createEmptyCineNodeData, normalizeCineData, type CineNodeData, type CineScene, type CineShot } from "./cine-types";
import { applyStoryboardDirection, planChapterStoryboard, proposeFrameSlots, shotReadyForVideo, storyboardDecisions, storyboardExportShots, storyboardJobs } from "./cine-storyboard";
import { storyboardPdfBytes, storyboardZipBytes } from "./cine-storyboard-export";
import { CINE_CAMERA_MOVEMENT_LABELS, CINE_SHOT_LABELS } from "./cine-types";

const VOICES = [
  "Hoxe incorpórase un compañeiro novo á oficina…",
  "…e xa ten a cabeza chea de dúbidas.",
  "Son Lara. Tranquilo: no noso traballo, atender ben tamén é atender en galego.",
  "Establéceno a Constitución, o Estatuto de autonomía, a Carta europea das linguas, a Lei de normalización lingüística, a Lei de administración local e as ordenanzas.",
  "Para as dúbidas ao escribir, hai fontes fiables: o dicionario da RAG, a Xunta e as universidades.",
  "Que non o atopas? Pregunta ao servizo de normalización lingüística do teu concello ou da Deputación.",
  "E nesta serie ensinámosche as ferramentas, unha a unha.",
  "Porque un bo servizo tamén fala galego. O galego, a miña lingua. Tamén a do meu servizo.",
];

const SHOTS: Array<{ seconds: number; shot: CineShot["shotType"]; camera?: CineShot["cameraMovementType"]; zone: string; action: string; post: string; people: string[] }> = [
  { seconds: 6, shot: "medium", zone: "Puesto de Lara", people: ["lara"], post: "Cortinilla de la serie. Rótulo con el nombre de Lara.", action: "Lara, sentada, revisa algo en la tableta. Levanta la vista hacia la izquierda, fuera de cuadro, sonríe y después mira a cámara." },
  { seconds: 6, shot: "wide", zone: "Puesto de Brais", people: ["brais"], post: "", action: "Brais asoma detrás de una pila alta de carpetas. Sobre su cabeza aparecen, uno tras otro, tres interrogantes de plastilina." },
  { seconds: 6, shot: "medium", zone: "Puesto de Brais", people: ["lara", "brais"], post: "", action: "Lara llega con su taza y apoya la otra mano en la mesa de Brais. Lara gira la cabeza hacia cámara. Los interrogantes siguen flotando sobre Brais." },
  { seconds: 12, shot: "wide", camera: "pan", zone: "Pantalla de pared", people: ["lara", "brais"], post: "Las seis normas, una debajo de otra, en la pantalla.", action: "Lara y Brais, de pie, mirando la pantalla. La cámara se desplaza hasta dejar la pantalla en el centro. Van apareciendo las seis normas. Con cada una, uno de sus interrogantes se desvanece." },
  { seconds: 10, shot: "over_shoulder", camera: "push_in", zone: "Puesto de Lara", people: ["lara", "brais"], post: "Nombres en texto, sin logotipos.", action: "De vuelta en el puesto de Lara. Lara gira la tableta hacia Brais. Acercamiento muy lento." },
  { seconds: 8, shot: "medium", zone: "Puesto de Lara", people: ["lara", "brais"], post: "Rótulo: O teu SNL.", action: "A Brais le aparece un último interrogante. Lara señala el teléfono; el interrogante se desinfla y desaparece." },
  { seconds: 5, shot: "closeup", zone: "Puesto de Brais", people: ["brais"], post: "Palabra clave: Herramientas.", action: "Brais, ya sin interrogantes, sonríe aliviado y levanta el pulgar." },
  { seconds: 7, shot: "medium", zone: "Ventanal", people: ["lara"], post: "Lema final en pantalla y logotipo de la Deputación.", action: "Lara, de pie junto al ventanal, con luz cálida. Se gira hacia cámara y sonríe." },
];

function scene(index: number): CineScene {
  const shot = SHOTS[index]!;
  return {
    id: `shot_${index + 1}`,
    order: index + 1,
    title: `Plano ${index + 1}`,
    sourceText: shot.action,
    visualSummary: shot.action,
    voiceOver: VOICES[index],
    durationSeconds: shot.seconds,
    characters: shot.people,
    backgroundId: "office",
    shot: { shotType: shot.shot, cameraMovementType: shot.camera, action: shot.action, durationSeconds: shot.seconds },
    framesMode: "single",
    frames: {},
    document: { locationZone: shot.zone, postNotes: shot.post, framing: shot.shot },
    status: "draft",
  };
}

function braisChapter(): CineNodeData {
  let data = chooseCineSeriesProduction(createEmptyCineNodeData());
  data = createCineChapter(data, "Primeiro día de Brais", "chapter_1");
  for (const [id, name] of [["lara", "Lara"], ["brais", "Brais"], ["xose", "Xosé"]] as const) {
    data = createLibraryEntity(data, "character", name, id).data;
    data = importLibraryImages(data, "character", id, [{ assetId: `asset://${id}` }]);
  }
  data = updateLibraryEntity(data, "character", "lara", {
    wardrobe: "Blazer verde salvia",
    references: [
      { id: "lara_master", assetId: "asset://lara", role: "master" },
      { id: "lara_face", assetId: "asset://lara-face", role: "extra", classification: "rostro" },
      { id: "lara_body", assetId: "asset://lara-body", role: "extra", classification: "cuerpo entero" },
    ],
    versions: [{ id: "ver_lara", assetId: "asset://lara", source: "import", createdAt: "2026-11-25T00:00:00.000Z" }],
  });
  data = updateLibraryEntity(data, "character", "brais", {
    references: [
      { id: "brais_master", assetId: "asset://brais", role: "master" },
      { id: "brais_face", assetId: "asset://brais-face", role: "extra", classification: "rostro" },
      { id: "brais_body", assetId: "asset://brais-body", role: "extra", classification: "cuerpo entero" },
    ],
  });
  data = createLibraryEntity(data, "location", "Oficina", "office").data;
  data = importLibraryImages(data, "location", "office", [{ assetId: "asset://office" }]);
  data = updateLibraryEntity(data, "location", "office", { zones: [{ id: "desk_lara", name: "Puesto de Lara" }, { id: "desk_brais", name: "Puesto de Brais" }, { id: "screen", name: "Pantalla de pared" }, { id: "window", name: "Ventanal" }] });
  for (const [id, name] of [["cup", "Taza"], ["tablet", "Tableta"], ["marks", "Interrogantes"], ["phone", "Teléfono"]] as const) {
    data = createLibraryEntity(data, "prop", name, id).data;
    data = importLibraryImages(data, "prop", id, [{ assetId: `asset://${id}` }]);
  }
  data = {
    ...data,
    activeChapterId: "chapter_1",
    chapters: data.chapters?.map((chapter) => chapter.id === "chapter_1" ? { ...chapter, scenes: SHOTS.map((_, index) => scene(index)) } : chapter),
  };
  return data;
}

describe("storyboard direction for Primeiro día de Brais", () => {
  it("keeps the eight original shots, the Galician lines and the question-mark contradiction", () => {
    const source = braisChapter();
    const directed = normalizeCineData(applyStoryboardDirection(source, "chapter_1"));
    const shots = directed.chapters?.[0]?.scenes ?? [];
    expect(shots).toHaveLength(8);
    expect(shots.map((item) => item.durationSeconds)).toEqual([6, 6, 6, 12, 10, 8, 5, 7]);
    expect(shots.map((item) => item.voiceOver)).toEqual(VOICES);
    expect(shots.map((item) => item.shot.action)).toEqual(SHOTS.map((item) => item.action));
    expect(shots.some((item) => item.characters.includes("xose"))).toBe(false);
    expect(directed.universe?.characters.map((item) => item.name).sort()).toEqual(["Brais", "Lara", "Xosé"]);
    expect(directed.chapters).toHaveLength(1);
    const fourth = shots[3]!;
    expect(fourth.continuity?.doubts?.some((doubt) => doubt.includes("3") && doubt.includes("6"))).toBe(true);
    expect(fourth.continuity?.doubts?.some((doubt) => doubt.includes("taza"))).toBe(true);
    expect(fourth.document?.postNotes).toContain("seis normas");
    expect(fourth.shot.action).not.toContain("logotipo");
    expect(fourth.frames.controls).toHaveLength(1);
    expect(shots[1]?.referencePlan?.find((pick) => pick.entityId === "brais")?.assetId).toBe("asset://brais-body");
    expect(shots[6]?.referencePlan?.find((pick) => pick.entityId === "brais")?.assetId).toBe("asset://brais-face");
    expect(shots[0]?.referencePlan?.some((pick) => pick.entityId === "xose")).toBe(false);
    expect(shots[2]?.continuity?.link).toBe("direct");
    expect(shots[7]?.continuity?.link).toBe("new_action");
    expect(shots[0]?.pinnedReferences?.some((pin) => pin.entityId === "lara" && pin.versionId === "ver_lara")).toBe(true);
  });

  it("does not duplicate Lara when a second chapter reuses an approved frame", () => {
    let data = applyStoryboardDirection(braisChapter(), "chapter_1");
    data = createCineChapter(data, "Segundo capítulo", "chapter_2");
    data = {
      ...data,
      universe: {
        ...data.universe!,
        reusableReferences: [{ id: "saved_window", assetId: "asset://saved-window", role: "saved_frame", origin: { chapterId: "chapter_1", locationId: "office", characterIds: ["lara"] } }],
      },
      chapters: data.chapters?.map((chapter) => chapter.id === "chapter_2" ? {
        ...chapter,
        scenes: [{ ...scene(7), id: "shot_window", order: 1, characters: ["lara"] }],
      } : chapter),
    };
    const directed = applyStoryboardDirection(data, "chapter_2");
    const shot = directed.chapters?.find((chapter) => chapter.id === "chapter_2")?.scenes[0];
    expect(shot?.characters).toEqual(["lara"]);
    expect(shot?.referencePlan?.find((pick) => pick.required && pick.entityId === "lara")?.assetId).not.toBe("asset://saved-window");
    expect(shot?.referencePlan?.some((pick) => pick.entityKind === "reusable" && pick.reason.includes("No sustituye"))).toBe(true);
    expect(directed.universe?.characters.filter((item) => item.name === "Lara")).toHaveLength(1);
  });

  it("proposes one frame when the shot does not change", () => {
    const quiet: CineScene = { ...scene(0), shot: { shotType: "medium", action: "Lara sentada habla.", durationSeconds: 6 }, sourceText: "Lara sentada habla.", visualSummary: "Lara sentada habla.", durationSeconds: 6 };
    expect(proposeFrameSlots(quiet).map((slot) => slot.role)).toEqual(["single"]);
  });

  it("skips approved frames and marks only the direct continuation as outdated", () => {
    const directed = applyStoryboardDirection(braisChapter(), "chapter_1");
    const chapter = directed.chapters![0]!;
    const withImage = {
      ...directed,
      chapters: [{
        ...chapter,
        scenes: chapter.scenes.map((item) => item.order === 3 ? {
          ...item,
          frames: { ...item.frames, start: { ...item.frames.start!, imageAssetId: "asset://start", status: "generated" as const } },
        } : item),
      }],
    };
    const jobs = storyboardJobs(withImage.chapters[0]!.scenes, { kind: "shot", sceneId: "shot_3" });
    expect(jobs.map((job) => job.role)).toEqual(["start", "end"]);
    const approved = {
      ...withImage,
      chapters: [{
        ...withImage.chapters[0]!,
        scenes: withImage.chapters[0]!.scenes.map((item) => item.id === "shot_3" ? {
          ...item,
          frames: { ...item.frames, start: { ...item.frames.start!, status: "approved" as const } },
        } : item),
      }],
    };
    expect(storyboardJobs(approved.chapters![0]!.scenes, { kind: "shot", sceneId: "shot_3" }).map((job) => job.role)).toEqual(["end"]);
    const delivered = deliverOriginFrame(withImage, { chapterId: "chapter_1", sceneId: "shot_3", role: "start", assetId: "asset://new-start", mode: "generate", baselineKnown: true, baselineAssetId: "asset://start" });
    const scenes = delivered.chapters![0]!.scenes;
    expect(scenes[2]?.frames.start?.imageAssetId).toBe("asset://new-start");
    expect(scenes[3]?.frames.start?.outdated).toBe(true);
    expect(scenes[3]?.frames.start?.imageAssetId).toBeUndefined();
    expect(scenes[4]?.frames.start?.outdated).toBeUndefined();
    expect(scenes[2]?.voiceOver).toBe(VOICES[2]);
  });

  it("stores a correction of an approved frame as a version", () => {
    const directed = applyStoryboardDirection(braisChapter(), "chapter_1");
    const chapter = directed.chapters![0]!;
    const approved = {
      ...directed,
      chapters: [{
        ...chapter,
        scenes: chapter.scenes.map((item) => item.id === "shot_1" ? {
          ...item,
          frames: { ...item.frames, start: { ...item.frames.start!, imageAssetId: "asset://approved", approvedImageAssetId: "asset://approved", status: "approved" as const } },
        } : item),
      }],
    };
    const corrected = deliverOriginFrame(approved, { chapterId: "chapter_1", sceneId: "shot_1", role: "start", assetId: "asset://correction", mode: "edit", prompt: "Mantén el rostro de Lara." });
    const frame = corrected.chapters![0]!.scenes[0]?.frames.start;
    expect(frame?.approvedImageAssetId).toBe("asset://approved");
    expect(frame?.status).toBe("approved");
    expect(frame?.versions?.some((version) => version.assetId === "asset://correction")).toBe(true);
    expect(shotReadyForVideo({ ...corrected.chapters![0]!.scenes[0]!, frames: { ...corrected.chapters![0]!.scenes[0]!.frames, end: { ...corrected.chapters![0]!.scenes[0]!.frames.end!, status: "draft" } } })).toBe(false);
  });

  it("exports the chapter without calling a paid api", async () => {
    const directed = applyStoryboardDirection(braisChapter(), "chapter_1");
    const shots = storyboardExportShots(directed.chapters![0]!.scenes, { framing: CINE_SHOT_LABELS, camera: CINE_CAMERA_MOVEMENT_LABELS });
    expect(shots).toHaveLength(8);
    expect(shots[0]?.timecode).toBe("00:00:00");
    expect(shots.reduce((sum, shot) => sum + shot.duration, 0)).toBe(60);
    expect(shots[2]?.voiceOver).toContain("atender en galego");
    expect(shots[7]?.postNotes).toContain("logotipo");
    const bytes = storyboardPdfBytes(shots, "compact");
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe("%PDF");
    const zip = await storyboardZipBytes(shots, []);
    expect(zip.byteLength).toBeGreaterThan(32);
    const plan = planChapterStoryboard(directed, directed.chapters![0]!.scenes);
    expect(plan.frameCount).toBe(17);
  });

  it("prepares an already imported chapter and keeps a manual choice", () => {
    let data = braisChapter();
    data = updateLibraryEntity(data, "character", "brais", { wardrobe: "Camisa mostaza. Acreditación: Brais, técnico." });
    data = createLibraryEntity(data, "location", "Interior 7", "facade").data;
    data = updateLibraryEntity(data, "location", "facade", { type: "exterior", description: "Fachada del edificio" });
    const chapter = data.chapters![0]!;
    data = {
      ...data,
      chapters: [{
        ...chapter,
        scenes: chapter.scenes.map((scene, index) => {
          if (index === 0) {
            return { ...scene, characters: ["lara", "xose"], backgroundId: "facade", frames: { single: { id: "bad", role: "single" as const, prompt: "", status: "generated" as const, imageAssetId: "https://cdn.example/realistic.jpg" } } };
          }
          if (index === 1) {
            return { ...scene, characters: ["lara", "brais"], backgroundId: "facade", document: { ...scene.document, framing: "Plano entero desde la posición de Lara, como si miráramos con ella." } };
          }
          if (index === 7) {
            return { ...scene, backgroundId: "office", document: { ...scene.document, placeLocked: true } };
          }
          return { ...scene, backgroundId: undefined };
        }),
      }],
    };
    const directed = applyStoryboardDirection(data, "chapter_1");
    const shots = directed.chapters![0]!.scenes;
    expect(shots.map((scene) => scene.durationSeconds)).toEqual([6, 6, 6, 12, 10, 8, 5, 7]);
    expect(shots[0]?.characters).toEqual(["lara"]);
    expect(shots[1]?.characters).toEqual(["brais"]);
    expect(shots[2]?.characters.sort()).toEqual(["brais", "lara"]);
    expect(shots.every((scene) => !scene.characters.includes("xose"))).toBe(true);
    expect(shots.every((scene) => scene.backgroundId !== "facade")).toBe(true);
    expect(shots[7]?.backgroundId).toBe("office");
    expect(shots[7]?.document?.placeLocked).toBe(true);
    expect(shots[1]?.referencePlan?.some((pick) => String(pick.assetId).includes("realistic"))).toBe(false);
    expect(shots[0]?.frames.single?.imageAssetId).toBe("https://cdn.example/realistic.jpg");
    const prompt = shots[1]?.frames.single?.prompt || shots[1]?.frames.start?.prompt || "";
    expect(prompt).not.toMatch(/Acreditación|Naturalistic realistic/);
    expect(prompt).toContain("Camisa mostaza");
    const open = {
      ...directed,
      chapters: [{
        ...directed.chapters![0]!,
        scenes: shots.map((scene) => ({ ...scene, backgroundId: undefined, document: { ...scene.document, placeLocked: undefined } })),
      }],
    };
    expect(storyboardDecisions(open, open.chapters![0]!.scenes).find((item) => item.id === "place")?.sceneIds).toHaveLength(8);
  });
});
