"use client";

import React, { useState } from "react";
import {
  CINE_CAMERA_MOVEMENT_LABELS,
  CINE_SHOT_LABELS,
  type CineBackground,
  type CineCharacter,
  type CineFrame,
  type CineScene,
} from "../cine-types";
import { getEffectiveCineFrameAsset } from "../cine-engine";

function srcOf(assetId?: string) {
  if (!assetId) return undefined;
  return /^(https?:|data:|blob:|\/)/.test(assetId) ? assetId : undefined;
}

function primary(scene: CineScene): CineFrame["role"] {
  return scene.framesMode === "start_end" ? "start" : "single";
}

export function CinematicStoryboard({
  scenes,
  characters,
  backgrounds,
  generatingTarget,
  message,
  onGenerate,
  onApprove,
  onEdit,
  onGeneratePending,
}: {
  scenes: CineScene[];
  characters: CineCharacter[];
  backgrounds: CineBackground[];
  generatingTarget: string | null;
  message: string;
  onGenerate: (scene: CineScene, role: CineFrame["role"]) => void;
  onApprove: (scene: CineScene, role: CineFrame["role"]) => void;
  onEdit: (scene: CineScene, role: CineFrame["role"]) => void;
  onGeneratePending: () => void;
}) {
  const [density, setDensity] = useState<"2" | "3" | "4" | "compact">("4");
  const [list, setList] = useState(false);
  const [selected, setSelected] = useState("");
  const [prompt, setPrompt] = useState(false);
  const scene = scenes.find((item) => item.id === selected);
  const role = scene ? primary(scene) : "single";
  const frame = scene?.frames[role];
  const image = srcOf(getEffectiveCineFrameAsset(frame));
  const people = scene?.characters.map((id) => characters.find((item) => item.id === id)?.name).filter(Boolean).join(", ") || "—";
  const place = backgrounds.find((item) => item.id === scene?.backgroundId)?.name || "—";

  if (!scenes.length) {
    return <p className="note">Todavía no hay planos. Interpreta el guion para construir el storyboard.</p>;
  }

  return (
    <div>
      <div className="head">
        <div className="filters">
          <button type="button" aria-current={!list ? "page" : undefined} onClick={() => setList(false)}>Galería</button>
          <button type="button" aria-current={list ? "page" : undefined} onClick={() => setList(true)}>Lista técnica</button>
          {(["2", "3", "4", "compact"] as const).map((item) => (
            <button key={item} type="button" aria-current={density === item ? "page" : undefined} onClick={() => { setDensity(item); setList(false); }}>{item === "compact" ? "Compacta" : item}</button>
          ))}
        </div>
        <button type="button" className="primary" disabled={Boolean(generatingTarget)} onClick={onGeneratePending}>Generar imágenes pendientes</button>
      </div>
      {message ? <p className="note">{message}</p> : null}
      {list ? (
        <table className="plan">
          <tbody>
            {scenes.map((item) => (
              <tr key={item.id}><td>{item.order}</td><td>{item.durationSeconds ?? item.shot.durationSeconds ?? "—"} s</td><td>{item.title}</td><td>{item.shot.action || item.visualSummary}</td></tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className={`board d-${density}`}>
          {scenes.map((item) => {
            const shotRole = primary(item);
            const shotImage = srcOf(getEffectiveCineFrameAsset(item.frames[shotRole]));
            const endImage = item.framesMode === "start_end" ? srcOf(getEffectiveCineFrameAsset(item.frames.end)) : undefined;
            return (
              <button type="button" key={item.id} className={scene?.id === item.id ? "frame on" : "frame"} onClick={() => setSelected(item.id)}>
                {shotImage ? <img src={shotImage} alt="" /> : <span className="missing">Sin fotograma</span>}
                {endImage ? <span className="note">Final disponible</span> : null}
                <span className="meta"><b>{item.order}</b><em>{item.durationSeconds ?? item.shot.durationSeconds ?? "—"} s · {item.frames[shotRole]?.imageAssetId ? "Referencia" : "Pendiente"}</em><strong>{item.title}</strong></span>
              </button>
            );
          })}
        </div>
      )}
      {scene ? (
        <aside className="inspector" style={{ position: "fixed", top: 50, right: 0, bottom: 0, zIndex: 2 }}>
          <h2>Plano {scene.order}</h2>
          {image ? <img src={image} alt="" style={{ width: "100%", aspectRatio: "16/9", objectFit: "contain", background: "#000" }} /> : <p className="note">Sin fotograma</p>}
          {scene.framesMode === "start_end" ? <p className="note">Fotograma inicial y final identificados.</p> : null}
          <dl>
            <div><dt>Acción</dt><dd>{scene.shot.action || scene.visualSummary || "—"}</dd></div>
            <div><dt>Encuadre</dt><dd>{CINE_SHOT_LABELS[scene.shot.shotType]}</dd></div>
            <div><dt>Cámara</dt><dd>{CINE_CAMERA_MOVEMENT_LABELS[scene.shot.cameraMovementType ?? "none"]}</dd></div>
            <div><dt>Personajes</dt><dd>{people}</dd></div>
            <div><dt>Localización</dt><dd>{place}</dd></div>
            <div><dt>Locución</dt><dd>{scene.voiceOver || "—"}</dd></div>
          </dl>
          <button type="button" className="primary" disabled={Boolean(generatingTarget)} onClick={() => image ? onApprove(scene, role) : onGenerate(scene, role)}>
            {generatingTarget ? "Generando" : image ? "Aprobar fotograma" : "Generar fotograma"}
          </button>
          {image ? <button type="button" className="ghost" onClick={() => onGenerate(scene, role)}>Regenerar</button> : null}
          {image ? <button type="button" className="ghost" onClick={() => onEdit(scene, role)}>Editar</button> : null}
          <button type="button" className="fold" aria-expanded={prompt} onClick={() => setPrompt((value) => !value)}>Prompt y parámetros</button>
          {prompt ? <p className="note">{frame?.prompt || "El prompt se prepara al generar."}</p> : null}
        </aside>
      ) : null}
    </div>
  );
}

export function CinematicVideo({
  scenes,
  generatingTarget,
  message,
  onGenerate,
  onPrepare,
}: {
  scenes: CineScene[];
  generatingTarget: string | null;
  message: string;
  onGenerate: (scene: CineScene) => void;
  onPrepare: (scene: CineScene) => void;
}) {
  const [selected, setSelected] = useState(scenes[0]?.id ?? "");
  const scene = scenes.find((item) => item.id === selected) ?? scenes[0];
  const videoSrc = scene?.video?.videoAssetId && /^(https?:|data:|blob:|\/)/.test(scene.video.videoAssetId) ? scene.video.videoAssetId : undefined;
  const still = scene ? srcOf(getEffectiveCineFrameAsset(scene.frames[primary(scene)])) : undefined;
  if (!scenes.length) return <p className="note">Todavía no hay planos de vídeo.</p>;
  return (
    <div>
      <div className="head">
        <p className="note">Cada toma corresponde a su plano. La aprobación del capítulo está en el menú del capítulo.</p>
        <button type="button" className="primary" disabled={Boolean(generatingTarget)} onClick={() => scenes.forEach((item) => { if (!item.video?.videoAssetId) onPrepare(item); })}>Preparar vídeos pendientes</button>
      </div>
      {message ? <p className="note">{message}</p> : null}
      <div className="board d-4">
        {scenes.map((item) => {
          const role = primary(item);
          const image = srcOf(getEffectiveCineFrameAsset(item.frames[role]));
          const hasVideo = Boolean(item.video?.videoAssetId || item.video?.generatedVideoAssetId);
          return (
            <button type="button" key={item.id} className={scene?.id === item.id ? "frame on" : "frame"} onClick={() => setSelected(item.id)}>
              {image ? <img src={image} alt="" /> : <span className="missing">Sin vídeo</span>}
              <span className="meta"><b>{item.order}</b><em>{item.video?.durationSeconds ?? item.durationSeconds ?? "—"} s · {hasVideo ? item.video?.status || "generado" : "Sin vídeo"}</em><strong>{item.title}</strong></span>
            </button>
          );
        })}
      </div>
      {scene ? (
        <aside className="inspector" style={{ position: "fixed", top: 50, right: 0, bottom: 0, zIndex: 2 }}>
          <h2>Plano {scene.order}</h2>
          <div className="thumbs">
            <figure>{still ? <img src={still} alt="" /> : <span className="missing">Referencia</span>}<figcaption>Fotograma</figcaption></figure>
            <figure>{videoSrc ? <video src={videoSrc} controls poster={still} /> : <span className="missing">Sin toma</span>}<figcaption>Toma</figcaption></figure>
          </div>
          <p className="note">{scene.video?.status || "Sin vídeo"}{scene.video?.approvedVideoAssetId ? " · versión aprobada" : ""}</p>
          <button type="button" className="primary" disabled={Boolean(generatingTarget) || Boolean(scene.video?.missingFrames?.length)} onClick={() => onGenerate(scene)}>
            {scene.video?.videoAssetId ? "Regenerar vídeo" : "Generar vídeo"}
          </button>
          <button type="button" className="ghost" onClick={() => onPrepare(scene)}>Preparar toma</button>
        </aside>
      ) : null}
    </div>
  );
}
