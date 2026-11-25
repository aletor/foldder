"use client";

import React from "react";
import { useSearchParams } from "next/navigation";
import { CinematicStoryboard } from "../../spaces/cine/CinematicProduction";
import "../../spaces/cine/cine-cinematic.css";
import type { CineBackground, CineCharacter, CineScene } from "../../spaces/cine-types";

const face = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80'%3E%3Crect fill='%23333' width='80' height='80'/%3E%3Ccircle cx='40' cy='34' r='16' fill='%23c4a574'/%3E%3C/svg%3E";
const room = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='180'%3E%3Crect fill='%23221c16' width='320' height='180'/%3E%3Crect x='24' y='90' width='120' height='50' fill='%236b5344'/%3E%3C/svg%3E";
const frame = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='360'%3E%3Crect fill='%23181412' width='640' height='360'/%3E%3Ccircle cx='280' cy='160' r='48' fill='%23c4a574'/%3E%3C/svg%3E";

const characters: CineCharacter[] = [
  { id: "lara", name: "Lara", role: "protagonist", description: "Figura", visualPrompt: "Figura", lockedTraits: [], referenceImageAssetId: face, references: [], versions: [] },
  { id: "brais", name: "Brais", role: "protagonist", description: "Figura", visualPrompt: "Figura", lockedTraits: [], referenceImageAssetId: face, references: [], versions: [] },
];

const backgrounds: CineBackground[] = [
  { id: "office", name: "Oficina", type: "interior", description: "Interior de la oficina", visualPrompt: "oficina", referenceImageAssetId: room, references: [], versions: [], zones: [{ id: "a", name: "Puesto de Lara" }, { id: "b", name: "Puesto de Brais" }] },
  { id: "plaza", name: "AI_Space_Output_1794761403592", type: "interior", description: "Plaza exterior", visualPrompt: "plaza", referenceImageAssetId: room, references: [], versions: [] },
  { id: "cafe", name: "Cafetería", type: "exterior", description: "Interior de cafetería", visualPrompt: "cafetería", referenceImageAssetId: room, references: [], versions: [] },
];

const titles = ["Lara en su puesto", "Las dudas de Brais", "Lara se acerca a Brais", "Las seis normas", "Consulta de fuentes", "El teléfono", "Brais aliviado", "Cierre junto al ventanal"];
const people = [["lara"], ["brais"], ["lara", "brais"], ["lara", "brais"], ["lara", "brais"], ["lara", "brais"], ["brais"], ["lara"]];
const durations = [6, 6, 6, 12, 10, 8, 5, 7];

const scenes: CineScene[] = titles.map((title, index) => ({
  id: `shot_${index + 1}`,
  order: index + 1,
  title,
  sourceText: title,
  visualSummary: title,
  durationSeconds: durations[index],
  characters: people[index]!,
  backgroundId: index === 1 ? undefined : "office",
  shot: { shotType: index === 1 ? "wide" : "medium", action: title, durationSeconds: durations[index] },
  framesMode: "single",
  frames: index === 0 ? { single: { id: "f1", role: "single", prompt: "Lara", status: "generated", imageAssetId: frame } } : index === 6 ? { single: { id: "f7", role: "single", prompt: "Brais", status: "approved", imageAssetId: frame, versions: [{ id: "v1", assetId: frame, source: "import", createdAt: "2026-11-25T00:00:00.000Z" }] } } : {},
  document: { locationZone: index === 1 ? "Puesto de Brais" : "Puesto de Lara" },
  status: "draft",
}));

export default function CineBoardLayoutPage() {
  const params = useSearchParams();
  const shot = params.get("shot") || undefined;
  const picker = params.get("picker");
  return (
    <div className="cine-ux">
      <header className="top"><span className="mark">Cine</span><span className="note">Validación de maquetación. No es la sesión de producción.</span></header>
      <main className="stage" style={{ padding: 16 }}>
        <CinematicStoryboard
          scenes={scenes}
          characters={characters}
          backgrounds={backgrounds}
          generatingTarget={null}
          message=""
          direction={{ mode: "short_film", aspectRatio: "16:9", realismLevel: "realistic", visualStyle: "naturalistic_realistic", colorGrading: "film_emulation_kodak_fuji", lightingStyle: "normal", globalStylePrompt: "La dirección es la de las referencias visuales aprobadas.", tone: "", pacing: "", colorPalette: [], cameraStyle: "", useBrain: false, visualCapsuleIds: [] }}
          onGenerate={() => undefined}
          onApprove={() => undefined}
          onEdit={() => undefined}
          onGeneratePending={() => undefined}
          onPrepare={() => undefined}
          props={[{ id: "tablet", name: "Tableta", description: "Tableta", visualPrompt: "tableta", referenceImageAssetId: room }]}
          startOn={shot}
          startPicker={picker === "place" || picker === "character" || picker === "prop" ? picker : undefined}
          startExceptions={params.get("incidents") === "1"}
        />
      </main>
    </div>
  );
}
