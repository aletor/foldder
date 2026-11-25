import { describe, expect, it } from "vitest";
import { chooseCineSeriesProduction } from "./cine-series-setup";
import { createCineChapter } from "./cine-chapters";
import { createLibraryEntity, importLibraryImages, lockLibraryEntity, updateUniverseVisualDirection } from "./cine-library";
import { applyUniverseImport, proposeUniverseImport, type UniverseExtractImage } from "./cine-universe-import";
import { createEmptyCineNodeData, normalizeCineData, type CineNodeData } from "./cine-types";
import {
  applyUniverseVision,
  extractUniverseVisionJson,
  itemWasAnalyzed,
  planUniverseVisionBatches,
  sanitizeUniverseVision,
  selectUniverseVisionImages,
  universeVisionCostLabel,
  universeVisionEstimateUsd,
  universeVisionPrompt,
  universeVisionScope,
} from "./cine-universe-vision";

function series(): CineNodeData {
  return normalizeCineData(chooseCineSeriesProduction(createEmptyCineNodeData()));
}

function image(partial: Partial<UniverseExtractImage> & Pick<UniverseExtractImage, "page" | "index">): UniverseExtractImage {
  return { x: 10, y: 10, w: 200, h: 280, width: 800, height: 1000, assetId: `asset://${partial.page}-${partial.index}`, ...partial };
}

const dipReading = {
  characters: [
    {
      name: "Lara",
      appearance: "Figura de plastilina, cabello oscuro recogido, blazer verde.",
      wardrobe: "Blazer verde y camisa clara.",
      colors: "Verde, beige.",
      materials: "Plastilina con marcas de dedo.",
      traits: ["proporciones de figura artesanal"],
      personality: "no debe conservarse",
      views: [
        { image: 1, view: "front", confidence: "high" },
        { image: 2, view: "profile", confidence: "review", note: "El perfil se parece a Lara, pero la luz cambia." },
      ],
    },
    { name: "Brais", appearance: "Figura de plastilina, pelo corto, camisa mostaza.", views: [{ image: 3, view: "front", confidence: "high" }] },
    { name: "Xosé", appearance: "Figura de plastilina, barba, jersey.", views: [{ image: 4, view: "three_quarter", confidence: "high" }] },
  ],
  locations: [
    { name: "Calle", setting: "exterior", description: "Acera y fachada.", light: "Día nublado.", images: [5], confidence: "high" },
    { name: "Plaza", setting: "exterior", description: "Espacio abierto.", images: [6], confidence: "high" },
    { name: "Parque", setting: "exterior", description: "Árboles.", images: [7], confidence: "high" },
    { name: "Oficina", setting: "interior", description: "Mesas y estanterías.", zones: ["puesto", "ventanal"], images: [8], confidence: "high" },
    { name: "Archivo", setting: "interior", description: "Estanterías altas.", images: [9], confidence: "high" },
    { name: "Sala", setting: "interior", description: "Mesa de reunión.", images: [10], confidence: "high" },
    { name: "Pasillo", setting: "interior", description: "Puertas a ambos lados.", images: [11], confidence: "review" },
    { name: "Mostrador", setting: "interior", description: "Torno y cristal.", images: [12], confidence: "high" },
    { name: "Almacén", setting: "interior", description: "Cajas.", images: [13], confidence: "high" },
  ],
  props: [],
  direction: {
    technique: "Animación artesanal en plastilina.",
    observable: "Las figuras muestran huellas de modelado y un relieve mate.",
    textures: "Superficie blanda con marcas de dedo.",
    lighting: "Luz suave de estudio.",
    photography: "Profundidad corta, como un bodegón.",
    unverified: "No se ve si el movimiento es stop motion.",
  },
  duplicates: [[3, 16]],
};

function dipProposal() {
  const pages = [
    { page: 3, labels: [{ text: "Lara", x: 20, y: 300 }, { text: "Brais", x: 240, y: 300 }, { text: "Xosé", x: 460, y: 300 }] },
    { page: 4, labels: [{ text: "Exteriores", x: 20, y: 20 }] },
    { page: 5, labels: [{ text: "Interiores", x: 20, y: 20 }] },
    { page: 7, labels: [{ text: "Son Lara. Acompáñame no primeiro día de Brais por toda a oficina.", x: 20, y: 40 }] },
    { page: 8, labels: [{ text: "Avance do capítulo con o mesmo plano da oficina e a locución completa.", x: 20, y: 40 }] },
  ];
  const images = [
    image({ page: 3, index: 1, x: 10 }),
    image({ page: 3, index: 2, x: 220 }),
    image({ page: 3, index: 3, x: 10, y: 320 }),
    image({ page: 3, index: 4, x: 430 }),
    image({ page: 4, index: 5 }),
    image({ page: 4, index: 6, x: 230 }),
    image({ page: 4, index: 7, x: 450 }),
    image({ page: 5, index: 8 }),
    image({ page: 5, index: 9, x: 230 }),
    image({ page: 5, index: 10, x: 450 }),
    image({ page: 5, index: 11, y: 320 }),
    image({ page: 5, index: 12, x: 230, y: 320 }),
    image({ page: 5, index: 13, x: 450, y: 320 }),
    image({ page: 7, index: 14 }),
    image({ page: 8, index: 15 }),
    image({ page: 3, index: 16, x: 12, y: 330 }),
  ];
  return proposeUniverseImport(series(), { sourceName: "DIP_CO_CAP1.pdf", sourceKind: "pdf", pages, images }, "import_dip");
}

describe("universe vision", () => {
  it("prices one Gemini vision call and does not describe it as image generation", () => {
    expect(universeVisionEstimateUsd(8)).toBeGreaterThan(0);
    expect(universeVisionCostLabel(8)).toContain("USD");
    expect(universeVisionCostLabel(20)).toContain("2 llamadas");
    expect(universeVisionScope(80).waiting).toBe(16);
    const planned = planUniverseVisionBatches(Array.from({ length: 20 }, (_, index) => image({ page: 1, index: index + 1 })));
    expect(planned.batches.map((batch) => batch.length)).toEqual([16, 4]);
    expect(universeVisionCostLabel(8)).toContain("no se reintenta");
    expect(universeVisionCostLabel(8)).toContain("No se generan imágenes");
    const many = Array.from({ length: 20 }, (_, index) => image({ page: (index % 3) + 1, index: index + 1 }));
    const selected = selectUniverseVisionImages(many);
    expect(selected).toHaveLength(16);
    expect(new Set(selected.map((item) => item.page)).size).toBe(3);
    const locations = Array.from({ length: 14 }, (_, index) => image({ page: 5, index: index + 1 }));
    const boards = Array.from({ length: 8 }, (_, index) => ({ ...image({ page: 7, index: index + 30 }), deferred: true as const }));
    const preferred = selectUniverseVisionImages([...boards, ...locations]);
    expect(preferred.filter((item) => item.page === 5)).toHaveLength(14);
    expect(preferred.filter((item) => item.page === 7)).toHaveLength(2);
    const prompt = universeVisionPrompt({
      images: [{ index: 1, page: 3, x: 12, y: 20, w: 100, h: 80, dataUrl: "data:image/jpeg;base64,aa" }],
      pages: [{ page: 3, text: "Lara" }],
      existing: [{ kind: "character", name: "Lara", locked: true }],
    });
    expect(prompt).toContain("posición");
    expect(prompt).toContain("bloqueada");
    expect(prompt).toContain("No propongas generar imágenes");
  });

  it("drops personality and leaves an unstated confidence for review", () => {
    const reading = sanitizeUniverseVision({
      characters: [{ name: "Lara", personality: "amable", relationship: "compañera", views: [{ image: 1, view: "front" }] }],
    });
    expect(reading?.characters[0]?.views[0]?.confidence).toBe("review");
    expect(JSON.stringify(reading)).not.toContain("amable");
    expect(JSON.stringify(reading)).not.toContain("compañera");
  });

  it("accepts capitalized and Spanish view labels and fenced JSON", () => {
    const reading = sanitizeUniverseVision({
      characters: [{ name: "Lara", views: [{ image: 1, view: "Front" }, { image: 2, view: "perfil" }] }],
      locations: [{ name: "Calle", setting: "exterior", images: [3], confidence: "high" }],
    });
    expect(reading?.characters[0]?.views.map((view) => view.view)).toEqual(["front", "profile"]);
    const fenced = extractUniverseVisionJson("```json\n{\"characters\":[{\"name\":\"Lara\",\"views\":[{\"image\":1,\"view\":\"front\"}]}],\"locations\":[],\"props\":[]}\n```");
    expect(sanitizeUniverseVision(fenced)?.characters[0]?.name).toBe("Lara");
  });

  it("keeps characters when views use string image ids or unknown labels", () => {
    const reading = sanitizeUniverseVision({
      characters: [{
        name: "Lara",
        views: [{ image: "Imagen 1", view: "plano medio" }, { images: ["2", 3], view: "detalle" }],
      }],
      locations: [{ nombre: "Oficina", setting: "interior", image: "8" }],
      direction: { tecnica: "Plastilina", observable: "Relieve mate." },
    });
    expect(reading?.characters[0]?.views.map((view) => view.image)).toEqual([1, 2, 3]);
    expect(reading?.locations[0]).toMatchObject({ name: "Oficina", images: [8], setting: "interior" });
    expect(reading?.direction?.technique).toContain("Plastilina");
  });

  it("accepts character maps keyed by name", () => {
    const reading = sanitizeUniverseVision({
      characters: {
        Lara: { views: [{ image: 1, view: "front" }] },
        Brais: { views: [{ image: 2, view: "profile" }] },
      },
      locations: {
        Calle: { setting: "exterior", images: [5] },
      },
      props: [],
    });
    expect(reading?.characters.map((item) => item.name).sort()).toEqual(["Brais", "Lara"]);
    expect(reading?.locations[0]?.name).toBe("Calle");
  });

  it("groups the Diputación views, separates interiors and keeps the storyboard as reference", () => {
    const directed = applyUniverseVision(dipProposal(), "import_dip", dipReading);
    const proposal = directed.universe?.importProposals?.[0];
    const characters = proposal?.items.filter((item) => item.kind === "character" && item.disposition === "new").map((item) => item.name).sort();
    expect(characters).toEqual(["Brais", "Lara", "Xosé"]);
    expect(proposal?.items.find((item) => item.provenance?.image === 2)?.disposition).toBe("complement");
    expect(proposal?.items.find((item) => item.provenance?.image === 2)?.review).toBe(true);
    expect(proposal?.items.find((item) => item.provenance?.image === 2)?.groupId).toBe(proposal?.items.find((item) => item.name === "Lara" && item.disposition === "new")?.groupId);
    expect(proposal?.items.filter((item) => item.setting === "exterior" && item.disposition === "new")).toHaveLength(3);
    expect(proposal?.items.filter((item) => item.setting === "interior" && item.disposition === "new")).toHaveLength(6);
    expect(proposal?.items.find((item) => item.name === "Pasillo")?.review).toBe(true);
    expect(proposal?.items.find((item) => item.provenance?.image === 16)?.relation).toBe("duplicate");
    expect(proposal?.items.filter((item) => item.kind === "storyboard").map((item) => item.page).sort()).toEqual([7, 8]);
    expect(proposal?.directionPrompt).toContain("plastilina");
    expect(proposal?.directionPrompt).toContain("No se puede verificar");
    expect(proposal?.analysis).toBe("intelligent");
    expect(directed.chapters).toEqual([]);

    const saved = normalizeCineData(directed);
    const again = saved.universe?.importProposals?.[0];
    expect(again?.analysis).toBe("intelligent");
    expect(again?.items.find((item) => item.name === "Lara" && item.disposition === "new")?.appearance).toContain("plastilina");
    expect(again?.items.find((item) => item.name === "Calle")?.setting).toBe("exterior");

    const incorporated = applyUniverseImport(saved, "import_dip");
    expect(incorporated.chapters).toEqual([]);
    expect(incorporated.universe?.characters.map((item) => item.name).sort()).toEqual(["Brais", "Lara", "Xosé"]);
    expect(incorporated.universe?.locations.filter((item) => item.type === "exterior")).toHaveLength(3);
    expect(incorporated.universe?.locations.filter((item) => item.type === "interior")).toHaveLength(6);
    expect(incorporated.universe?.lookRefs.filter((item) => item.kind === "composition")).toHaveLength(2);
    expect(incorporated.universe?.visualDirection?.globalStylePrompt || incorporated.visualDirection.globalStylePrompt || "").not.toContain("plastilina");
  });

  it("adds a new view to a locked identity without replacing the master or the pin", () => {
    let data = series();
    data = createLibraryEntity(data, "character", "Lara", "lara").data;
    data = importLibraryImages(data, "character", "lara", [{ assetId: "asset://lara-master" }]);
    data = lockLibraryEntity(data, "character", "lara", true);
    data = createCineChapter(data, "Capítulo", "chapter_1");
    data = {
      ...data,
      chapters: data.chapters?.map((chapter) => chapter.id === "chapter_1" ? { ...chapter, pinnedReferences: [{ entityId: "lara", entityKind: "character", versionId: "ver_lara" }] } : chapter),
    };
    data = proposeUniverseImport(data, {
      sourceName: "vistas.pdf",
      sourceKind: "pdf",
      pages: [{ page: 1, labels: [{ text: "Lara", x: 20, y: 300 }] }],
      images: [image({ page: 1, index: 1 })],
    }, "import_lock");
    expect(data.universe?.importProposals?.[0]?.items[0]?.disposition).toBe("discard");
    data = applyUniverseVision(data, "import_lock", {
      characters: [{ name: "Lara", appearance: "Misma figura, ahora de perfil.", views: [{ image: 1, view: "profile", confidence: "high" }] }],
      locations: [],
      props: [],
    });
    const proposed = data.universe?.importProposals?.[0]?.items[0];
    expect(proposed?.disposition).toBe("complement");
    expect(proposed?.relation).toBe("complement");
    expect(proposed?.description).toContain("bloqueada");
    data = applyUniverseImport(data, "import_lock");
    const lara = data.universe?.characters.find((item) => item.id === "lara");
    expect(lara?.referenceImageAssetId).toBe("asset://lara-master");
    expect(lara?.references?.some((reference) => reference.assetId === "asset://1-1" && reference.role === "extra" && reference.classification === "perfil")).toBe(true);
    expect(data.universe?.characters.filter((item) => item.name === "Lara")).toHaveLength(1);
    expect(data.chapters?.[0]?.pinnedReferences).toEqual([{ entityId: "lara", entityKind: "character", versionId: "ver_lara" }]);
  });

  it("does not replace an approved art direction", () => {
    let data = updateUniverseVisualDirection(dipProposal(), { globalStylePrompt: "Dirección ya aprobada." });
    data = applyUniverseVision(data, "import_dip", dipReading);
    data = applyUniverseImport({
      ...data,
      universe: data.universe ? { ...data.universe, importProposals: data.universe.importProposals?.map((item) => ({ ...item, directionAccepted: true })) } : data.universe,
    }, "import_dip");
    expect(data.universe?.visualDirection?.globalStylePrompt).toBe("Dirección ya aprobada.");
  });

  it("does not reassign a view that already has a reading", () => {
    let data = applyUniverseVision(dipProposal(), "import_dip", dipReading);
    const laraImage = data.universe?.importProposals?.[0]?.items.find((item) => item.name === "Lara" && item.analyzed)?.provenance?.image;
    expect(itemWasAnalyzed(data.universe!.importProposals![0]!.items.find((item) => item.name === "Lara")!)).toBe(true);
    data = applyUniverseVision(data, "import_dip", {
      characters: [{ name: "Otra", views: [{ image: laraImage, view: "front", confidence: "high" }] }],
      locations: [],
      props: [],
    });
    expect(data.universe?.importProposals?.[0]?.items.find((item) => item.provenance?.image === laraImage)?.name).toBe("Lara");
  });

  it("names an unlabeled place as pending instead of interior", () => {
    const data = proposeUniverseImport(series(), {
      sourceName: "lugares.pdf",
      sourceKind: "pdf",
      pages: [{ page: 1, labels: [{ text: "Localizaciones", x: 1, y: 1 }] }],
      images: [image({ page: 1, index: 1, x: 400, y: 400 })],
    });
    expect(data.universe?.importProposals?.[0]?.items[0]?.name).toContain("pendiente de identificar");
    expect(data.universe?.importProposals?.[0]?.items[0]?.setting).toBeUndefined();
  });
});
