"use client";

import React, { useRef } from "react";
import {
  CINE_COLOR_GRADING_LABELS,
  CINE_LIGHTING_STYLE_LABELS,
  CINE_MODE_LABELS,
  CINE_VISUAL_STYLE_LABELS,
  type CineAspectRatio,
  type CineColorGrading,
  type CineLightingStyle,
  type CineMode,
  type CineNodeData,
  type CineVisualStyle,
} from "../cine-types";
import { importDirectionReferences, updateUniverseVisualDirection } from "../cine-library";
import { ChoiceGrid, DirectionChoiceCard, TextArea, TextInput } from "./CineStudioChrome";

const ASPECTS: CineAspectRatio[] = ["16:9", "9:16", "1:1", "4:5", "2.39:1"];

async function readImageFiles(files: FileList | File[]): Promise<Array<{ assetId: string; name: string }>> {
  const images = [...files].filter((file) => file.type.startsWith("image/"));
  return Promise.all(images.map((file) => new Promise<{ assetId: string; name: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ assetId: String(reader.result || ""), name: file.name });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  })));
}

export function CineUniverseDirection({
  data,
  onChange,
}: {
  data: CineNodeData;
  onChange: (next: CineNodeData) => void;
}) {
  const direction = data.universe?.visualDirection ?? data.visualDirection;
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (patch: Parameters<typeof updateUniverseVisualDirection>[1]) => onChange(updateUniverseVisualDirection(data, patch));

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6" data-cine-universe-direction>
      <ChoiceGrid columns={8}>
        {(Object.keys(CINE_MODE_LABELS) as CineMode[]).map((mode) => (
          <DirectionChoiceCard
            key={mode}
            active={direction.mode === mode}
            icon={null}
            title={CINE_MODE_LABELS[mode]}
            shortLabel={CINE_MODE_LABELS[mode]}
            onClick={() => set({ mode })}
          />
        ))}
      </ChoiceGrid>
      <ChoiceGrid columns={5}>
        {ASPECTS.map((aspect) => (
          <DirectionChoiceCard key={aspect} active={direction.aspectRatio === aspect} icon={null} title={aspect} onClick={() => set({ aspectRatio: aspect })} />
        ))}
      </ChoiceGrid>
      <ChoiceGrid columns={4}>
        {(Object.keys(CINE_VISUAL_STYLE_LABELS) as CineVisualStyle[]).map((style) => (
          <DirectionChoiceCard
            key={style}
            active={direction.visualStyle === style}
            icon={null}
            title={CINE_VISUAL_STYLE_LABELS[style]}
            shortLabel={CINE_VISUAL_STYLE_LABELS[style]}
            onClick={() => set({ visualStyle: style })}
          />
        ))}
      </ChoiceGrid>
      <ChoiceGrid columns={5}>
        {(Object.keys(CINE_COLOR_GRADING_LABELS) as CineColorGrading[]).map((grading) => (
          <DirectionChoiceCard
            key={grading}
            active={direction.colorGrading === grading}
            icon={null}
            title={CINE_COLOR_GRADING_LABELS[grading]}
            shortLabel={CINE_COLOR_GRADING_LABELS[grading]}
            onClick={() => set({ colorGrading: grading })}
          />
        ))}
      </ChoiceGrid>
      <ChoiceGrid columns={3}>
        {(Object.keys(CINE_LIGHTING_STYLE_LABELS) as CineLightingStyle[]).map((lighting) => (
          <DirectionChoiceCard
            key={lighting}
            active={direction.lightingStyle === lighting}
            icon={null}
            title={CINE_LIGHTING_STYLE_LABELS[lighting]}
            onClick={() => set({ lightingStyle: lighting })}
          />
        ))}
      </ChoiceGrid>
      <label className="block">
        <span className="text-[9px] font-black uppercase tracking-[0.12em] text-white/35">Cámara</span>
        <TextInput
          aria-label="Cámara"
          defaultValue={direction.cameraStyle || ""}
          onBlur={(event) => set({ cameraStyle: event.target.value })}
        />
      </label>
      <label className="block">
        <span className="text-[9px] font-black uppercase tracking-[0.12em] text-white/35">Notas</span>
        <TextArea
          aria-label="Notas de dirección"
          defaultValue={direction.globalStylePrompt || ""}
          onBlur={(event) => set({ globalStylePrompt: event.target.value })}
        />
      </label>
      <div>
        <button
          type="button"
          className="text-[10px] font-black uppercase tracking-[0.1em] text-white/70 hover:text-white"
          onClick={() => fileRef.current?.click()}
        >
          Añadir referencias
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          aria-label="Referencias de dirección"
          onChange={(event) => {
            const files = event.target.files;
            if (!files?.length) return;
            void readImageFiles(files).then((images) => onChange(importDirectionReferences(data, images)));
            event.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
