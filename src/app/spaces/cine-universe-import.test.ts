import { describe, expect, it } from "vitest";
import { chooseCineSeriesProduction } from "./cine-series-setup";
import { createEmptyCineNodeData, normalizeCineData, type CineNodeData } from "./cine-types";
import { createLibraryEntity, importLibraryImages, lockLibraryEntity } from "./cine-library";
import { createCineChapter, commitChapterView, projectChapterStudio } from "./cine-chapters";
import { applyUniverseImport, contentBands, proposeUniverseImport, splitGridCells, updateUniverseImportItem, type UniverseExtractImage } from "./cine-universe-import";

function series(): CineNodeData {
  return normalizeCineData(chooseCineSeriesProduction(createEmptyCineNodeData()));
}

function image(partial: Partial<UniverseExtractImage> & Pick<UniverseExtractImage, "page" | "index" | "x" | "w">): UniverseExtractImage {
  return {
    y: 10,
    h: 400,
    width: 1000,
    height: 1200,
    assetId: `asset://${partial.page}-${partial.index}`,
    ...partial,
  };
}

describe("universe import", () => {
  it("groups the Diputación character page under Lara, Brais and Xosé and keeps the model sheet unassigned", () => {
    const proposal = proposeUniverseImport(series(), {
      sourceName: "DIP_CO_CAP1.pdf",
      sourceKind: "pdf",
      pages: [{
        page: 3,
        labels: [
          { text: "LARA", x: 54, y: 591 },
          { text: "XOSE", x: 384, y: 591 },
          { text: "BRAIS", x: 649, y: 591 },
        ],
      }],
      images: [
        image({ page: 3, index: 1, x: 13, y: 13, w: 344, h: 515, width: 1024, height: 1536 }),
        image({ page: 3, index: 2, x: 371, y: 159, w: 246, h: 370, width: 1024, height: 1536 }),
        image({ page: 3, index: 3, x: 632, y: 159, w: 246, h: 370, width: 1024, height: 1536 }),
        image({ page: 3, index: 4, x: 903, y: 111, w: 527, h: 577, width: 1170, height: 1280 }),
        image({ page: 3, index: 5, x: 910, y: 120, w: 160, h: 180, width: 480, height: 480, parentIndex: 4 }),
        image({ page: 3, index: 6, x: 1080, y: 120, w: 160, h: 180, width: 480, height: 480, parentIndex: 4 }),
      ],
    }).universe?.importProposals?.[0];

    const named = proposal?.items.filter((item) => item.disposition === "new").map((item) => item.name).sort();
    expect(named).toEqual(["Brais", "Lara", "Xosé"]);
    expect(proposal?.items.filter((item) => item.kind === "character" && item.disposition === "new")).toHaveLength(3);
    expect(proposal?.items.filter((item) => item.name === "Vista por asignar").every((item) => item.accepted === false)).toBe(true);
    expect(proposal?.items.some((item) => item.name === "Hoja completa" && item.disposition === "discard")).toBe(true);
  });

  it("keeps storyboard frames as composition references and does not open a chapter", () => {
    let data = series();
    data = proposeUniverseImport(data, {
      sourceName: "DIP_CO_CAP1.pdf",
      sourceKind: "pdf",
      pages: [{
        page: 7,
        labels: [{ text: "Son Lara. Acompáñame: ensínoche por que na Administración traballamos en galego.", x: 976, y: 300 }],
      }],
      images: [image({ page: 7, index: 1, x: 971, w: 450, width: 1672, height: 941 })],
    });
    const proposal = data.universe?.importProposals?.[0];
    expect(proposal?.items[0]?.kind).toBe("storyboard");
    expect(proposal?.items[0]?.name).toMatch(/Acompáñame/);
    data = applyUniverseImport(data, proposal!.id);
    expect(data.chapters).toEqual([]);
    expect(data.universe?.characters).toEqual([]);
    expect(data.universe?.lookRefs.some((look) => look.kind === "composition")).toBe(true);
  });

  it("adds a second view to an existing character and refuses a locked identity", () => {
    let data = series();
    const lara = createLibraryEntity(data, "character", "Lara", "lara");
    data = importLibraryImages(lara.data, "character", "lara", [{ assetId: "asset://lara-master" }]);
    data = lockLibraryEntity(data, "character", "lara", true);
    const brais = createLibraryEntity(data, "character", "Brais", "brais");
    data = importLibraryImages(brais.data, "character", "brais", [{ assetId: "asset://brais-master" }]);
    data = createCineChapter(data, "Capítulo 1", "chapter_1");
    data = commitChapterView(data, {
      ...projectChapterStudio(data, "chapter_1"),
      scenes: [{
        id: "scene_1",
        order: 1,
        title: "Mesa",
        sourceText: "",
        visualSummary: "",
        characters: ["brais"],
        shot: { shotType: "medium" },
        framesMode: "single",
        frames: { single: { id: "frame_1", role: "single", prompt: "", status: "draft" } },
        status: "draft",
      }],
    }, "chapter_1");

    data = proposeUniverseImport(data, {
      sourceName: "vistas.pdf",
      sourceKind: "pdf",
      pages: [{ page: 1, labels: [{ text: "Lara", x: 20, y: 420 }, { text: "Brais", x: 400, y: 420 }] }],
      images: [
        image({ page: 1, index: 1, x: 10, w: 200 }),
        image({ page: 1, index: 2, x: 390, w: 200 }),
      ],
    });
    const proposal = data.universe!.importProposals![0]!;
    expect(proposal.items.find((item) => item.name === "Lara")?.disposition).toBe("discard");
    expect(proposal.items.find((item) => item.name === "Brais")?.disposition).toBe("complement");
    data = applyUniverseImport(data, proposal.id);
    const laraCard = data.universe?.characters.find((item) => item.id === "lara");
    const braisCard = data.universe?.characters.find((item) => item.id === "brais");
    expect(laraCard?.referenceImageAssetId).toBe("asset://lara-master");
    expect(laraCard?.references?.some((reference) => reference.assetId === "asset://1-1")).toBeFalsy();
    expect(braisCard?.referenceImageAssetId).toBe("asset://brais-master");
    expect(braisCard?.references?.some((reference) => reference.assetId === "asset://1-2" && reference.role === "extra")).toBe(true);
    expect(data.chapters?.[0]?.scenes).toHaveLength(1);
    expect(data.universe?.characters.filter((item) => item.name === "Brais")).toHaveLength(1);
  });

  it("does not replace a written direction unless that proposal is accepted on an empty note", () => {
    let data = series();
    data = { ...data, visualDirection: { ...data.visualDirection, globalStylePrompt: "Dirección ya escrita" }, universe: { ...data.universe!, visualDirection: { ...data.visualDirection, globalStylePrompt: "Dirección ya escrita" } } };
    data = proposeUniverseImport(data, {
      sourceName: "notas.pdf",
      sourceKind: "pdf",
      pages: [{ page: 1, labels: [] }],
      images: [image({ page: 1, index: 1, x: 0, w: 400, width: 800, height: 800 })],
    });
    const proposal = data.universe!.importProposals![0]!;
    data = applyUniverseImport({ ...data, universe: { ...data.universe!, importProposals: [{ ...proposal, directionAccepted: true, directionPrompt: "Plastilina" }] } }, proposal.id);
    expect(data.visualDirection.globalStylePrompt).toBe("Dirección ya escrita");
  });

  it("assigns an unassigned view before incorporating it", () => {
    let data = proposeUniverseImport(series(), {
      sourceName: "hoja.pdf",
      sourceKind: "pdf",
      pages: [{ page: 1, labels: [{ text: "Lara", x: 30, y: 500 }] }],
      images: [
        image({ page: 1, index: 1, x: 10, w: 180 }),
        image({ page: 1, index: 2, x: 400, w: 120, width: 500, height: 500, parentIndex: 9 }),
      ],
    });
    const proposal = data.universe!.importProposals![0]!;
    const view = proposal.items.find((item) => item.name === "Vista por asignar")!;
    const lara = proposal.items.find((item) => item.name === "Lara")!;
    data = updateUniverseImportItem(data, proposal.id, view.id, { disposition: "complement", matchId: lara.groupId, accepted: true, name: "Lara" });
    data = applyUniverseImport(data, proposal.id);
    expect(data.universe?.characters.filter((item) => item.name === "Lara")).toHaveLength(1);
    expect(data.universe?.characters[0]?.references?.length).toBeGreaterThan(1);
  });

  it("splits a sheet on background gutters without naming the cells", () => {
    const width = 100;
    const height = 80;
    const cells = splitGridCells(width, height, (x, y) => y < 4 || y > 75 || (y > 36 && y < 44) || x < 4 || x > 95 || (x > 46 && x < 54));
    expect(cells.length).toBe(4);
    expect(contentBands([false, true, true, true, true, true, true, true, true, false, false, false, false], 4, 2)).toEqual([[1, 9]]);
  });
});
