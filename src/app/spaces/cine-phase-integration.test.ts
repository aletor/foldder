import { describe, expect, it, vi } from "vitest";
import { approveChapterLevel, createCineChapter } from "./cine-chapters";
import { lockLibraryEntity } from "./cine-library";
import { chooseCineSeriesProduction } from "./cine-series-setup";
import { extractPlainScript } from "./cine-script-extract";
import { importChapterDocument, interpretChapter, setChapterScriptMode } from "./cine-script";
import { applyStoryboardDirection, planChapterStoryboard, storyboardJobs } from "./cine-storyboard";
import { createEmptyCineNodeData, normalizeCineData, type CineNodeData } from "./cine-types";
import { acceptUniverseDirection, applyUniverseImport, proposeUniverseImport, type UniverseExtractImage } from "./cine-universe-import";
import { applyUniverseVision } from "./cine-universe-vision";

function series(): CineNodeData {
  return normalizeCineData(chooseCineSeriesProduction(createEmptyCineNodeData()));
}

function image(partial: Partial<UniverseExtractImage> & Pick<UniverseExtractImage, "page" | "index">): UniverseExtractImage {
  return { x: 10, y: 10, w: 180, h: 240, width: 800, height: 1000, assetId: `asset://${partial.page}-${partial.index}`, ...partial };
}

const HEADER = ["Plano", "Duración", "Encuadre", "Cámara", "Acción", "Locución", "Personaxes", "Localización", "Zona", "Atrezo"];
const ROWS = [
  ["1", "6 s", "Plano medio", "Estático", "Lara, sentada, revisa algo en la tableta. Levanta la vista hacia la izquierda, fuera de cuadro, sonríe y después mira a cámara.", "Hoxe incorpórase un compañeiro novo á oficina…", "Lara", "Oficina", "Puesto de Lara", "Tableta"],
  ["2", "6 s", "Plano general", "Estático", "Brais asoma detrás de una pila alta de carpetas. Sobre su cabeza aparecen, uno tras otro, tres interrogantes de plastilina.", "…e xa ten a cabeza chea de dúbidas.", "Brais", "Oficina", "Puesto de Brais", "Interrogantes"],
  ["3", "6 s", "Plano medio", "Estático", "Lara llega con su taza y apoya la otra mano en la mesa de Brais. Lara gira la cabeza hacia cámara. Los interrogantes siguen flotando sobre Brais.", "Son Lara. Tranquilo: no noso traballo, atender ben tamén é atender en galego.", "Lara, Brais", "Oficina", "Puesto de Brais", "Taza"],
  ["4", "12 s", "Plano general", "Panorámica", "Lara y Brais, de pie, mirando la pantalla. La cámara se desplaza hasta dejar la pantalla en el centro. Van apareciendo las seis normas. Con cada una, uno de sus interrogantes se desvanece.", "Establéceno a Constitución, o Estatuto de autonomía, a Carta europea das linguas, a Lei de normalización lingüística, a Lei de administración local e as ordenanzas.", "Lara, Brais", "Oficina", "Pantalla de pared", ""],
  ["5", "10 s", "Sobre el hombro", "Acercamiento", "De vuelta en el puesto de Lara. Lara gira la tableta hacia Brais. Acercamiento muy lento.", "Para as dúbidas ao escribir, hai fontes fiables: o dicionario da RAG, a Xunta e as universidades.", "Lara, Brais", "Oficina", "Puesto de Lara", "Tableta"],
  ["6", "8 s", "Plano medio", "Estático", "A Brais le aparece un último interrogante. Lara señala el teléfono; el interrogante se desinfla y desaparece.", "Que non o atopas? Pregunta ao servizo de normalización lingüística do teu concello ou da Deputación.", "Lara, Brais", "Oficina", "Puesto de Lara", "Teléfono"],
  ["7", "5 s", "Primeiro plano", "Estático", "Brais, ya sin interrogantes, sonríe aliviado y levanta el pulgar.", "E nesta serie ensinámosche as ferramentas, unha a unha.", "Brais", "Oficina", "Puesto de Brais", ""],
  ["8", "7 s", "Plano medio", "Estático", "Lara, de pie junto al ventanal, con luz cálida. Se gira hacia cámara y sonríe.", "Porque un bo servizo tamén fala galego. O galego, a miña lingua. Tamén a do meu servizo.", "Lara", "Oficina", "Ventanal", ""],
];

const reading = {
  characters: [
    {
      name: "Lara",
      appearance: "Figura de plastilina, cabello oscuro recogido.",
      wardrobe: "Blazer verde y camisa clara.",
      materials: "Plastilina con marcas de dedo.",
      views: [
        { image: 1, view: "front", confidence: "high" },
        { image: 2, view: "face", confidence: "high" },
        { image: 3, view: "profile", confidence: "high" },
      ],
    },
    {
      name: "Brais",
      appearance: "Figura de plastilina, pelo corto.",
      wardrobe: "Camisa mostaza.",
      views: [
        { image: 4, view: "front", confidence: "high" },
        { image: 5, view: "face", confidence: "high" },
        { image: 6, view: "wardrobe", confidence: "high" },
      ],
    },
    { name: "Xosé", appearance: "Figura de plastilina, barba, jersey.", views: [{ image: 7, view: "three_quarter", confidence: "high" }] },
  ],
  locations: [
    {
      name: "Oficina",
      setting: "interior" as const,
      description: "Mesas de madera y estanterías.",
      materials: "Madera clara y plastilina mate.",
      zones: ["Puesto de Lara", "Puesto de Brais", "Pantalla de pared", "Ventanal"],
      perspectives: [{ image: 9, zone: "Puesto de Lara" }],
      images: [8, 9],
      confidence: "high" as const,
    },
  ],
  props: [
    { name: "Taza", description: "Taza de plastilina, asa visible.", material: "Plastilina", images: [10], confidence: "high" as const },
    { name: "Tableta", description: "Tableta gris.", images: [11], confidence: "high" as const },
    { name: "Interrogantes", description: "Interrogantes de plastilina.", images: [12], confidence: "high" as const },
    { name: "Teléfono", description: "Teléfono de sobremesa.", images: [13], confidence: "high" as const },
  ],
  direction: {
    technique: "Animación artesanal en plastilina.",
    observable: "Las figuras muestran huellas de modelado.",
    textures: "Superficie blanda con marcas de dedo.",
    lighting: "Luz suave de estudio.",
    unverified: "No se ve si el movimiento es stop motion.",
  },
};

function artProposal() {
  const label = (text: string, x: number, y: number) => ({ text, x, y });
  return proposeUniverseImport(series(), {
    sourceName: "DIP_CO_CAP1.pdf",
    sourceKind: "pdf",
    pages: [
      { page: 3, labels: [label("Lara", 20, 40), label("Lara", 220, 40), label("Lara", 430, 40), label("Brais", 20, 320), label("Brais", 220, 320), label("Brais", 430, 320), label("Xosé", 20, 600)] },
      { page: 5, labels: [label("Interiores", 20, 20)] },
      { page: 6, labels: [label("Atrezo", 20, 20)] },
      { page: 7, labels: [label("Son Lara. Acompáñame no primeiro día de Brais por toda a oficina.", 20, 40)] },
    ],
    images: [
      image({ page: 3, index: 1, x: 10, y: 20 }),
      image({ page: 3, index: 2, x: 210, y: 20 }),
      image({ page: 3, index: 3, x: 420, y: 20 }),
      image({ page: 3, index: 4, x: 10, y: 300 }),
      image({ page: 3, index: 5, x: 210, y: 300 }),
      image({ page: 3, index: 6, x: 420, y: 300 }),
      image({ page: 3, index: 7, x: 10, y: 580 }),
      image({ page: 5, index: 8, x: 10, y: 80 }),
      image({ page: 5, index: 9, x: 220, y: 80 }),
      image({ page: 6, index: 10 }),
      image({ page: 6, index: 11, x: 220 }),
      image({ page: 6, index: 12, y: 280 }),
      image({ page: 6, index: 13, x: 220, y: 280 }),
      image({ page: 7, index: 14 }),
    ],
  }, "import_dip");
}

describe("phase 7 and 6B integration", () => {
  it("carries the approved Diputación universe into the storyboard without a paid call", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    let data = applyUniverseVision(artProposal(), "import_dip", reading);
    expect(data.universe?.visualDirection?.globalStylePrompt || "").not.toContain("plastilina");
    expect(data.chapters).toEqual([]);
    data = acceptUniverseDirection(data, "import_dip", true);
    data = applyUniverseImport(data, "import_dip");
    data = normalizeCineData(data);

    const lara = data.universe?.characters.find((item) => item.name === "Lara");
    const brais = data.universe?.characters.find((item) => item.name === "Brais");
    const office = data.universe?.locations.find((item) => item.name === "Oficina");
    expect(data.universe?.characters.map((item) => item.name).sort()).toEqual(["Brais", "Lara", "Xosé"]);
    expect(office?.type).toBe("interior");
    expect(office?.zones?.map((zone) => zone.name)).toEqual(["Puesto de Lara", "Puesto de Brais", "Pantalla de pared", "Ventanal"]);
    expect(office?.textures).toEqual(["Madera clara y plastilina mate."]);
    expect(lara?.wardrobe).toContain("Blazer verde");
    expect(lara?.references?.find((item) => item.role === "master")?.classification).toBe("cuerpo entero");
    expect(lara?.references?.some((item) => item.classification === "perfil")).toBe(true);
    expect(brais?.references?.some((item) => item.classification === "vestuario")).toBe(true);
    expect(data.chapters).toEqual([]);

    data = createCineChapter(data, "Primeiro día de Brais", "chapter_1");
    const script = `${HEADER.join(" | ")}\n${ROWS.map((row) => row.join(" | ")).join("\n")}`;
    data = setChapterScriptMode(data, "chapter_1", "technical");
    data = importChapterDocument(data, "chapter_1", extractPlainScript("primeiro-dia.txt", script));
    data = interpretChapter(data, "chapter_1");
    data = approveChapterLevel(data, "chapter_1", "planning");
    data = applyStoryboardDirection(data, "chapter_1");
    data = normalizeCineData(data);

    const shots = data.chapters?.[0]?.scenes ?? [];
    expect(shots).toHaveLength(8);
    expect(shots.map((item) => item.durationSeconds)).toEqual([6, 6, 6, 12, 10, 8, 5, 7]);
    expect(shots[0]?.voiceOver).toContain("Hoxe incorpórase");
    expect(shots[7]?.voiceOver).toContain("galego");
    expect(shots.some((item) => item.characters.includes(data.universe!.characters.find((card) => card.name === "Xosé")!.id))).toBe(false);
    expect(shots[2]?.continuity?.link).toBe("direct");
    expect(shots[7]?.continuity?.link).toBe("new_action");
    expect(shots[3]?.continuity?.doubts?.some((doubt) => doubt.includes("3") && doubt.includes("6"))).toBe(true);
    expect(shots[3]?.frames.controls).toHaveLength(1);
    expect(shots.every((item) => !item.frames.start?.imageAssetId && !item.frames.end?.imageAssetId && !item.frames.single?.imageAssetId)).toBe(true);

    const braisWide = shots[1]?.referencePlan?.find((pick) => pick.entityId === brais?.id);
    const braisClose = shots[6]?.referencePlan?.find((pick) => pick.entityId === brais?.id);
    expect(braisWide?.assetId).toBe("asset://3-4");
    expect(braisWide?.reason).toContain("Plano entero");
    expect(braisWide?.assetId).not.toBe("asset://3-6");
    expect(braisClose?.assetId).toBe("asset://3-5");
    expect(braisClose?.reason).toContain("rostro");
    expect(shots[0]?.referencePlan?.find((pick) => pick.entityKind === "location")?.assetId).toBe("asset://5-9");
    expect(shots[0]?.referencePlan?.find((pick) => pick.entityKind === "location")?.reason).toContain("Puesto de Lara");

    const plan = planChapterStoryboard(data, shots);
    expect(plan.shots[1]?.checks.some((check) => check.includes("Puesto de Brais"))).toBe(true);
    const profile = planChapterStoryboard(data, [{
      ...shots[0]!,
      id: "profile_probe",
      characters: [lara!.id],
      shot: { ...shots[0]!.shot, shotType: "medium", action: "Lara de perfil junto a la mesa." },
    }]);
    expect(profile.shots[0]?.references.find((pick) => pick.entityId === lara?.id)?.assetId).toBe("asset://3-3");

    const prompt = shots[0]?.frames.start?.prompt || "";
    expect(prompt).toContain("Blazer verde");
    expect(prompt).toContain("Figura de plastilina");
    expect(prompt).toContain("Interior or exterior: interior");
    expect(prompt).toContain("Puesto de Lara");
    expect(prompt).toContain("Madera clara y plastilina mate.");
    expect(prompt).toContain("marcas de dedo");
    expect(prompt).toContain("Tableta");
    expect(shots[2]?.frames.start?.prompt).toContain("Taza de plastilina");
    expect(storyboardJobs(shots, { kind: "pending" }).length).toBeGreaterThan(0);
    expect(fetchSpy).not.toHaveBeenCalled();

    const master = lara?.referenceImageAssetId;
    const pin = lara?.versions?.[0]?.id;
    const approvedFrameId = shots[0]?.frames.start?.id;
    data = {
      ...data,
      chapters: data.chapters?.map((chapter) => chapter.id === "chapter_1" ? {
        ...chapter,
        pinnedReferences: [{ entityId: lara!.id, entityKind: "character" as const, versionId: pin! }],
        scenes: chapter.scenes.map((scene, index) => index === 0 ? {
          ...scene,
          frames: {
            ...scene.frames,
            start: { ...scene.frames.start!, status: "approved" as const, imageAssetId: "asset://frame-1", approvedImageAssetId: "asset://frame-1" },
          },
        } : scene),
      } : chapter),
    };
    data = lockLibraryEntity(data, "character", lara!.id, true);
    data = proposeUniverseImport(data, {
      sourceName: "vistas.pdf",
      sourceKind: "pdf",
      pages: [
        { page: 1, labels: [{ text: "Lara", x: 20, y: 40 }] },
        { page: 2, labels: [{ text: "Interiores", x: 20, y: 20 }] },
      ],
      images: [image({ page: 1, index: 1 }), image({ page: 2, index: 2, assetId: "asset://office-extra" })],
    }, "import_extra");
    data = applyUniverseVision(data, "import_extra", {
      characters: [{ name: "Lara", appearance: "Abrigo nuevo que no debe sustituir la ficha.", views: [{ image: 1, view: "profile", confidence: "high" }] }],
      locations: [{
        name: "Oficina",
        setting: "interior",
        description: "Descripción nueva que no debe borrar la anterior.",
        materials: "Metal que no debe sustituir la madera.",
        zones: ["Puesto de Lara", "Puesto de Brais", "Pantalla de pared", "Ventanal", "Archivo lateral"],
        perspectives: [{ image: 2, zone: "Archivo lateral" }],
        images: [2],
        confidence: "high",
      }],
      props: [],
    });
    data = applyUniverseImport(data, "import_extra");
    const keptLara = data.universe?.characters.find((item) => item.id === lara?.id);
    const keptOffice = data.universe?.locations.find((item) => item.id === office?.id);
    const keptShot = data.chapters?.[0]?.scenes[0];
    expect(keptLara?.referenceImageAssetId).toBe(master);
    expect(keptLara?.appearance).toContain("Figura de plastilina");
    expect(keptLara?.appearance).not.toContain("Abrigo nuevo");
    expect(data.universe?.characters.filter((item) => item.name === "Lara")).toHaveLength(1);
    expect(data.chapters?.[0]?.pinnedReferences).toEqual([{ entityId: lara?.id, entityKind: "character", versionId: pin }]);
    expect(keptShot?.frames.start?.id).toBe(approvedFrameId);
    expect(keptShot?.frames.start?.status).toBe("approved");
    expect(keptShot?.frames.start?.approvedImageAssetId).toBe("asset://frame-1");
    expect(keptOffice?.description).toContain("Mesas de madera");
    expect(keptOffice?.textures).toEqual(["Madera clara y plastilina mate."]);
    expect(keptOffice?.zones?.map((zone) => zone.name)).toEqual(["Puesto de Lara", "Puesto de Brais", "Pantalla de pared", "Ventanal", "Archivo lateral"]);
    expect(keptOffice?.referenceImageAssetId).toBe(office?.referenceImageAssetId);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
