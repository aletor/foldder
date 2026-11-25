"use client";

import React, { useMemo, useState } from "react";
import {
  CINE_CAMERA_MOVEMENT_LABELS,
  CINE_SHOT_LABELS,
  type CineBackground,
  type CineCharacter,
  type CineFrame,
  type CineLookRef,
  type CineNodeData,
  type CineProp,
  type CineScene,
  type CineVisualDirection,
} from "../cine-types";
import { getEffectiveCineFrameAsset } from "../cine-engine";
import { assembleCineFrameRequest } from "../cine-frame-request";
import { planChapterStoryboard, shotReadyForVideo, storyboardCostLabel, storyboardExportShots, storyboardJobs, type StoryboardJob } from "../cine-storyboard";
import { storyboardPdf, storyboardZip } from "../cine-storyboard-export";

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
  onPrepare,
  onRunJobs,
  onPause,
  onCorrect,
  onToggleReference,
  onSaveReference,
  onApproveMany,
  onArchive,
  onReplace,
  onReassignComposition,
  direction,
  looks = [],
  onConfirmDirection,
  onAssignLocation,
  props = [],
  reusable = [],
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
  onPrepare?: () => void;
  onRunJobs?: (jobs: StoryboardJob[]) => void;
  onPause?: () => void;
  onCorrect?: (scene: CineScene, role: CineFrame["role"], instruction: string, controlIndex?: number) => void;
  onToggleReference?: (sceneId: string, entityId: string) => void;
  onSaveReference?: (scene: CineScene, role: CineFrame["role"]) => void;
  onApproveMany?: (sceneIds: string[]) => void;
  onArchive?: (sceneIds: string[]) => void;
  onReplace?: (scene: CineScene, role: CineFrame["role"], assetId: string) => void;
  onReassignComposition?: (sceneId: string, targetId: string) => void;
  direction?: CineVisualDirection;
  looks?: CineLookRef[];
  onConfirmDirection?: () => void;
  onAssignLocation?: (sceneId: string, locationId: string) => void;
  props?: CineProp[];
  reusable?: NonNullable<CineNodeData["universe"]>["reusableReferences"];
}) {
  const [density, setDensity] = useState<"2" | "3" | "4" | "compact">("4");
  const [list, setList] = useState(false);
  const [selected, setSelected] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [prompt, setPrompt] = useState(false);
  const [briefing, setBriefing] = useState(false);
  const [correction, setCorrection] = useState("");
  const [selectionNote, setSelectionNote] = useState("");
  const [zoom, setZoom] = useState<string | null>(null);
  const [frameRole, setFrameRole] = useState<CineFrame["role"]>("single");
  const [controlIndex, setControlIndex] = useState<number | undefined>(undefined);
  const visible = scenes.filter((item) => !item.archived);
  const archived = scenes.filter((item) => item.archived);
  const plan = useMemo(() => planChapterStoryboard({
    characters,
    backgrounds,
    scenes: visible,
    universe: { characters: [], locations: [], props, voices: [], lookRefs: [], reusableReferences: reusable },
  } as unknown as CineNodeData), [backgrounds, characters, props, reusable, visible]);
  const scene = visible.find((item) => item.id === selected) ?? visible.find((item) => item.id === scenes.find((entry) => entry.id === selected)?.id);
  const role = scene ? (scene.framesMode === "start_end" ? frameRole === "single" ? "start" : frameRole : "single") : "single";
  const frame = controlIndex != null ? scene?.frames.controls?.[controlIndex] : scene?.frames[role];
  const image = srcOf(getEffectiveCineFrameAsset(frame));
  const people = scene?.characters.map((id) => characters.find((item) => item.id === id)?.name).filter(Boolean).join(", ") || "—";
  const place = backgrounds.find((item) => item.id === scene?.backgroundId)?.name || "—";
  const shotPlan = plan.shots.find((item) => item.sceneId === scene?.id);
  const index = scene ? visible.findIndex((item) => item.id === scene.id) : -1;
  const run = (jobs: StoryboardJob[]) => (onRunJobs ? onRunJobs(jobs) : onGeneratePending());
  const scheme = srcOf(scene?.compositionPanel?.assetId);
  const frameRequest = scene && direction ? assembleCineFrameRequest({
    characters,
    backgrounds,
    scenes: visible,
    visualDirection: direction,
    universe: { characters, locations: backgrounds, props, voices: [], lookRefs: looks, reusableReferences: reusable },
  } as unknown as CineNodeData, scene, role) : null;
  const approvePicked = () => {
    const chosen = visible.filter((item) => picked.includes(item.id));
    const ready = chosen.filter((item) => srcOf(getEffectiveCineFrameAsset(item.frames[primary(item)])));
    const skipped = chosen.length - ready.length;
    if (onApproveMany) onApproveMany(ready.map((item) => item.id));
    else ready.forEach((item) => onApprove(item, primary(item)));
    setSelectionNote(skipped ? `${skipped} planos no tienen fotograma y no se han aprobado.` : ready.length ? "Fotogramas aprobados." : "No hay planos seleccionados con fotograma.");
  };
  const download = async (kind: "compact" | "detailed" | "zip") => {
    const shots = storyboardExportShots(visible.filter((item) => !picked.length || picked.includes(item.id)), { framing: CINE_SHOT_LABELS, camera: CINE_CAMERA_MOVEMENT_LABELS });
    if (kind === "zip") {
      const blob = await storyboardZip(shots, []);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "storyboard.zip";
      link.click();
      URL.revokeObjectURL(url);
      return;
    }
    const blob = storyboardPdf(shots, kind);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = kind === "compact" ? "storyboard-compacto.pdf" : "storyboard-planos.pdf";
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!visible.length && !archived.length) {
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
        <button type="button" className="ghost" onClick={() => void download("compact")}>PDF</button>
        <button type="button" className="ghost" onClick={() => void download("detailed")}>PDF plano</button>
        <button type="button" className="ghost" onClick={() => void download("zip")}>ZIP</button>
        <button type="button" className="primary" disabled={Boolean(generatingTarget)} onClick={() => { onPrepare?.(); setBriefing(true); }}>Generar storyboard</button>
      </div>
      {message ? <p className="note">{message}</p> : null}
      {picked.length ? (
        <div className="row">
          <p className="note">{picked.length} seleccionados</p>
          <button type="button" className="ghost" onClick={approvePicked}>Aprobar</button>
          <button type="button" className="ghost" onClick={() => { onPrepare?.(); setBriefing(true); }}>Generar</button>
          <button type="button" className="ghost" onClick={() => void download("zip")}>Descargar</button>
          {onArchive ? <button type="button" className="ghost" onClick={() => { onArchive(picked); setPicked([]); }}>Archivar</button> : null}
        </div>
      ) : null}
      {selectionNote ? <p className="note">{selectionNote}</p> : null}
      {archived.length && onArchive ? <button type="button" className="text-btn" onClick={() => onArchive(archived.map((item) => item.id))}>{archived.length} archivados · recuperar</button> : null}
      {list ? (
        <table className="plan">
          <tbody>
            {visible.map((item) => (
              <tr key={item.id}><td>{item.order}</td><td>{item.durationSeconds ?? item.shot.durationSeconds ?? "—"} s</td><td>{item.title}</td><td>{item.shot.action || item.visualSummary}</td></tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className={`board d-${density}`}>
          {visible.map((item) => {
            const shotRole = primary(item);
            const shotImage = srcOf(getEffectiveCineFrameAsset(item.frames[shotRole]));
            const endImage = item.framesMode === "start_end" ? srcOf(getEffectiveCineFrameAsset(item.frames.end)) : undefined;
            const sketch = srcOf(item.compositionPanel?.assetId);
            return (
              <button type="button" key={item.id} className={`frame${scene?.id === item.id ? " on" : ""}${picked.includes(item.id) ? " picked" : ""}`} onClick={() => { setSelected(item.id); setFrameRole(shotRole); setControlIndex(undefined); }}>
                {shotImage ? <img src={shotImage} alt="" /> : <span className="missing">Sin fotograma</span>}
                {sketch ? <span className="note">Esquema {item.compositionPanel?.shotNumber || item.order}</span> : null}
                {endImage ? <span className="note">Final disponible</span> : null}
                <span className="meta"><b onClick={(event) => { event.stopPropagation(); setPicked((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]); }}>{item.order}</b><em>{item.durationSeconds ?? item.shot.durationSeconds ?? "—"} s · {shotReadyForVideo(item) ? "Listo para vídeo" : item.continuity?.doubts?.length ? "Duda" : item.frames[shotRole]?.imageAssetId ? "Fotograma" : "Pendiente"}</em><strong>{item.title}</strong></span>
              </button>
            );
          })}
        </div>
      )}
      {scene ? (
        <aside className="inspector" style={{ position: "fixed", top: 50, right: 0, bottom: 0, zIndex: 2 }}>
          <div className="row">
            <button type="button" className="ghost" disabled={index <= 0} onClick={() => { const next = visible[index - 1]; if (next) { setSelected(next.id); setFrameRole(primary(next)); } }}>Anterior</button>
            <button type="button" className="ghost" disabled={index < 0 || index >= visible.length - 1} onClick={() => { const next = visible[index + 1]; if (next) { setSelected(next.id); setFrameRole(primary(next)); } }}>Siguiente</button>
          </div>
          <h2>Plano {scene.order}</h2>
          {image ? <button type="button" onClick={() => setZoom(image)}><img src={image} alt="Fotograma generado" style={{ width: "100%", aspectRatio: "16/9", objectFit: "contain", background: "#000" }} /></button> : <p className="note">Sin fotograma</p>}
          {scheme ? (
            <figure>
              <img src={scheme} alt="Esquema original" style={{ width: "100%", maxHeight: 120, objectFit: "contain", background: "#111" }} />
              <figcaption className="note">Esquema original · página {scene.compositionPanel?.page} · no es el fotograma</figcaption>
            </figure>
          ) : null}
          {onReassignComposition ? (
            <label className="note">Corregir viñeta
              <select aria-label="Mover el esquema a otro plano" className="plain" value="" onChange={(event) => { if (event.target.value) onReassignComposition(scene.id, event.target.value); }}>
                <option value="">Mover a…</option>
                {visible.filter((item) => item.id !== scene.id).map((item) => <option key={item.id} value={item.id}>Plano {item.order}</option>)}
              </select>
            </label>
          ) : null}
          <div className="thumbs">
            {(scene.framesMode === "start_end" ? (["start", "end"] as const) : (["single"] as const)).map((item) => (
              <figure key={item}><button type="button" onClick={() => { setFrameRole(item); setControlIndex(undefined); }}>{srcOf(getEffectiveCineFrameAsset(scene.frames[item])) ? <img src={srcOf(getEffectiveCineFrameAsset(scene.frames[item]))} alt="" /> : <span className="missing">{item === "start" ? "Inicio" : item === "end" ? "Final" : "Fotograma"}</span>}</button><figcaption>{item === "start" ? "Inicio" : item === "end" ? "Final" : "Fotograma"}{scene.frames[item]?.outdated ? " · desactualizado" : ""}</figcaption></figure>
            ))}
            {scene.frames.controls?.map((item, controlIndex) => (
              <figure key={item.id}><button type="button" onClick={() => { setFrameRole("single"); setControlIndex(controlIndex); }}>{srcOf(getEffectiveCineFrameAsset(item)) ? <img src={srcOf(getEffectiveCineFrameAsset(item))} alt="" /> : <span className="missing">Control {controlIndex + 1}</span>}</button><figcaption>Control {controlIndex + 1}{item.outdated ? " · desactualizado" : ""}</figcaption></figure>
            ))}
          </div>
          <dl>
            <div><dt>Acción</dt><dd>{scene.shot.action || scene.visualSummary || "—"}</dd></div>
            <div><dt>Encuadre</dt><dd>{CINE_SHOT_LABELS[scene.shot.shotType]}</dd></div>
            <div><dt>Cámara</dt><dd>{CINE_CAMERA_MOVEMENT_LABELS[scene.shot.cameraMovementType ?? "none"]}</dd></div>
            <div><dt>Personajes</dt><dd>{people}</dd></div>
            <div><dt>Localización</dt><dd>{place}</dd></div>
            {scene && !scene.backgroundId && onAssignLocation ? (
              <div><dt>Decorado</dt><dd>
                <select aria-label="Asignar localización del plano" className="plain" value="" onChange={(event) => { if (event.target.value) onAssignLocation(scene.id, event.target.value); }}>
                  <option value="">Elegir decorado</option>
                  {backgrounds.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </dd></div>
            ) : null}
            <div><dt>Locución</dt><dd>{scene.voiceOver || "—"}</dd></div>
            <div><dt>Continuidad</dt><dd>{scene.continuity?.link === "direct" ? "Sigue al plano anterior" : scene.continuity?.link === "scene_change" ? "Otro espacio" : scene.continuity?.link === "time_jump" ? "Salto temporal" : "Nueva acción"}</dd></div>
          </dl>
          {shotPlan?.doubts.map((doubt) => <p key={doubt} className="note">{doubt}</p>)}
          {shotPlan?.checks.map((check) => <p key={check} className="note">{check}</p>)}
          {shotPlan?.proposal ? <p className="note">{shotPlan.proposal}</p> : null}
          {frameRequest ? (
            <section>
              <h3 style={{ margin: "12px 0 6px", fontFamily: '"Passion One", sans-serif', fontSize: 22, fontWeight: 400 }}>Referencias de este plano</h3>
              {frameRequest.blocked ? <p className="note">{frameRequest.blocked}</p> : null}
              <div className="thumbs">
                {frameRequest.references.map((item) => (
                  <figure key={item.id}>
                    {srcOf(item.assetId) ? <img src={srcOf(item.assetId)} alt="" /> : <span className="missing">{item.label}</span>}
                    <figcaption>{item.label} · {item.kind === "character" ? "Personaje" : item.kind === "location" ? "Decorado" : item.kind === "style" ? "Estilo" : item.kind === "composition" ? "Esquema" : item.kind === "prop" ? "Atrezo" : "Continuidad"}</figcaption>
                  </figure>
                ))}
              </div>
              {frameRequest.omitted.length ? <p className="note">No caben en la petición: {frameRequest.omitted.join(", ")}. La identidad se conserva.</p> : null}
              {frameRequest.blocked?.includes("dirección") && onConfirmDirection ? <button type="button" className="primary" onClick={onConfirmDirection}>Usar las referencias como dirección</button> : null}
            </section>
          ) : null}
          {scene.referencePlan?.map((pick) => (
            <p key={pick.entityId} className="note">{pick.label} · {pick.reason}{pick.required ? " · imprescindible" : ""}{pick.included ? "" : " · fuera"} {!pick.required && onToggleReference ? <button type="button" className="text-btn" onClick={() => onToggleReference(scene.id, pick.entityId)}>{pick.included ? "Quitar" : "Usar"}</button> : null}</p>
          ))}
          <button type="button" className="primary" disabled={Boolean(generatingTarget)} onClick={() => image ? onApprove(scene, role) : onGenerate(scene, role)}>
            {generatingTarget ? "Generando" : image ? "Aprobar fotograma" : "Generar fotograma"}
          </button>
          {image ? <button type="button" className="ghost" onClick={() => onGenerate(scene, role)}>Regenerar</button> : null}
          {image ? <button type="button" className="ghost" onClick={() => onEdit(scene, role)}>Editar</button> : null}
          {onReplace ? <label className="ghost">Sustituir
            <input aria-label="Sustituir fotograma" type="file" accept="image/*" className="is-hidden" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => onReplace(scene, role, String(reader.result || ""));
              reader.readAsDataURL(file);
            }} />
          </label> : null}
          {frame?.versions?.length ? (
            <div className="thumbs">
              {frame.versions.map((version) => (
                <figure key={version.id}><button type="button" onClick={() => { if (version.assetId) onReplace?.(scene, role, version.assetId); }}>{srcOf(version.assetId) ? <img src={srcOf(version.assetId)} alt="" /> : <span className="missing">Versión</span>}</button><figcaption>Versión anterior</figcaption></figure>
              ))}
            </div>
          ) : null}
          {image && onSaveReference ? <button type="button" className="ghost" onClick={() => onSaveReference(scene, role)}>Guardar referencia</button> : null}
          {image && onCorrect ? (
            <label className="block">Corregir
              <input aria-label="Corrección del fotograma" value={correction} onChange={(event) => setCorrection(event.target.value)} placeholder="Mantén el rostro y cambia el encuadre" style={{ width: "100%", background: "transparent", border: 0, borderBottom: "1px solid #252525" }} />
            </label>
          ) : null}
          {image && onCorrect ? <button type="button" className="ghost" disabled={!correction.trim() || Boolean(generatingTarget)} onClick={() => { onCorrect(scene, role, correction.trim(), controlIndex); setCorrection(""); }}>Aplicar corrección</button> : null}
          <button type="button" className="fold" aria-expanded={prompt} onClick={() => setPrompt((value) => !value)}>Prompt y parámetros</button>
          {prompt ? <p className="note">{frame?.prompt || "El prompt se prepara al generar."}</p> : null}
        </aside>
      ) : null}
      {zoom ? (
        <div className="dialog" role="dialog" aria-label="Fotograma ampliado" onClick={() => setZoom(null)}>
          <img src={zoom} alt="Fotograma ampliado" />
        </div>
      ) : null}
      {briefing ? (
        <div className="dialog" role="dialog" aria-label="Generar storyboard">
          <article>
            <h2>Generar storyboard</h2>
            <p className="note">{visible.length} planos · {storyboardCostLabel(plan.frameCount)}</p>
            <p className="note">{plan.missingReferences.length ? plan.missingReferences[0] : "Las identidades con imagen entran como referencia. No se omiten en silencio."}</p>
            {plan.doubts[0] ? <p className="note">{plan.doubts[0]}</p> : null}
            <p className="note">La revisión de rostros y textura no se lanza sola y no aprueba ningún fotograma.</p>
            <div className="row">
              <button type="button" className="ghost" onClick={() => setBriefing(false)}>Cerrar</button>
              {generatingTarget ? <button type="button" className="ghost" onClick={onPause}>Pausar</button> : null}
              <button type="button" className="ghost" disabled={!scene} onClick={() => { if (!scene) return; setBriefing(false); run(storyboardJobs(visible, { kind: "frame", sceneId: scene.id, role })); }}>Este fotograma</button>
              <button type="button" className="ghost" disabled={!scene} onClick={() => { if (!scene) return; setBriefing(false); run(storyboardJobs(visible, { kind: "shot", sceneId: scene.id })); }}>Este plano</button>
              <button type="button" className="ghost" disabled={!picked.length} onClick={() => { setBriefing(false); run(storyboardJobs(visible, { kind: "selection", sceneIds: picked })); }}>Selección</button>
              <button type="button" className="primary" onClick={() => { setBriefing(false); run(storyboardJobs(visible, { kind: "pending" })); }}>Pendientes</button>
            </div>
          </article>
        </div>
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
