import { describe, expect, it } from "vitest";

import { applyCineImageStudioResult, buildCineMediaListOutput } from "./cine-engine";
import {
  applyLibraryImageResult,
  approveLibraryEntity,
  classifyLibraryReference,
  createLibraryEntity,
  deleteLibraryEntity,
  importLibraryImages,
  libraryMaster,
  lockLibraryEntity,
  restoreLibraryVersion,
  saveFrameAsReusableReference,
  setLibraryMaster,
  updateLibraryEntity,
  updateUniverseVisualDirection,
} from "./cine-library";
import { chooseCineSeriesProduction, revertCineSeriesToIndividual } from "./cine-series-setup";
import {
  createEmptyCineNodeData,
  normalizeCineData,
  type CineImageStudioSession,
  type CineNodeData,
  type CineScene,
} from "./cine-types";

function series(): CineNodeData {
  return chooseCineSeriesProduction(createEmptyCineNodeData(), { chapterId: "chapter_1" });
}

function withCharacter(name: string, id: string) {
  return createLibraryEntity(series(), "character", name, id);
}

describe("cine library", () => {
  it("imports several images without turning complements into versions or calling a model", () => {
    const created = withCharacter("Lara", "lara");
    const imported = importLibraryImages(created.data, "character", "lara", [
      { assetId: "asset://lara-front", name: "lara-frente.png" },
      { assetId: "asset://lara-side", name: "lara-perfil.png" },
    ], "profile");
    const lara = imported.universe?.characters[0];
    expect(libraryMaster(lara).assetId).toBe("asset://lara-front");
    expect(lara?.approvedImageAssetId).toBeUndefined();
    expect(lara?.versions).toHaveLength(1);
    expect(lara?.versions?.[0]?.source).toBe("import");
    expect(lara?.references?.filter((reference) => reference.role === "extra")).toHaveLength(1);
    expect(lara?.references?.find((reference) => reference.role === "extra")?.classification).toBe("profile");
  });

  it("asks before replacing an approved master and refuses while locked", () => {
    let data = importLibraryImages(withCharacter("Brais", "brais").data, "character", "brais", [
      { assetId: "asset://brais-master" },
      { assetId: "asset://brais-back" },
    ]);
    data = approveLibraryEntity(data, "character", "brais");
    const blocked = setLibraryMaster(data, "character", "brais", { assetId: "asset://brais-back" }, false);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.reason).toBe("confirm-master");
    expect(libraryMaster(data.universe?.characters[0]).assetId).toBe("asset://brais-master");

    data = lockLibraryEntity(data, "character", "brais", true);
    const locked = setLibraryMaster(data, "character", "brais", { assetId: "asset://brais-back" }, true);
    expect(locked.ok).toBe(false);
    if (!locked.ok) expect(locked.reason).toBe("locked");
    expect(data.universe?.characters[0]?.approvedImageAssetId).toBe("asset://brais-master");
  });

  it("keeps the master when a complementary generation is stored", () => {
    const imported = importLibraryImages(withCharacter("Xosé", "xose").data, "character", "xose", [{ assetId: "asset://xose-master" }]);
    const approved = approveLibraryEntity(imported, "character", "xose");
    const next = applyLibraryImageResult(approved, { kind: "character", id: "xose", intent: "complement", classification: "back" }, {
      assetId: "asset://xose-back",
      mode: "edit",
    });
    const xose = next.universe?.characters[0];
    expect(xose?.approvedImageAssetId).toBe("asset://xose-master");
    expect(xose?.references?.some((reference) => reference.assetId === "asset://xose-back" && reference.role === "extra")).toBe(true);
    expect(xose?.versions?.some((version) => version.assetId === "asset://xose-back" && version.source === "edit")).toBe(true);
  });

  it("restores a previous version only after confirmation and keeps the former master", () => {
    let data = importLibraryImages(withCharacter("Lara", "lara").data, "character", "lara", [{ assetId: "asset://lara-v1" }]);
    data = applyLibraryImageResult(data, { kind: "character", id: "lara", intent: "version" }, { assetId: "asset://lara-v2", mode: "generate" });
    const promoted = setLibraryMaster(data, "character", "lara", { assetId: "asset://lara-v2" }, false);
    expect(promoted.ok).toBe(true);
    if (!promoted.ok) return;
    data = promoted.data;
    const versionId = data.universe?.characters[0]?.versions?.find((version) => version.assetId === "asset://lara-v1")?.id;
    expect(versionId).toBeTruthy();
    const pending = restoreLibraryVersion(data, "character", "lara", versionId!, false);
    expect(pending.ok).toBe(false);
    const restored = restoreLibraryVersion(data, "character", "lara", versionId!, true);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    const lara = restored.data.universe?.characters[0];
    expect(lara?.approvedImageAssetId).toBe("asset://lara-v1");
    expect(lara?.versions?.some((version) => version.assetId === "asset://lara-v2")).toBe(true);
    expect(lara?.id).toBe("lara");
  });

  it("refuses to delete an identity that a scene still uses", () => {
    const created = withCharacter("Lara", "lara");
    const data: CineNodeData = {
      ...created.data,
      scenes: [{ id: "scene_1", characters: ["lara"], title: "Oficina", order: 1 } as CineScene],
    };
    const result = deleteLibraryEntity(data, "character", "lara");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.dependents?.some((label) => label.includes("Oficina"))).toBe(true);
    expect(result.data.universe?.characters).toHaveLength(1);
  });

  it("does not rewrite chapter pins when the master changes", () => {
    let data = importLibraryImages(withCharacter("Lara", "lara").data, "character", "lara", [
      { assetId: "asset://lara-v1" },
      { assetId: "asset://lara-v2" },
    ]);
    data = {
      ...data,
      chapters: (data.chapters ?? []).map((chapter) => ({
        ...chapter,
        pinnedReferences: [{ entityId: "lara", entityKind: "character" as const, versionId: "version_pinned" }],
      })),
    };
    const pins = data.chapters?.[0]?.pinnedReferences;
    const changed = setLibraryMaster(data, "character", "lara", { assetId: "asset://lara-v2" }, true);
    expect(changed.ok).toBe(true);
    if (!changed.ok) return;
    expect(changed.data.chapters?.[0]?.pinnedReferences).toEqual(pins);
  });

  it("saves an approved frame as a reusable reference without touching masters", () => {
    const data = approveLibraryEntity(
      importLibraryImages(withCharacter("Lara", "lara").data, "character", "lara", [{ assetId: "asset://lara" }]),
      "character",
      "lara",
    );
    const saved = saveFrameAsReusableReference(data, {
      assetId: "asset://frame-office",
      chapterId: "chapter_1",
      sceneId: "scene_1",
      frameId: "frame_1",
      note: "Oficina",
    });
    expect(saved.universe?.reusableReferences[0]?.role).toBe("saved_frame");
    expect(saved.universe?.reusableReferences[0]?.origin?.frameId).toBe("frame_1");
    expect(saved.universe?.characters[0]?.approvedImageAssetId).toBe("asset://lara");
    expect(saveFrameAsReusableReference(saved, {
      assetId: "asset://frame-office",
      frameId: "frame_1",
    }).universe?.reusableReferences).toHaveLength(1);
  });

  it("copies universe characters and direction back when reverting to individual", () => {
    let data = updateUniverseVisualDirection(withCharacter("Lara", "lara").data, { globalStylePrompt: "Plastilina, luz de oficina" });
    data = updateLibraryEntity(data, "character", "lara", { name: "Lara Costa" });
    const individual = revertCineSeriesToIndividual(data);
    expect(individual.productionMode).toBe("single");
    expect(individual.universe).toBeUndefined();
    expect(individual.characters[0]?.name).toBe("Lara Costa");
    expect(individual.visualDirection.globalStylePrompt).toBe("Plastilina, luz de oficina");
  });

  it("keeps classification, props and look through normalize", () => {
    let data = createLibraryEntity(series(), "location", "Oficina", "office").data;
    data = importLibraryImages(data, "location", "office", [{ assetId: "asset://office" }, { assetId: "asset://office-plan" }]);
    const plan = data.universe?.locations[0]?.references?.find((reference) => reference.role === "extra");
    data = classifyLibraryReference(data, "location", "office", plan!.id, "plan");
    data = createLibraryEntity(data, "prop", "Tableta gris", "tablet").data;
    data = importLibraryImages(data, "prop", "tablet", [{ assetId: "asset://tablet" }]);
    data = updateLibraryEntity(data, "prop", "tablet", { material: "plastilina", color: "gris", relativeScale: "mano" });
    data = createLibraryEntity(data, "look", "Luz de ventana", "light").data;
    data = updateLibraryEntity(data, "look", "light", { kind: "lighting" });
    const once = normalizeCineData(data);
    const twice = normalizeCineData(once);
    expect(twice).toEqual(once);
    expect(twice.universe?.locations[0]?.references?.find((reference) => reference.role === "extra")?.classification).toBe("plan");
    expect(twice.universe?.props[0]?.material).toBe("plastilina");
    expect(twice.universe?.lookRefs[0]?.kind).toBe("lighting");
  });

  it("builds a claymation universe from imported images and leaves media_list on the root", () => {
    let data = series();
    const rootList = buildCineMediaListOutput(data, "cine_1");
    for (const [id, name, images] of [
      ["lara", "Lara", ["asset://lara-a", "asset://lara-b"]],
      ["brais", "Brais", ["asset://brais-a", "asset://brais-b"]],
      ["xose", "Xosé", ["asset://xose-a"]],
    ] as const) {
      data = createLibraryEntity(data, "character", name, id).data;
      data = importLibraryImages(data, "character", id, images.map((assetId) => ({ assetId })));
    }
    data = createLibraryEntity(data, "location", "Oficina compartida", "office").data;
    data = importLibraryImages(data, "location", "office", [
      { assetId: "asset://office-wide" },
      { assetId: "asset://office-window" },
    ]);
    data = createLibraryEntity(data, "prop", "Taza", "mug").data;
    data = importLibraryImages(data, "prop", "mug", [{ assetId: "asset://mug" }]);
    data = createLibraryEntity(data, "look", "Textura plastilina", "clay").data;
    data = updateLibraryEntity(data, "look", "clay", { kind: "texture" });
    data = importLibraryImages(data, "look", "clay", [{ assetId: "asset://clay" }]);
    const stored = normalizeCineData(normalizeCineData(data));
    expect(stored.universe?.characters.map((character) => character.name)).toEqual(["Lara", "Brais", "Xosé"]);
    expect(stored.universe?.characters.every((character) => libraryMaster(character).assetId)).toBe(true);
    expect(stored.universe?.locations[0]?.name).toBe("Oficina compartida");
    expect(stored.universe?.props[0]?.name).toBe("Taza");
    expect(stored.universe?.lookRefs[0]?.kind).toBe("texture");
    expect(buildCineMediaListOutput(stored, "cine_1").items).toEqual(rootList.items);
  });

  it("keeps an individual image result on the root when there is no library target", () => {
    const data = {
      ...createEmptyCineNodeData(),
      characters: [{ id: "lara", name: "Lara", role: "protagonist" as const, description: "", visualPrompt: "", lockedTraits: [] }],
    };
    const session: CineImageStudioSession = {
      cineNodeId: "cine_1",
      nanoNodeId: "nano_1",
      kind: "character",
      characterId: "lara",
      prompt: "Lara",
      returnTab: "reparto",
      mode: "generate",
    };
    const next = applyCineImageStudioResult(data, session, { assetId: "asset://lara-gen", mode: "generate" });
    expect(next.characters[0]?.generatedImageAssetId).toBe("asset://lara-gen");
    expect(next.universe).toBeUndefined();
  });
});
