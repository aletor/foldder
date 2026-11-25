import type { CineCompositionPanel, CineNodeData, CineScene } from "./cine-types";

export function alignSheetGrid(cells: Array<{ x: number; y: number; w: number; h: number }>): Array<{ x: number; y: number; w: number; h: number }> {
  if (cells.length < 2) return cells;
  const rows: Array<Array<{ x: number; y: number; w: number; h: number }>> = [];
  for (const cell of [...cells].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.find((group) => Math.abs((group[0]?.y ?? 0) - cell.y) < Math.max(12, cell.h * 0.3));
    if (row) row.push(cell);
    else rows.push([cell]);
  }
  const richest = [...rows].sort((a, b) => b.length - a.length)[0];
  if (!richest || richest.length < 2 || rows.every((row) => row.length === richest.length)) return cells;
  const columns = [...richest].sort((a, b) => a.x - b.x);
  return rows.flatMap((row) => {
    const y = Math.min(...row.map((cell) => cell.y));
    const bottom = Math.max(...row.map((cell) => cell.y + cell.h));
    return columns.map((column) => ({ x: column.x, y, w: column.w, h: bottom - y }));
  });
}

export function assignCompositionPanels(input: {
  documentName: string;
  proposalTitle: string;
  chapterTitle: string;
  page: number;
  shotNumbers: string[];
  cells: Array<{ assetId: string; width?: number; height?: number }>;
}): CineCompositionPanel[] {
  const shots = input.shotNumbers.filter((item) => /^\d{1,2}$/.test(item));
  const matched = input.cells.length === shots.length && shots.length > 0;
  return input.cells.map((cell, index) => ({
    assetId: cell.assetId,
    page: input.page,
    panel: index + 1,
    shotNumber: matched ? shots[index]! : "",
    documentName: input.documentName,
    proposalTitle: input.proposalTitle,
    chapterTitle: input.chapterTitle,
    ...(cell.width ? { width: cell.width } : {}),
    ...(cell.height ? { height: cell.height } : {}),
  }));
}

export function attachCompositionPanels(scenes: CineScene[], panels: CineCompositionPanel[]): CineScene[] {
  const byShot = new Map(panels.filter((panel) => panel.shotNumber).map((panel) => [panel.shotNumber, panel]));
  return scenes.map((scene) => {
    const panel = scene.scriptShotKey ? byShot.get(scene.scriptShotKey) : undefined;
    return panel ? { ...scene, compositionPanel: panel } : scene;
  });
}

/** Mueve una viñeta a otro plano. La que ocupaba el destino vuelve al origen. */
export function moveCompositionPanel(scenes: CineScene[], sceneId: string, targetId: string): CineScene[] {
  const source = scenes.find((scene) => scene.id === sceneId);
  const target = scenes.find((scene) => scene.id === targetId);
  if (!source || !target || source.id === target.id) return scenes;
  return scenes.map((scene) => {
    if (scene.id === source.id) return { ...scene, compositionPanel: target.compositionPanel };
    if (scene.id === target.id) return { ...scene, compositionPanel: source.compositionPanel };
    return scene;
  });
}

export function setCompositionPanel(scenes: CineScene[], sceneId: string, panel: CineCompositionPanel | undefined): CineScene[] {
  return scenes.map((scene) => {
    if (scene.id === sceneId) return panel ? { ...scene, compositionPanel: panel } : { ...scene, compositionPanel: undefined };
    if (panel && scene.compositionPanel?.assetId === panel.assetId) return { ...scene, compositionPanel: undefined };
    return scene;
  });
}

export type ProductionIssue = {
  id: string;
  tone: "block" | "warning";
  text: string;
  chapterId?: string;
  surface: "script" | "storyboard" | "characters" | "locations" | "props";
};

export function productionIssues(data: CineNodeData): ProductionIssue[] {
  const issues: ProductionIssue[] = [];
  for (const chapter of data.chapters ?? []) {
    for (const association of chapter.associations ?? []) {
      if (association.status === "resolved") continue;
      const secondary = !association.indispensable;
      issues.push({
        id: association.id,
        tone: secondary ? "warning" : "block",
        text: secondary
          ? `${association.mention} es secundario en ${chapter.title}. No bloquea el resto de planos.`
          : `${association.mention} no está resuelto en ${chapter.title}.`,
        chapterId: chapter.id,
        surface: association.kind === "prop" ? "props" : association.kind === "character" ? "characters" : association.kind === "location" || association.kind === "zone" ? "locations" : "script",
      });
    }
    if (chapter.scenes.length && chapter.script.scriptMode === "technical" && chapter.approvals.planning !== "approved") {
      issues.push({
        id: `${chapter.id}:planning`,
        tone: "warning",
        text: `La planificación de ${chapter.title} todavía no está confirmada.`,
        chapterId: chapter.id,
        surface: "script",
      });
    }
    const illegible = chapter.documents?.some((document) => document.needsVisualAnalysis && document.pages.some((page) => page.illegible));
    if (illegible) {
      issues.push({
        id: `${chapter.id}:scan`,
        tone: "warning",
        text: `${chapter.title} tiene páginas fotografiadas sin lectura. No se han inventado planos.`,
        chapterId: chapter.id,
        surface: "script",
      });
    }
    if (chapter.approvals.planning === "approved") {
      const pendingFrames = chapter.scenes.filter((scene) => !scene.archived && !scene.frames.single?.imageAssetId && !scene.frames.start?.imageAssetId);
      if (pendingFrames.length) {
        issues.push({
          id: `${chapter.id}:frames`,
          tone: "warning",
          text: `${pendingFrames.length} planos de ${chapter.title} siguen sin fotograma.`,
          chapterId: chapter.id,
          surface: "storyboard",
        });
      }
    }
    for (const scene of chapter.scenes) {
      for (const doubt of scene.continuity?.doubts ?? []) {
        issues.push({
          id: `${scene.id}:doubt`,
          tone: "warning",
          text: doubt,
          chapterId: chapter.id,
          surface: "storyboard",
        });
      }
    }
  }
  return issues;
}
