import { describe, expect, it } from "vitest";
import { alignSheetGrid, assignCompositionPanels, moveCompositionPanel, productionIssues } from "./cine-composition";
import { createCineChapter } from "./cine-chapters";
import { chooseCineSeriesProduction } from "./cine-series-setup";
import { createEmptyCineNodeData, type CineScene } from "./cine-types";

function scene(id: string, shot: string): CineScene {
  return {
    id,
    order: Number(shot),
    title: `Plano ${shot}`,
    sourceText: "",
    visualSummary: "",
    characters: [],
    shot: { shotType: "medium", cameraMovement: "", action: "", durationSeconds: 6 },
    framesMode: "single",
    frames: {},
    scriptShotKey: shot,
    status: "draft",
  };
}

describe("composition panels", () => {
  it("aligns a sparse storyboard row to the columns that were detected", () => {
    const cells = alignSheetGrid([
      { x: 0, y: 0, w: 100, h: 80 },
      { x: 120, y: 0, w: 100, h: 80 },
      { x: 240, y: 0, w: 100, h: 80 },
      { x: 360, y: 0, w: 100, h: 80 },
      { x: 10, y: 120, w: 90, h: 70 },
      { x: 250, y: 120, w: 80, h: 70 },
    ]);
    expect(cells).toHaveLength(8);
    expect(cells.filter((cell) => cell.y === 120)).toHaveLength(4);
  });

  it("assigns panels only when the cell count matches the shots", () => {
    const matched = assignCompositionPanels({
      documentName: "guion.pdf",
      proposalTitle: "Primer día de Brais",
      chapterTitle: "Capítulo 1",
      page: 12,
      shotNumbers: ["1", "2"],
      cells: [{ assetId: "data:image/jpeg;base64,YQ==", width: 80, height: 40 }, { assetId: "data:image/jpeg;base64,Yg==", width: 80, height: 40 }],
    });
    expect(matched.map((panel) => panel.shotNumber)).toEqual(["1", "2"]);
    const unmatched = assignCompositionPanels({
      documentName: "guion.pdf",
      proposalTitle: "Primer día de Brais",
      chapterTitle: "Capítulo 1",
      page: 12,
      shotNumbers: ["1", "2", "3"],
      cells: [{ assetId: "data:image/jpeg;base64,YQ==" }],
    });
    expect(unmatched[0]?.shotNumber).toBe("");
  });

  it("swaps a panel without turning it into a frame", () => {
    const [first, second] = assignCompositionPanels({
      documentName: "guion.pdf",
      proposalTitle: "Brais",
      chapterTitle: "1",
      page: 12,
      shotNumbers: ["1", "2"],
      cells: [{ assetId: "a" }, { assetId: "b" }],
    });
    const moved = moveCompositionPanel([
      { ...scene("s1", "1"), compositionPanel: first },
      { ...scene("s2", "2"), compositionPanel: second },
    ], "s1", "s2");
    expect(moved[0]?.compositionPanel?.assetId).toBe("b");
    expect(moved[1]?.compositionPanel?.assetId).toBe("a");
    expect(moved[0]?.frames.single).toBeUndefined();
  });

  it("keeps a missing resource on its own shots", () => {
    let data = chooseCineSeriesProduction(createEmptyCineNodeData());
    data = createCineChapter(data, "Capítulo");
    const chapter = data.chapters![0]!;
    data = {
      ...data,
      chapters: [{
        ...chapter,
        associations: [{ id: "phone", mention: "Teléfono", kind: "prop", status: "absent", sceneIds: ["shot-6"], indispensable: true }],
        scenes: [scene("shot-1", "1"), scene("shot-6", "6")],
      }],
    };
    const issues = productionIssues(data);
    expect(issues.find((issue) => issue.id === "phone")?.tone).toBe("block");
    expect(issues.some((issue) => issue.text.includes("Teléfono") && issue.text.includes("Capítulo"))).toBe(true);
  });
});
