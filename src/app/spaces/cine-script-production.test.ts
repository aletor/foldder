import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

import { chapterPhaseLabel, chapterSceneBlocked, createCineChapter } from "./cine-chapters";
import { createLibraryEntity } from "./cine-library";
import { extractProductionPdf } from "./cine-script-pdf";
import { importChapterDocument, installSelectedProposals, interpretChapter, setChapterScriptMode } from "./cine-script";
import { extractPlainScript } from "./cine-script-extract";
import { readProductionDocument } from "./cine-script-structure";
import { chooseCineSeriesProduction } from "./cine-series-setup";
import { createEmptyCineNodeData } from "./cine-types";

const PDF = path.join(process.cwd(), "src/app/spaces/fixtures/documento-produccion-capitulos-1-3.pdf");

function series() {
  let data = chooseCineSeriesProduction(createEmptyCineNodeData(), { chapterId: "seed" });
  data = createLibraryEntity(data, "character", "Lara", "lara").data;
  data = createLibraryEntity(data, "character", "Brais", "brais").data;
  data = createLibraryEntity(data, "character", "Xosé", "xose").data;
  return data;
}

describe("production PDF", () => {
  it("reads the original document as three chapters and seven proposals", async () => {
    const bytes = new Uint8Array(fs.readFileSync(PDF));
    const document = await extractProductionPdf("Documento_de_produccion_Capitulos_1-3.pdf", bytes);
    expect(document.extractedText).toContain("Primer día de Brais");
    expect(document.extractedText).not.toMatch(/Documento de producción · Capítulos 1, 2 y 3\s+7/);
    const read = readProductionDocument(document);
    expect(read.valid).toBe(true);
    expect(read.chapters.map((chapter) => chapter.title)).toEqual([
      "Capítulo 1 — El personal de la Administración y el gallego",
      "Capítulo 2 — La toponimia y el Nomenclátor oficial",
      "Capítulo 3 — La Ordenanza de la Deputación y las de los concellos",
    ]);
    expect(read.proposals.map((proposal) => proposal.title)).toEqual([
      "Acompáñame una mañana de trabajo",
      "Primer día de Brais",
      "La ruta por Galicia",
      "Los muñequitos del teclado",
      "La máquina de cartas",
      "Lo que guarda el archivo",
      "El viaje de un documento",
    ]);
    expect(read.storyboardCount).toBe(7);
    expect(read.sharedNotes.toLowerCase()).toContain("interiores");
    expect(read.postNotes.toLowerCase()).toContain("posproducción");
    const brais = read.proposals.find((proposal) => proposal.title === "Primer día de Brais")!;
    expect(brais.shotCount).toBe(8);
    expect(brais.durationSeconds).toBe(60);
    expect(brais.pages).toEqual([10, 11]);
    expect(brais.storyboardPage).toBe(12);
    expect(brais.characters).toEqual(["Lara", "Brais"]);
  });

  it("builds the three chosen chapters without mixing the other proposals", async () => {
    const document = await extractProductionPdf("Documento_de_produccion_Capitulos_1-3.pdf", new Uint8Array(fs.readFileSync(PDF)));
    const read = readProductionDocument(document);
    const keys = ["Primer día de Brais", "La máquina de cartas", "Lo que guarda el archivo"].map((title) => read.proposals.find((proposal) => proposal.title === title)!.key);
    const data = installSelectedProposals(series(), document, keys);
    const chapters = data.chapters ?? [];
    expect(chapters.map((chapter) => chapter.title)).toEqual(["Primer día de Brais", "La máquina de cartas", "Lo que guarda el archivo"]);
    expect(chapters.reduce((sum, chapter) => sum + chapter.scenes.length, 0)).toBe(22);
    expect(chapters.reduce((sum, chapter) => sum + chapter.scenes.reduce((inner, scene) => inner + (scene.durationSeconds ?? 0), 0), 0)).toBe(180);
    const brais = chapters[0]!;
    expect(brais.scenes.map((scene) => scene.durationSeconds)).toEqual([6, 6, 6, 12, 10, 8, 5, 7]);
    expect(brais.scenes[0]?.voiceOver).toContain("compañero nuevo");
    expect(brais.scenes[0]?.document?.postNotes).toContain("Cortinilla");
    expect(brais.scenes[7]?.voiceOver).toContain("O galego");
    const names = new Set(brais.scenes.flatMap((scene) => scene.characters));
    expect(names.has("lara")).toBe(true);
    expect(names.has("brais")).toBe(true);
    expect(names.has("xose")).toBe(false);
    expect(brais.script.scriptMode).toBe("technical");
    expect(chapterPhaseLabel(brais)).toBe("Planificación preparada");
    expect(chapterSceneBlocked(data, brais.id, brais.scenes[0]!)).toMatch(/planificación/i);
    expect(chapters[1]?.scenes).toHaveLength(8);
    expect(chapters[2]?.scenes).toHaveLength(6);
    expect(chapters.some((chapter) => /Acompáñame|muñequitos|ruta por Galicia|viaje de un documento/i.test(chapter.title))).toBe(false);
  });

  it("does not invent a scene when the text is not a script", () => {
    let data = createCineChapter(series(), "Vacío", "chapter_1");
    const footer = extractPlainScript("pie.txt", "Documento de producción · Capítulos 1, 2 y 3 7");
    data = importChapterDocument(data, "chapter_1", footer);
    data = interpretChapter(setChapterScriptMode(data, "chapter_1", "technical"), "chapter_1");
    expect(data.chapters?.[0]?.scenes).toHaveLength(0);
    expect(data.chapters?.[0]?.status).not.toBe("analyzed");
    expect(data.chapters?.[0]?.timing?.[0]?.message).toMatch(/relleno/);
  });
});
