"use client";

import React, { useEffect, useState } from "react";
import type { CineMotionBeat, CineScene } from "../cine-types";
import { confirmMotion, motionIssues, motionStatus, proposeMotion, videoDirectionBrief } from "../cine-motion";
import { CineIconButton } from "./CineDesign";

function clock(seconds: number): string {
  return `00:${String(Math.max(0, Math.floor(seconds))).padStart(2, "0")}`;
}

export function CineMotionPanel({
  scene,
  onChange,
}: {
  scene: CineScene;
  onChange: (sceneId: string, motion: CineScene["motion"]) => void;
}) {
  const duration = Math.max(1, scene.durationSeconds ?? scene.shot.durationSeconds ?? 1);
  const status = motionStatus(scene);
  const motion = scene.motion;
  const [instruction, setInstruction] = useState(motion?.instruction || "");
  const [playing, setPlaying] = useState(false);
  const [cursor, setCursor] = useState(0);
  useEffect(() => { setInstruction(scene.motion?.instruction || ""); }, [scene.id, scene.motion?.instruction]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setCursor((value) => (value + 0.2 >= duration ? 0 : Math.round((value + 0.2) * 10) / 10)), 200);
    return () => window.clearInterval(timer);
  }, [duration, playing]);

  const write = (next: NonNullable<CineScene["motion"]>) => onChange(scene.id, next);
  const prepare = () => write(proposeMotion(scene));
  const confirm = () => write(confirmMotion({ ...scene, motion: scene.motion ?? proposeMotion(scene) }));
  const moveBeat = (beat: CineMotionBeat, delta: number) => {
    if (!motion) return;
    const at = Math.max(0, Math.min(duration - 0.5, Math.round((beat.at + delta) * 10) / 10));
    write({ ...motion, status: "prepared", beats: motion.beats.map((item) => item.id === beat.id ? { ...item, at } : item) });
  };

  const active = motion?.beats.find((beat) => cursor >= beat.at && cursor < beat.at + beat.duration) ?? motion?.beats[0];
  const issues = motionIssues(scene);

  return (
    <section className="cine-motion" aria-label="Dirección de movimiento">
      <div className="cine-motion-head">
        <p className="kicker">Movimiento · {status === "pending" ? "Pendiente" : status === "prepared" ? "Preparada" : status === "confirmed" ? "Confirmada" : status === "outdated" ? "Desactualizada" : "Revisión"}</p>
        <CineIconButton label={playing ? "Detener previsualización" : "Previsualizar momentos"} pressed={playing} onClick={() => setPlaying((value) => !value)}>▶</CineIconButton>
      </div>
      <div className="cine-motion-track" aria-hidden>
        <i style={{ left: `${(cursor / duration) * 100}%` }} />
        {(motion?.beats ?? []).map((beat) => (
          <button
            type="button"
            key={beat.id}
            className={active?.id === beat.id ? "on" : ""}
            style={{ left: `${(beat.at / duration) * 100}%`, width: `${Math.max(8, (beat.duration / duration) * 100)}%` }}
            onClick={() => setCursor(beat.at)}
          >
            <b>{clock(beat.at)}</b>
            <span>{beat.action}</span>
          </button>
        ))}
      </div>
      {active ? (
        <div className="cine-motion-edit">
          <p className="note">{clock(active.at)}–{clock(active.at + active.duration)}</p>
          <div className="cine-empty-secondary">
            <button type="button" className="text-btn" onClick={() => moveBeat(active, -0.5)}>Adelantar</button>
            <button type="button" className="text-btn" onClick={() => moveBeat(active, 0.5)}>Retrasar</button>
          </div>
        </div>
      ) : <p className="note">Sin momentos. Preparar movimiento los propone desde el guion.</p>}
      <textarea
        className="cine-textarea"
        aria-label="Instrucción de movimiento"
        placeholder="Cómo evoluciona la toma, en una frase."
        value={instruction}
        onChange={(event) => setInstruction(event.target.value)}
        onBlur={() => {
          const base = motion ?? proposeMotion(scene);
          if (instruction !== base.instruction) write({ ...base, instruction, status: "prepared" });
        }}
      />
      {issues.map((issue) => <p key={issue} className="note">{issue}</p>)}
      {motion?.adaptations.map((item) => <p key={item} className="note">{item}</p>)}
      {motion ? <p className="note">{motion.providerNote}</p> : null}
      <div className="cine-cover-actions">
        {status === "pending" || status === "outdated" ? <button type="button" className="primary" onClick={prepare}>Preparar movimiento</button> : null}
        {status === "prepared" || status === "review" ? <button type="button" className="primary" onClick={confirm}>Confirmar dirección</button> : null}
      </div>
      {motion?.status === "confirmed" ? <details className="advanced"><summary>Instrucción para vídeo</summary><pre className="note">{videoDirectionBrief(scene)}</pre></details> : null}
    </section>
  );
}
