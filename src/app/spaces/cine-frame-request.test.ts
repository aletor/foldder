import { describe, expect, it } from "vitest";
import { assembleCineFrameRequest, artDirectionFromReferences, referenceIsSendable } from "./cine-frame-request";
import { referenceLoaded } from "./cine-shot-resolve";
import { createEmptyCineNodeData, type CineNodeData, type CineScene } from "./cine-types";

function scene(): CineScene {
  return {
    id: "shot-1",
    order: 1,
    title: "Puesto de Lara",
    sourceText: "El puesto de Lara",
    visualSummary: "Lara sentada en su puesto",
    characters: ["lara"],
    shot: { shotType: "medium", cameraMovement: "", action: "Lara está sentada en el puesto de Lara, con la oficina luminosa detrás.", durationSeconds: 6 },
    framesMode: "single",
    frames: {},
    status: "draft",
    durationSeconds: 6,
  };
}

function production(): CineNodeData {
  const base = createEmptyCineNodeData();
  return {
    ...base,
    productionMode: "series",
    characters: [],
    backgrounds: [],
    scenes: [scene()],
    universe: {
      characters: [{
        id: "lara",
        name: "Lara",
        role: "protagonist",
        description: "Figura de plastilina",
        visualPrompt: "Figura de plastilina, ojos grandes, mellas de manipulación",
        wardrobe: "Blazer verde",
        referenceImageAssetId: "https://cdn.example/lara.jpg",
        references: [{ id: "face", assetId: "https://cdn.example/lara-face.jpg", s3Key: "characters/lara-face.jpg", role: "extra", classification: "rostro" }],
        versions: [],
      }],
      locations: [{
        id: "office",
        name: "Oficina",
        type: "interior",
        description: "Decorado en miniatura",
        visualPrompt: "oficina de miniatura",
        zones: [{ id: "desk", name: "Puesto de Lara" }],
        referenceImageAssetId: "https://cdn.example/office.jpg",
        references: [],
        versions: [],
      }],
      props: [],
      voices: [],
      lookRefs: [{ id: "clay", name: "Universo visual", kind: "style", referenceImageAssetId: "https://cdn.example/style.jpg" }],
      reusableReferences: [],
    },
  };
}

describe("frame generation payload", () => {
  it("does not send the factory realistic preset and does not spend a call while direction is unset", () => {
    const request = assembleCineFrameRequest(production(), scene(), "single");
    expect(request.blocked).toBeNull();
    expect(request.prompt).not.toMatch(/Naturalistic realistic|Film emulation|Realism level: realistic/);
    expect(request.prompt).toContain("attached references");
    expect(request.prompt).toContain("Figura de plastilina");
    expect(request.model).toBe("flash31");
  });

  it("sends the universe identity, the matched set and the style image, not the empty root cast", () => {
    const data = production();
    data.visualDirection = { ...data.visualDirection, globalStylePrompt: artDirectionFromReferences() };
    data.universe = { ...data.universe!, visualDirection: data.visualDirection };
    const shot = scene();
    shot.shot = { ...shot.shot, shotType: "closeup" };
    const request = assembleCineFrameRequest(data, shot, "single");
    expect(request.blocked).toBeNull();
    expect(request.prompt).toContain(artDirectionFromReferences());
    expect(request.prompt).not.toMatch(/Naturalistic realistic/);
    expect(request.prompt).toContain("Puesto de Lara");
    expect(request.suggestedLocationId).toBe("office");
    expect(request.references.map((item) => item.assetId)).toEqual([
      "https://cdn.example/lara-face.jpg",
      "https://cdn.example/office.jpg",
      "https://cdn.example/style.jpg",
    ]);
    expect(request.references.every((item) => item.sendable)).toBe(true);
    expect(request.references.some((item) => item.id === "xose")).toBe(false);
  });

  it("blocks a required identity that is only an internal id", () => {
    const data = production();
    data.visualDirection = { ...data.visualDirection, globalStylePrompt: artDirectionFromReferences() };
    data.universe = {
      ...data.universe!,
      characters: [{ ...data.universe!.characters[0]!, referenceImageAssetId: "asset://lara", references: [] }],
    };
    const request = assembleCineFrameRequest(data, scene(), "single");
    expect(referenceIsSendable("asset://lara")).toBe(false);
    expect(request.blocked).toMatch(/Lara/);
    expect(request.references.some((item) => item.assetId === "asset://lara")).toBe(false);
  });

  it("names the references that do not fit in the provider limit", () => {
    const data = production();
    data.visualDirection = { ...data.visualDirection, globalStylePrompt: artDirectionFromReferences() };
    data.universe = {
      ...data.universe!,
      props: ["taza", "tableta", "telefono", "carpeta"].map((name) => ({
        id: name,
        name,
        description: name,
        visualPrompt: name,
        referenceImageAssetId: `https://cdn.example/${name}.jpg`,
      })),
    };
    const busy = scene();
    busy.propIds = ["taza", "tableta", "telefono", "carpeta"];
    busy.shot = { ...busy.shot, action: `${busy.shot.action} taza tableta telefono carpeta` };
    const request = assembleCineFrameRequest(data, busy, "single");
    expect(request.references.length).toBeLessThanOrEqual(4);
    expect(request.references[0]?.id).toBe("lara");
    expect(request.omitted.length).toBeGreaterThan(0);
  });

  it("treats a visible studio file as loaded once its storage key is signed", () => {
    const asset = "/api/spaces/s3-file?key=knowledge-files%2Fuser-assets%2Flara.jpg";
    expect(referenceLoaded(asset, undefined, [{ key: "knowledge-files/user-assets/lara.jpg", url: "https://signed.example/lara" }])).toBe(true);
    expect(referenceIsSendable(asset)).toBe(true);
    const data = production();
    data.visualDirection = { ...data.visualDirection, globalStylePrompt: artDirectionFromReferences() };
    data.universe = {
      ...data.universe!,
      characters: [{
        ...data.universe!.characters[0]!,
        referenceImageAssetId: asset,
        references: [{ id: "face", assetId: asset, role: "extra", classification: "rostro" }],
      }],
    };
    const shot = scene();
    shot.shot = { ...shot.shot, shotType: "closeup" };
    const request = assembleCineFrameRequest(data, shot, "single");
    expect(request.references.find((item) => item.kind === "character")?.s3Key).toBe("knowledge-files/user-assets/lara.jpg");
    expect(request.blocked).toBeNull();
  });

  it("keeps Brais alone when Lara is only the camera, and refuses an exterior facade for the office", () => {
    const data = production();
    data.visualDirection = { ...data.visualDirection, globalStylePrompt: artDirectionFromReferences() };
    data.universe = {
      ...data.universe!,
      characters: [
        ...data.universe!.characters,
        { id: "brais", name: "Brais", role: "protagonist", description: "Figura", visualPrompt: "Figura", wardrobe: "Camisa mostaza. Acreditación: Brais, técnico.", referenceImageAssetId: "https://cdn.example/brais.jpg", references: [], versions: [] },
      ],
      locations: [
        ...data.universe!.locations,
        { id: "facade", name: "Interior 7", type: "exterior", description: "Fachada del edificio", visualPrompt: "fachada", referenceImageAssetId: "https://cdn.example/facade.jpg", references: [], versions: [] },
      ],
    };
    const shot = scene();
    shot.characters = ["lara", "brais"];
    shot.backgroundId = "facade";
    shot.document = { framing: "Plano entero desde la posición de Lara, como si miráramos con ella.", locationZone: "Puesto de Brais" };
    shot.shot = { ...shot.shot, shotType: "wide", action: "Brais asoma detrás de una pila de carpetas en el puesto de Brais." };
    const request = assembleCineFrameRequest(data, shot, "single");
    expect(request.castIds).toEqual(["brais"]);
    expect(request.suggestedLocationId).toBe("office");
    expect(request.references.some((item) => item.id === "lara")).toBe(false);
    expect(request.references.some((item) => item.assetId === "https://cdn.example/facade.jpg")).toBe(false);
    expect(request.prompt).not.toMatch(/Acreditación|Naturalistic realistic/);
    expect(request.prompt).toContain("Camisa mostaza");
  });

  it("does not send an unapproved frame as continuity", () => {
    const data = production();
    data.visualDirection = { ...data.visualDirection, globalStylePrompt: artDirectionFromReferences() };
    const previous = scene();
    previous.id = "shot-0";
    previous.order = 0;
    previous.shot = { ...previous.shot, action: "Lara mira los interrogantes sobre la mesa." };
    previous.frames = { single: { id: "bad", role: "single", prompt: "", status: "generated", imageAssetId: "https://cdn.example/realistic.jpg" } };
    const shot = scene();
    shot.shot = { ...shot.shot, action: "Los interrogantes siguen sobre la mesa de Lara." };
    data.scenes = [previous, shot];
    const request = assembleCineFrameRequest(data, shot, "single");
    expect(request.references.some((item) => item.assetId === "https://cdn.example/realistic.jpg")).toBe(false);
  });
});
