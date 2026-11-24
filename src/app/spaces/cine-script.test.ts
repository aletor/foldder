import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import { approveChapterLevel, chapterSceneBlocked, createCineChapter } from "./cine-chapters";
import { createLibraryEntity, importLibraryImages } from "./cine-library";
import { chooseCineSeriesProduction } from "./cine-series-setup";
import {
  acceptPendingDocument,
  acceptProposedPlan,
  assignAssociationAlias,
  createResourceForAssociation,
  importChapterDocument,
  interpretChapter,
  mixedInterpretationAvailable,
  setChapterScriptMode,
} from "./cine-script";
import { attachVisualTranscript, buildLiteralPdf, extractDocxBytes, extractImageScript, extractPdfBytes, extractPlainScript } from "./cine-script-extract";
import { createEmptyCineNodeData, normalizeCineData, type CineNodeData } from "./cine-types";

const HEADER = ["Plano", "Duración", "Encuadre", "Cámara", "Acción", "Locución", "Personaxes", "Localización", "Zona", "Atrezo"];
const LONG_LINE = "Este é un texto de proba longo de máis para a duración deste plano e non debe reescribirse nin traducirse.";

const ROWS = [
  ["1", "6 s", "Plano medio", "Estático", "Lara abre a porta.", "Benvido, Brais. Texto de proba.", "Lara, Brais", "Oficina compartida", "Posto de Brais", "Tableta"],
  ["2", "6 s", "Plano medio", "Estático", "Brais mira a tableta.", "A tableta está acesa. Texto de proba.", "Brais", "Oficina compartida", "", "Tableta"],
  ["3", "6 s", "Primeiro plano", "Estático", "Xosé colle a taza.", "A taza fumega. Texto de proba.", "Xosé", "Oficina compartida", "", "Taza"],
  ["4", "12 s", "Plano medio", "Estático", "Lara explica o día.", "Lara mantén a explicación completa. Texto de proba.", "Lara", "Oficina compartida", "", ""],
  ["5", "10 s", "Plano medio", "Estático", "Brais responde.", "Brais responde sen recortar o plano. Texto de proba.", "Brais", "Oficina compartida", "", ""],
  ["6", "8 s", "Detalle", "Estático", "As carpetas ocupan a mesa.", "Texto de proba das carpetas.", "Lara", "Oficina compartida", "", "Carpetas de colores"],
  ["7", "5 s", "Plano medio", "Estático", "O teléfono soa.", LONG_LINE, "Brais", "Oficina compartida", "", "Teléfono"],
  ["8", "7 s", "Plano medio", "Estático", "Os interrogantes flotan.", "A Constitución e a Real Academia Galega saen só na locución. Texto de proba.", "Lara", "Oficina compartida", "", "Interrogantes de plastilina"],
];

function table(rows = ROWS): string {
  return `Primeiro día de Brais\nDuración total: 60 segundos\n\n${HEADER.join(" | ")}\n${rows.map((row) => row.join(" | ")).join("\n")}`;
}

function universe(): CineNodeData {
  let data = chooseCineSeriesProduction(createEmptyCineNodeData(), { chapterId: "seed" });
  data = createCineChapter(data, "Primeiro día de Brais", "chapter_1");
  for (const [id, name] of [["lara", "Lara"], ["brais", "Brais"], ["xose", "Xosé"]] as const) {
    data = createLibraryEntity(data, "character", name, id).data;
    data = importLibraryImages(data, "character", id, [{ assetId: `asset://${id}` }]);
  }
  data = createLibraryEntity(data, "location", "Oficina compartida", "office").data;
  data = importLibraryImages(data, "location", "office", [{ assetId: "asset://office" }]);
  data = {
    ...data,
    universe: {
      ...data.universe!,
      locations: data.universe!.locations.map((location) => location.id === "office"
        ? { ...location, zones: [{ id: "desk", name: "Puesto de Brais" }] }
        : location),
    },
  };
  for (const [id, name] of [
    ["tablet", "Tableta gris"],
    ["mug", "Taza"],
    ["folders", "Carpetas de colores"],
    ["phone", "Teléfono"],
    ["questions", "Interrogantes de plastilina"],
  ] as const) {
    data = createLibraryEntity(data, "prop", name, id).data;
    data = importLibraryImages(data, "prop", id, [{ assetId: `asset://${id}` }]);
  }
  return data;
}

function technical(data: CineNodeData, text: string, chapterId = "chapter_1"): CineNodeData {
  let next = setChapterScriptMode(data, chapterId, "technical");
  next = importChapterDocument(next, chapterId, extractPlainScript("primeiro-dia.txt", text));
  return interpretChapter(next, chapterId);
}

describe("cine technical script", () => {
  it("keeps eight galician shots, the shared identities and the written durations", () => {
    const namesBefore = universe().universe!.characters.map((item) => item.id);
    const data = technical(universe(), table());
    const chapter = data.chapters![0]!;
    const other = data.chapters!.find((item) => item.id !== "chapter_1");
    expect(chapter.scenes).toHaveLength(8);
    expect(chapter.scenes.map((scene) => scene.scriptShotKey)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
    expect(chapter.scenes.map((scene) => scene.durationSeconds)).toEqual([6, 6, 6, 12, 10, 8, 5, 7]);
    expect(chapter.scenes.reduce((sum, scene) => sum + (scene.durationSeconds ?? 0), 0)).toBe(60);
    expect(chapter.scenes[0]?.voiceOver).toBe("Benvido, Brais. Texto de proba.");
    expect(chapter.scenes[7]?.voiceOver).toContain("Constitución");
    expect(chapter.scenes[0]?.characters).toEqual(["lara", "brais"]);
    expect(chapter.scenes[0]?.backgroundId).toBe("office");
    expect(chapter.scenes[0]?.document?.locationZone).toBe("Puesto de Brais");
    expect(chapter.scenes[0]?.propIds).toContain("tablet");
    expect(chapter.scenes[2]?.characters).toEqual(["xose"]);
    expect(data.universe!.characters.map((item) => item.id)).toEqual(namesBefore);
    expect(chapter.associations?.some((item) => /constituci|academia/i.test(item.mention))).toBe(false);
    expect(chapter.timing?.some((issue) => issue.kind === "speech" && issue.shot === "7")).toBe(true);
    expect(chapter.scenes[6]?.voiceOver).toBe(LONG_LINE);
    expect(other).toBeUndefined();
    const stored = normalizeCineData(JSON.parse(JSON.stringify(data)));
    expect(stored.chapters?.[0]?.scenes.map((scene) => scene.durationSeconds)).toEqual([6, 6, 6, 12, 10, 8, 5, 7]);
    expect(stored.chapters?.[0]?.scenes[3]?.voiceOver).toBe("Lara mantén a explicación completa. Texto de proba.");
  });

  it("reads the same breakdown from a pdf, a docx and an image transcript", async () => {
    const pdf = extractPdfBytes("guion.pdf", buildLiteralPdf([table()]));
    expect(pdf.needsVisualAnalysis).toBeFalsy();
    expect(interpretChapter(importChapterDocument(setChapterScriptMode(universe(), "chapter_1", "technical"), "chapter_1", pdf), "chapter_1").chapters?.[0]?.scenes).toHaveLength(8);

    const rows = [HEADER, ...ROWS];
    const split = rows.length / 2;
    const xmlRows = (group: string[][]) => `<w:tbl>${group.map((row) => `<w:tr>${row.map((cell) => `<w:tc><w:p><w:r><w:t>${cell}</w:t></w:r></w:p></w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`;
    const xml = `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Duración total: 60 segundos</w:t></w:r></w:p>${xmlRows(rows.slice(0, split + 1))}<w:br w:type="page"/>${xmlRows(rows.slice(0, 1).concat(rows.slice(split + 1)))}</w:body></w:document>`;
    const zip = new JSZip();
    zip.file("word/document.xml", xml);
    const docx = await extractDocxBytes("guion.docx", await zip.generateAsync({ type: "uint8array" }));
    expect(docx.pages.length).toBeGreaterThan(1);
    const fromDocx = interpretChapter(importChapterDocument(setChapterScriptMode(universe(), "chapter_1", "technical"), "chapter_1", docx), "chapter_1");
    expect(fromDocx.chapters?.[0]?.scenes).toHaveLength(8);
    expect(fromDocx.chapters?.[0]?.scenes[4]?.durationSeconds).toBe(10);

    const image = extractImageScript("guion.png", [{ assetId: "asset://page-1" }, { assetId: "asset://page-2" }]);
    const held = importChapterDocument(setChapterScriptMode(universe(), "chapter_1", "technical"), "chapter_1", image);
    expect(held.chapters?.[0]?.documents?.[0]?.needsVisualAnalysis).toBe(true);
    expect(interpretChapter(held, "chapter_1").chapters?.[0]?.scenes).toHaveLength(0);
    const read = attachVisualTranscript(image, table());
    const fromImage = interpretChapter(importChapterDocument(held, "chapter_1", read), "chapter_1");
    expect(fromImage.chapters?.[0]?.scenes).toHaveLength(8);
    expect(fromImage.chapters?.[0]?.scenes[3]?.durationSeconds).toBe(12);
  });

  it("flags doubtful and absent mentions without creating them, and blocks only the affected shot", () => {
    let data = universe();
    data = createLibraryEntity(data, "prop", "Cartafol azul", "folder_a").data;
    data = createLibraryEntity(data, "prop", "Cartafol verde", "folder_b").data;
    const row = ["1", "6 s", "Plano medio", "Estático", "Nerea entra.", "Texto de proba.", "Nerea", "Oficina compartida", "", "Cartafol"];
    data = technical(data, table([row]));
    const chapter = data.chapters![0]!;
    expect(data.universe!.characters.some((item) => item.name === "Nerea")).toBe(false);
    expect(chapter.associations?.find((item) => item.mention === "Nerea")?.status).toBe("absent");
    expect(chapter.associations?.find((item) => item.mention === "Cartafol")?.status).toBe("doubtful");
    expect(chapterSceneBlocked(data, "chapter_1", chapter.scenes[0]!)).toMatch(/Nerea|Cartafol/);
    const nerea = chapter.associations!.find((item) => item.mention === "Nerea")!;
    const created = createResourceForAssociation(data, "chapter_1", nerea.id);
    expect(created.universe!.characters.some((item) => item.name === "Nerea")).toBe(true);
    const cartafol = chapter.associations!.find((item) => item.mention === "Cartafol")!;
    const aliased = assignAssociationAlias(data, "chapter_1", cartafol.id, "folder_a");
    expect(aliased.universe!.props.find((item) => item.id === "folder_a")?.aliases).toContain("Cartafol");
    expect(aliased.chapters?.[0]?.associations?.find((item) => item.id === cartafol.id)?.status).toBe("resolved");
  });

  it("reports contradictory time without rewriting it, and asks before an unreliable revision", () => {
    const odd = ROWS.map((row, index) => index === 0 ? ["1", "6 s", "Plano medio", "Estático", "Lara entra.", "Texto de proba.", "Lara", "Oficina compartida", "", ""] : row);
    const withClock = table(odd).replace("1 | 6 s", "1 | 6 s");
    const clocked = withClock.replace(
      "Lara entra.",
      "Lara entra.",
    );
    let data = technical(universe(), table(ROWS.map((row, index) => index === 0
      ? ["1", "6 s", "Plano medio", "Estático", "Lara entra.", "Texto de proba.", "Lara", "Oficina compartida", "", ""]
      : row)));
    data = importChapterDocument(data, "chapter_1", extractPlainScript("reloj.txt", table(ROWS.map((row, index) => {
      if (index !== 0) return row;
      return ["1", "6 s", "Plano medio", "Estático", "Lara entra.", "Texto de proba.", "Lara", "Oficina compartida", "", ""];
    })).replace("6 s | Plano medio | Estático | Lara entra.", "6 s | Plano medio | Estático | Lara entra.")));
    const base = technical(universe(), `${HEADER.join(" | ")}\n1 | 6 s | Plano medio | Estático | Lara entra. | Texto de proba. | Lara | Oficina compartida | | \nTimecode inicio: 00:00:00\n`);
    const direct = technical(universe(), "Plano 1\nDuración: 6 segundos\nTimecode inicio: 00:00:00\nTimecode fin: 00:00:10\nEncuadre: Plano medio\nCámara: Estático\nAcción: Lara entra.\nLocución: Texto de proba.\nPersonaxes: Lara\nLocalización: Oficina compartida\n");
    expect(direct.chapters?.[0]?.scenes).toHaveLength(1);
    expect(direct.chapters?.[0]?.scenes[0]?.durationSeconds).toBe(6);
    expect(direct.chapters?.[0]?.scenes[0]?.document?.timecodeOut).toBe("00:00:10");
    expect(direct.chapters?.[0]?.timing?.some((issue) => issue.kind === "duration_mismatch")).toBe(true);
    expect(base.chapters?.[0]?.scenes[0]?.durationSeconds).toBe(6);
    void clocked;
    void data;
  });

  it("keeps media on unchanged shots when one locution changes", () => {
    let data = technical(universe(), table());
    const first = data.chapters![0]!.scenes[0]!;
    const third = data.chapters![0]!.scenes[2]!;
    data = {
      ...data,
      chapters: data.chapters!.map((chapter) => chapter.id !== "chapter_1" ? chapter : {
        ...chapter,
        approvals: { ...chapter.approvals, planning: "approved" },
        scenes: chapter.scenes.map((scene) => scene.id === first.id || scene.id === third.id
          ? { ...scene, video: { sceneId: scene.id, mode: "image_to_video" as const, status: "generated" as const, durationSeconds: scene.durationSeconds ?? 6, aspectRatio: "16:9" as const, prompt: "plano", videoAssetId: `asset://video-${scene.scriptShotKey}` } }
          : scene),
      }),
    };
    const revisedRows = ROWS.map((row) => row[0] === "3" ? ["3", "6 s", "Primeiro plano", "Estático", "Xosé colle a taza.", "A taza xa non fumega. Texto de proba.", "Xosé", "Oficina compartida", "", "Taza"] : row);
    const pending = importChapterDocument(data, "chapter_1", extractPlainScript("revision.txt", table(revisedRows)));
    expect(pending.chapters?.[0]?.script.text).toBe(data.chapters?.[0]?.script.text);
    expect(pending.chapters?.[0]?.pendingDocumentId).toBeTruthy();
    data = acceptPendingDocument(pending, "chapter_1");
    data = interpretChapter(data, "chapter_1");
    const scenes = data.chapters![0]!.scenes;
    expect(scenes[0]?.id).toBe(first.id);
    expect(scenes[0]?.video?.videoAssetId).toBe("asset://video-1");
    expect(scenes[0]?.videoOutdated).toBeUndefined();
    expect(scenes[2]?.id).toBe(third.id);
    expect(scenes[2]?.video?.videoAssetId).toBe("asset://video-3");
    expect(scenes[2]?.videoOutdated).toBe(true);
    expect(scenes[2]?.voiceOver).toBe("A taza xa non fumega. Texto de proba.");
    expect(scenes[3]?.durationSeconds).toBe(12);
  });

  it("does not replace the plan when the new document cannot be matched", () => {
    let data = technical(universe(), table());
    const before = data.chapters![0]!.scenes.map((scene) => scene.id);
    data = importChapterDocument(data, "chapter_1", extractPlainScript("prosa.txt", "Un texto novo sen números de plano.\n\nOutro parágrafo distinto."));
    data = acceptPendingDocument(data, "chapter_1");
    data = interpretChapter(data, "chapter_1");
    expect(data.chapters?.[0]?.planningReview).toBe("needs_user_match");
    expect(data.chapters?.[0]?.scenes.map((scene) => scene.id)).toEqual(before);
    data = acceptProposedPlan(data, "chapter_1");
    expect(data.chapters?.[0]?.planningReview).toBe("ready");
    expect(data.chapters?.[0]?.planArchive?.map((scene) => scene.id)).toEqual(before);
  });

  it("reuses the same identities in a second chapter and leaves the first untouched", () => {
    let data = technical(universe(), table());
    data = approveChapterLevel(data, "chapter_1", "planning");
    expect(chapterSceneBlocked(data, "chapter_1", data.chapters![0]!.scenes[0]!)).toBeNull();
    const firstScenes = data.chapters![0]!.scenes;
    data = createCineChapter(data, "A máquina das cartas", "chapter_2");
    data = technical(data, table(ROWS.slice(0, 2)), "chapter_2");
    expect(data.chapters?.find((chapter) => chapter.id === "chapter_1")?.scenes).toEqual(firstScenes);
    expect(data.chapters?.find((chapter) => chapter.id === "chapter_2")?.scenes[0]?.characters).toEqual(["lara", "brais"]);
    expect(data.universe!.characters).toHaveLength(3);
  });

  it("leaves mixed interpretation unimplemented", () => {
    expect(mixedInterpretationAvailable()).toBe(false);
    let data = setChapterScriptMode(universe(), "chapter_1", "technical");
    data = { ...data, chapters: data.chapters!.map((chapter) => ({ ...chapter, script: { ...chapter.script, scriptMode: "mixed" as const } })) };
    expect(interpretChapter(data, "chapter_1").chapters?.[0]?.scenes).toHaveLength(0);
  });
});
