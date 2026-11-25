"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CineProductionChoice } from "../../spaces/cine/CineProductionChoice";
import { CineSeriesStudio } from "../../spaces/cine/CineSeriesStudio";
import { createCineChapter } from "../../spaces/cine-chapters";
import { chooseCineSeriesProduction } from "../../spaces/cine-series-setup";
import { createEmptyCineNodeData, normalizeCineData, type CineNodeData } from "../../spaces/cine-types";

function emptySeries(): CineNodeData {
  return normalizeCineData(chooseCineSeriesProduction(createEmptyCineNodeData()));
}

function filledSeries(): CineNodeData {
  let data = chooseCineSeriesProduction(createEmptyCineNodeData());
  data = {
    ...data,
    seriesTitle: "Oficina de plastilina",
    seriesDescription: "Primer día de Brais en la oficina compartida.",
    coverAssetId: "/cine-ux-prototype/cover.jpg",
  };
  data = createCineChapter(data, "Primeiro día de Brais");
  data = createCineChapter(data, "A máquina das cartas");
  data = createCineChapter(data, "O arquivo");
  const stills = ["/cine-ux-prototype/still-cafe.jpg", "/cine-ux-prototype/loc-oficina.jpg", ""];
  data = {
    ...data,
    universe: data.universe ? {
      ...data.universe,
      characters: ["Lara", "Brais", "Xosé"].map((name) => ({
        id: name.toLowerCase(),
        name,
        role: "protagonist" as const,
        description: "",
        visualPrompt: name,
        lockedTraits: [],
      })),
      locations: ["Oficina", "Arquivo", "Cafetería", "Biblioteca"].map((name) => ({
        id: name.toLowerCase(),
        name,
        type: "interior" as const,
        description: "",
        visualPrompt: name,
      })),
    } : data.universe,
    chapters: (data.chapters ?? []).map((chapter, index) => ({
      ...chapter,
      status: stills[index] ? "frames_ready" as const : "empty" as const,
      script: stills[index]
        ? { ...chapter.script, text: chapter.title, scriptMode: "technical" as const }
        : chapter.script,
      approvals: stills[index] ? { planning: "approved" as const } : {},
      scenes: stills[index] ? [{
        id: `shot_${index + 1}`,
        order: 1,
        title: chapter.title,
        sourceText: chapter.title,
        visualSummary: chapter.title,
        durationSeconds: 60,
        characters: [],
        shot: { shotType: "medium" as const, action: chapter.title, durationSeconds: 60 },
        framesMode: "single" as const,
        status: "frame_generated" as const,
        frames: {
          single: {
            id: `frame_${index + 1}`,
            role: "single" as const,
            prompt: chapter.title,
            status: "generated" as const,
            imageAssetId: stills[index],
          },
        },
      }] : [],
    })),
  };
  return normalizeCineData(data);
}

function Shell() {
  const view = useSearchParams().get("view") || "home";
  const [emptyData, setEmptyData] = useState(emptySeries);
  const [homeData, setHomeData] = useState(filledSeries);
  if (view === "choice") {
    return <CineProductionChoice onIndividual={() => undefined} onSeries={() => undefined} onCancel={() => undefined} />;
  }
  if (view === "empty") {
    return <CineSeriesStudio data={emptyData} onChange={setEmptyData} onClose={() => undefined} />;
  }
  return <CineSeriesStudio data={homeData} onChange={setHomeData} onClose={() => undefined} />;
}

export default function CineShellValidationPage() {
  return (
    <Suspense fallback={null}>
      <Shell />
    </Suspense>
  );
}
