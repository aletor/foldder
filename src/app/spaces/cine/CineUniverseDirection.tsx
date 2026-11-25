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
import { importDirectionReferences, libraryMaster, updateUniverseVisualDirection } from "../cine-library";
import { acceptUniverseDirection } from "../cine-universe-import";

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
    <div data-cine-universe-direction>
      <div className="head">
        <h1>Dirección artística</h1>
        <button type="button" className="primary" onClick={() => fileRef.current?.click()}>Añadir referencias</button>
      </div>
      <div className="mood">
        {(data.universe?.lookRefs ?? []).slice(0, 6).map((look) => {
          const image = libraryMaster(look).assetId;
          const visible = image && /^(https?:|data:|blob:|\/)/.test(image) ? image : undefined;
          return (
            <figure key={look.id}>
              {visible ? <img src={visible} alt="" /> : <span className="missing">Sin imagen</span>}
              <figcaption>{look.name}</figcaption>
            </figure>
          );
        })}
      </div>
      {!(data.universe?.lookRefs ?? []).length ? <p className="note">Añade imágenes o describe la estética. Los selectores técnicos no son la dirección aprobada.</p> : null}
      <label className="block">Descripción artística
        <textarea
          aria-label="Descripción artística"
          placeholder="Materiales, técnica, luz y color. Si está vacía, no viene del documento."
          defaultValue={direction.globalStylePrompt || ""}
          key={direction.globalStylePrompt || "empty-direction"}
          onBlur={(event) => {
            const text = event.target.value;
            const illustrated = /plastilin|stop[- ]?motion|animaci|ilustrac/i.test(text);
            set({
              globalStylePrompt: text,
              ...(illustrated && direction.visualStyle === "naturalistic_realistic" ? { visualStyle: "animation_cartoon" as CineVisualStyle } : {}),
              ...(illustrated && direction.colorGrading === "film_emulation_kodak_fuji" ? { colorGrading: "low_contrast_fade_matte" as CineColorGrading } : {}),
            });
          }}
          className="lead"
          style={{ width: "100%", minHeight: 72, background: "#111", border: "1px solid #252525", padding: 8, resize: "vertical" }}
        />
      </label>
      {direction.globalStylePrompt ? <p className="kicker">Dirección aceptada</p> : <p className="kicker">Valores iniciales</p>}
      {!direction.globalStylePrompt ? <p className="note">Naturalista / Realista y Film Emulation son el punto de partida. No proceden del análisis.</p> : null}
      {(data.universe?.importProposals ?? []).filter((proposal) => proposal.directionPrompt && !proposal.directionAccepted).map((proposal) => (
        <div key={proposal.id}>
          <p className="kicker">Propuesta de IA</p>
          <p>{proposal.directionPrompt}</p>
          {direction.globalStylePrompt ? <p className="note">Hay una dirección aceptada. Esta propuesta no la sustituye.</p> : (
            <button type="button" className="primary" onClick={() => {
              const text = proposal.directionPrompt || "";
              const illustrated = /plastilin|stop[- ]?motion|animaci|ilustrac/i.test(text);
              onChange(updateUniverseVisualDirection(acceptUniverseDirection(data, proposal.id, true), {
                globalStylePrompt: text,
                ...(illustrated && direction.visualStyle === "naturalistic_realistic" ? { visualStyle: "animation_cartoon" as CineVisualStyle } : {}),
                ...(illustrated && direction.colorGrading === "film_emulation_kodak_fuji" ? { colorGrading: "low_contrast_fade_matte" as CineColorGrading } : {}),
              }));
            }}>Usar esta dirección</button>
          )}
        </div>
      ))}
      <details className="advanced">
        <summary>Configuración avanzada</summary>
        <div className="controls">
          <label>Estética
            <select aria-label="Estilo" value={direction.visualStyle} onChange={(event) => set({ visualStyle: event.target.value as CineVisualStyle })}>
              {(Object.keys(CINE_VISUAL_STYLE_LABELS) as CineVisualStyle[]).map((style) => <option key={style} value={style}>{CINE_VISUAL_STYLE_LABELS[style]}</option>)}
            </select>
          </label>
          <label>Formato
            <select aria-label="Formato" value={direction.aspectRatio} onChange={(event) => set({ aspectRatio: event.target.value as CineAspectRatio })}>
              {ASPECTS.map((aspect) => <option key={aspect}>{aspect}</option>)}
            </select>
          </label>
          <label>Iluminación
            <select aria-label="Luz" value={direction.lightingStyle} onChange={(event) => set({ lightingStyle: event.target.value as CineLightingStyle })}>
              {(Object.keys(CINE_LIGHTING_STYLE_LABELS) as CineLightingStyle[]).map((lighting) => <option key={lighting} value={lighting}>{CINE_LIGHTING_STYLE_LABELS[lighting]}</option>)}
            </select>
          </label>
          <label>Color
            <select aria-label="Color" value={direction.colorGrading} onChange={(event) => set({ colorGrading: event.target.value as CineColorGrading })}>
              {(Object.keys(CINE_COLOR_GRADING_LABELS) as CineColorGrading[]).map((grading) => <option key={grading} value={grading}>{CINE_COLOR_GRADING_LABELS[grading]}</option>)}
            </select>
          </label>
          <label>Cámara
            <input aria-label="Cámara" defaultValue={direction.cameraStyle || ""} onBlur={(event) => set({ cameraStyle: event.target.value })} style={{ height: 32, background: "#111", border: "1px solid #252525", padding: "0 8px" }} />
          </label>
          <label>Modo
            <select aria-label="Modo" value={direction.mode} onChange={(event) => set({ mode: event.target.value as CineMode })}>
              {(Object.keys(CINE_MODE_LABELS) as CineMode[]).map((mode) => <option key={mode} value={mode}>{CINE_MODE_LABELS[mode]}</option>)}
            </select>
          </label>
        </div>
      </details>
      <input ref={fileRef} type="file" accept="image/*" multiple className="is-hidden" aria-label="Referencias de dirección" onChange={(event) => {
        const files = event.target.files;
        if (!files?.length) return;
        void readImageFiles(files).then((images) => onChange(importDirectionReferences(data, images)));
        event.target.value = "";
      }} />
    </div>
  );
}
