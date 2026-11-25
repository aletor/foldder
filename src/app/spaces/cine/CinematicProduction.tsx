"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  CINE_CAMERA_MOVEMENT_LABELS,
  CINE_SHOT_LABELS,
  type CineBackground,
  type CineCharacter,
  type CineFrame,
  type CineLookRef,
  type CineNodeData,
  type CineProp,
  type CineMotionDirection,
  type CineScene,
  type CineVisualDirection,
} from "../cine-types";
import { getEffectiveCineFrameAsset } from "../cine-engine";
import { assembleCineFrameRequest } from "../cine-frame-request";
import { libraryMaster } from "../cine-library";
import { placeLooksExterior, rankLocations, shotReadsInterior } from "../cine-shot-resolve";
import { planChapterStoryboard, storyboardCostLabel, storyboardDecisions, storyboardExportShots, storyboardJobs, type StoryboardJob } from "../cine-storyboard";
import { storyboardPdf, storyboardZip } from "../cine-storyboard-export";
import { CineEmpty, CineGlyph, CineIconButton, CineMenu, CineModal, CineSectionHead } from "./CineDesign";
import { CineMotionPanel } from "./CineMotionPanel";
import { prepareSceneMotion } from "../cine-motion";
import { chapterVideoInventory, CINE_VIDEO_PROVIDER, jobsForScene, reviewScenesForVideo, type CineVideoJob } from "../cine-video-plan";

type Need = "place" | "reference" | "generate" | "review" | "approved" | "generating" | "error";
type PickerKind = "place" | "character" | "prop";

function srcOf(assetId?: string) {
  if (!assetId) return undefined;
  return /^(https?:|data:|blob:|\/)/.test(assetId) ? assetId : undefined;
}

function presentName(name?: string): string {
  const value = name?.trim() || "";
  if (!value) return "";
  if (/^(AI_Space_Output_|gemini_|imagen_)\d+/i.test(value)) return "Sin nombre";
  return value;
}

function shotTitle(scene: CineScene): string {
  const current = scene.title?.trim() || "";
  if (current && !/^plano\s+\d+/i.test(current) && current.length <= 42) return current;
  const clause = (scene.shot.action || "").replace(/\s+/g, " ").split(/[,.]/)[0]?.trim() || "";
  const words = clause.split(" ").slice(0, 6).join(" ");
  if (!words) return `Plano ${scene.order}`;
  const text = words.charAt(0).toUpperCase() + words.slice(1);
  return text.length > 42 ? `${text.slice(0, 40)}…` : text;
}

function primary(scene: CineScene): CineFrame["role"] {
  return scene.framesMode === "start_end" ? "start" : "single";
}

function shotNeed(scene: CineScene, characters: CineCharacter[]): Need {
  const frame = scene.frames[primary(scene)];
  if (frame?.status === "generating") return "generating";
  if (frame?.status === "error") return "error";
  if (frame?.status === "approved") return "approved";
  if (getEffectiveCineFrameAsset(frame)) return "review";
  if (shotReadsInterior(scene) && !scene.backgroundId) return "place";
  const missingFace = scene.characters.some((id) => !libraryMaster(characters.find((item) => item.id === id)).assetId);
  if (!scene.characters.length || missingFace) return "reference";
  return "generate";
}

const NEED_LABEL: Record<Need, string> = {
  place: "Falta decorado",
  reference: "Falta referencia",
  generate: "Pendiente de generar",
  review: "Pendiente de aprobación",
  approved: "Aprobado",
  generating: "Generando",
  error: "Error",
};

function refKind(kind: string): string {
  if (kind === "character") return "Personaje";
  if (kind === "location") return "Decorado";
  if (kind === "prop") return "Atrezo";
  if (kind === "style") return "Estilo";
  if (kind === "composition") return "Composición";
  return "Continuidad";
}

export function CinematicStoryboard({
  scenes,
  characters,
  backgrounds,
  generatingTarget,
  message,
  onGenerate,
  onApprove,
  onGeneratePending,
  onPrepare,
  onRunJobs,
  onPause,
  onCorrect,
  onSaveReference,
  onApproveMany,
  onArchive,
  onReplace,
  direction,
  looks = [],
  onAssignLocation,
  onUpdateShot,
  onApplyPlace,
  onRenameResource,
  props = [],
  reusable = [],
  shotBlocked,
  onConfirmPlanning,
  onConfirmDirection,
  startOn,
  startPicker,
  startExceptions = false,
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
  onUpdateShot?: (sceneId: string, patch: { characters?: string[]; backgroundId?: string; propIds?: string[]; placeLocked?: boolean; castLocked?: boolean; motion?: CineMotionDirection }) => void;
  onApplyPlace?: (sceneIds: string[], locationId: string) => void;
  onRenameResource?: (kind: "character" | "location" | "prop", id: string, patch: { name?: string; type?: CineBackground["type"] }) => void;
  props?: CineProp[];
  reusable?: NonNullable<CineNodeData["universe"]>["reusableReferences"];
  shotBlocked?: (scene: CineScene) => string | null;
  onConfirmPlanning?: () => void;
  startOn?: string;
  startPicker?: PickerKind;
  startExceptions?: boolean;
}) {
  const [density, setDensity] = useState<"2" | "3" | "4" | "compact">("3");
  const [list, setList] = useState(false);
  const [filter, setFilter] = useState<"all" | Need>("all");
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [selected, setSelected] = useState(startOn ?? "");
  const [direct, setDirect] = useState(Boolean(startOn));
  const [picker, setPicker] = useState<{ kind: PickerKind; sceneIds: string[] } | null>(startPicker ? { kind: startPicker, sceneIds: startOn ? [startOn] : [] } : null);
  const [exceptions, setExceptions] = useState(startExceptions);
  const [details, setDetails] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [briefing, setBriefing] = useState(false);
  const [correction, setCorrection] = useState("");
  const [zoom, setZoom] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const visible = scenes.filter((item) => !item.archived);
  const archived = scenes.filter((item) => item.archived);
  const needs = useMemo(() => new Map(visible.map((scene) => [scene.id, shotNeed(scene, characters)])), [characters, visible]);
  const shown = visible.filter((scene) => filter === "all" || needs.get(scene.id) === filter);
  const decisions = useMemo(() => storyboardDecisions({
    characters,
    backgrounds,
    scenes: visible,
    universe: { characters, locations: backgrounds, props, voices: [], lookRefs: looks, reusableReferences: reusable },
  } as unknown as CineNodeData, visible), [backgrounds, characters, looks, props, reusable, visible]);
  const counts = {
    approved: visible.filter((scene) => needs.get(scene.id) === "approved").length,
    review: visible.filter((scene) => needs.get(scene.id) === "review").length,
    ready: visible.filter((scene) => needs.get(scene.id) === "generate").length,
    blocked: visible.filter((scene) => needs.get(scene.id) === "place" || needs.get(scene.id) === "reference").length,
  };
  const seconds = visible.reduce((sum, item) => sum + (item.durationSeconds ?? item.shot.durationSeconds ?? 0), 0);
  const scene = visible.find((item) => item.id === selected);
  const index = scene ? visible.findIndex((item) => item.id === scene.id) : -1;
  const role = scene ? primary(scene) : "single";
  const frame = scene?.frames[role];
  const image = srcOf(getEffectiveCineFrameAsset(frame));
  const sketch = srcOf(scene?.compositionPanel?.assetId);
  const need = scene ? needs.get(scene.id) ?? "generate" : "generate";
  const plan = useMemo(() => planChapterStoryboard({
    characters,
    backgrounds,
    scenes: visible,
    visualDirection: direction,
    universe: { characters, locations: backgrounds, props, voices: [], lookRefs: looks, reusableReferences: reusable },
  } as unknown as CineNodeData, visible), [backgrounds, characters, direction, looks, props, reusable, visible]);
  const request = scene && direction ? assembleCineFrameRequest({
    characters,
    backgrounds,
    scenes: visible,
    visualDirection: direction,
    universe: { characters, locations: backgrounds, props, voices: [], lookRefs: looks, reusableReferences: reusable },
  } as unknown as CineNodeData, scene, role) : null;
  const gate = scene ? shotBlocked?.(scene) ?? null : null;
  const hold = gate || request?.blocked || null;
  const holdAction = !hold ? null
    : /planificaci[oó]n/.test(hold) ? "planning"
    : /direcci[oó]n art[ií]stica/.test(hold) ? "direction"
    : /decorado|localizaci[oó]n/.test(hold) ? "place"
    : "reference";
  const openShot = (id: string) => { setSelected(id); setDirect(true); setDetails(false); setAdvanced(false); setPicker(null); };
  const go = (step: number) => {
    const next = visible[index + step];
    if (next) openShot(next.id);
  };
  const run = (jobs: StoryboardJob[]) => (onRunJobs ? onRunJobs(jobs) : onGeneratePending());
  const download = async (kind: "compact" | "detailed" | "zip") => {
    const shots = storyboardExportShots(visible.filter((item) => !picked.length || picked.includes(item.id)), { framing: CINE_SHOT_LABELS, camera: CINE_CAMERA_MOVEMENT_LABELS });
    const blob = kind === "zip" ? await storyboardZip(shots, []) : storyboardPdf(shots, kind);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = kind === "zip" ? "storyboard.zip" : kind === "compact" ? "storyboard.pdf" : "storyboard-planos.pdf";
    link.click();
    URL.revokeObjectURL(url);
  };
  const primaryAction = () => {
    if (counts.blocked) { setExceptions(true); return; }
    if (counts.review && !counts.ready) { const first = visible.find((item) => needs.get(item.id) === "review"); if (first) openShot(first.id); return; }
    onPrepare?.();
    setBriefing(true);
  };
  const primaryLabel = counts.blocked ? "Resolver pendientes" : counts.review && !counts.ready ? "Revisar storyboard" : counts.ready || counts.review ? "Generar pendientes" : "Preparar storyboard";

  if (!visible.length && !archived.length) return <p className="note">Todavía no hay planos. Interpreta el guion para construir el storyboard.</p>;

  const card = (item: CineScene, compact = false) => {
    const state = needs.get(item.id) ?? "generate";
    const still = srcOf(getEffectiveCineFrameAsset(item.frames[primary(item)]));
    const panel = srcOf(item.compositionPanel?.assetId);
    return (
      <button type="button" key={item.id} className={`frame${selected === item.id ? " on" : ""}${picked.includes(item.id) ? " picked" : ""}`} onClick={() => selecting ? setPicked((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]) : openShot(item.id)}>
        {still ? <img src={still} alt="" /> : panel ? <img src={panel} alt="" /> : <span className="missing" />}
        {!still && panel ? <span className="badge">Composición</span> : null}
        {compact ? <span className="meta"><b>{item.order}</b><em>{NEED_LABEL[state]}</em></span> : <span className="meta"><b>{item.order}</b><em>{item.durationSeconds ?? item.shot.durationSeconds ?? "—"} s · {NEED_LABEL[state]}</em><strong>{shotTitle(item)}</strong></span>}
      </button>
    );
  };

  return (
    <div className={direct ? "direction" : "board-view"}>
      {direct && scene ? (
        <>
          <header className="direction-bar">
            <button type="button" className="text-btn" onClick={() => { setDirect(false); setPicker(null); }}>Storyboard</button>
            <h2>Plano {scene.order}<span> / {visible.length}</span></h2>
            <strong>{shotTitle(scene)}</strong>
            <span className="note">{scene.durationSeconds ?? scene.shot.durationSeconds ?? "—"} s · {NEED_LABEL[need]}</span>
            <span className="spacer" />
            <CineIconButton label="Plano anterior" disabled={index <= 0} onClick={() => go(-1)}>←</CineIconButton>
            <CineIconButton label="Plano siguiente" disabled={index >= visible.length - 1} onClick={() => go(1)}>→</CineIconButton>
          </header>
          <div className="direction-body">
            <div className="viewer">
              {image ? <button type="button" onClick={() => setZoom(image)}><img src={image} alt={shotTitle(scene)} /></button> : sketch ? <figure><img src={sketch} alt="Esquema de composición" /><figcaption>Referencia de composición. No es el fotograma.</figcaption></figure> : <p>{NEED_LABEL[need]}</p>}
            </div>
            <aside>
              <p className="note">En cuadro</p>
              <div className="chips">
                {scene.characters.map((id) => {
                  const person = characters.find((item) => item.id === id);
                  const face = srcOf(libraryMaster(person).assetId);
                  return <button type="button" key={id} onClick={() => onUpdateShot?.(scene.id, { characters: scene.characters.filter((item) => item !== id), castLocked: true })}>{face ? <img src={face} alt="" /> : null}<span>{presentName(person?.name)}</span></button>;
                })}
                <button type="button" onClick={() => { setQuery(""); setPicker({ kind: "character", sceneIds: [scene.id] }); }}>Añadir</button>
              </div>
              <p className="note">Decorado</p>
              <button type="button" className="choice" onClick={() => { setQuery(""); setPicker({ kind: "place", sceneIds: [scene.id] }); }}>
                {srcOf(libraryMaster(backgrounds.find((item) => item.id === scene.backgroundId)).assetId) ? <img src={srcOf(libraryMaster(backgrounds.find((item) => item.id === scene.backgroundId)).assetId)} alt="" /> : null}
                <span>{presentName(backgrounds.find((item) => item.id === scene.backgroundId)?.name) || "Elegir decorado"}</span>
              </button>
              <p className="note">Atrezo</p>
              <div className="chips">
                {props.filter((item) => scene.propIds?.includes(item.id) || (scene.shot.action || "").toLowerCase().includes(item.name.toLowerCase())).map((item) => (
                  <span key={item.id}>{srcOf(libraryMaster(item).assetId) ? <img src={srcOf(libraryMaster(item).assetId)} alt="" /> : null}{presentName(item.name)}</span>
                ))}
                <button type="button" onClick={() => { setQuery(""); setPicker({ kind: "prop", sceneIds: [scene.id] }); }}>Añadir</button>
              </div>
              <p className="note">Se enviará al modelo</p>
              <div className="refs">
                {request?.references.map((item) => (
                  <button type="button" key={`${item.kind}-${item.id}`} onClick={() => { const src = srcOf(item.assetId); if (src) setZoom(src); }}>
                    {srcOf(item.assetId) ? <img src={srcOf(item.assetId)} alt="" /> : <span>{refKind(item.kind)}</span>}
                    <em>{refKind(item.kind)}</em>
                  </button>
                ))}
              </div>
              {onUpdateShot ? <CineMotionPanel scene={scene} onChange={(sceneId, motion) => { if (motion) onUpdateShot(sceneId, { motion }); }} /> : null}
              {hold ? <p className="note">{hold}</p> : null}
              {message && message !== hold ? <p className="note">{message}</p> : null}
              <button type="button" className="primary" disabled={Boolean(generatingTarget)} onClick={() => {
                if (holdAction === "planning") { onConfirmPlanning?.(); return; }
                if (holdAction === "direction") { onConfirmDirection?.(); return; }
                if (holdAction === "place" || need === "place") { setQuery(""); setPicker({ kind: "place", sceneIds: [scene.id] }); return; }
                if (holdAction === "reference" || need === "reference") { setQuery(""); setPicker({ kind: "character", sceneIds: [scene.id] }); return; }
                if (need === "review") { onApprove(scene, role); return; }
                if (need === "approved") { go(1); return; }
                onGenerate(scene, role);
              }}>
                {generatingTarget ? "Generando" : holdAction === "planning" ? "Confirmar planificación" : holdAction === "direction" ? "Confirmar dirección" : holdAction === "place" || need === "place" ? "Elegir decorado" : holdAction === "reference" || need === "reference" ? "Resolver referencia" : need === "review" ? "Aprobar fotograma" : need === "approved" ? "Siguiente plano" : "Generar fotograma"}
              </button>
              {image ? <button type="button" className="ghost" onClick={() => setCorrection((value) => value || "")}>Corregir imagen</button> : null}
              {image && onCorrect ? <label className="block">Instrucción<input aria-label="Corrección del fotograma" value={correction} onChange={(event) => setCorrection(event.target.value)} placeholder="Mantén la composición y corrige el rostro" /></label> : null}
              {image && onCorrect && correction.trim() ? <button type="button" className="ghost" disabled={Boolean(generatingTarget)} onClick={() => { onCorrect(scene, role, correction.trim()); setCorrection(""); }}>Aplicar corrección</button> : null}
              <div className="quiet">
                {image ? <button type="button" className="text-btn" onClick={() => onGenerate(scene, role)}>Regenerar</button> : null}
                {image ? <a className="text-btn" href={image} download={`plano-${scene.order}.png`}>Descargar</a> : null}
                {onReplace ? <label className="text-btn">Sustituir<input aria-label="Sustituir fotograma" type="file" accept="image/*" className="is-hidden" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (!file) return; const reader = new FileReader(); reader.onload = () => onReplace(scene, role, String(reader.result || "")); reader.readAsDataURL(file); }} /></label> : null}
              </div>
              {frame?.versions?.length ? <div className="refs">{frame.versions.map((version) => <button type="button" key={version.id} onClick={() => { if (version.assetId) onReplace?.(scene, role, version.assetId); }}>{srcOf(version.assetId) ? <img src={srcOf(version.assetId)} alt="" /> : <span>Versión</span>}<em>Versión</em></button>)}</div> : null}
              <button type="button" className="fold" aria-expanded={details} onClick={() => setDetails((value) => !value)}>Detalles del plano</button>
              {details ? <div className="details"><p>{scene.shot.action}</p><p className="note">{CINE_SHOT_LABELS[scene.shot.shotType]} · {CINE_CAMERA_MOVEMENT_LABELS[scene.shot.cameraMovementType ?? "none"]}</p><p className="note">{scene.voiceOver || "Sin locución"}</p>{scene.document?.postNotes ? <p className="note">Posproducción: {scene.document.postNotes}</p> : null}</div> : null}
              <button type="button" className="fold" aria-expanded={advanced} onClick={() => setAdvanced((value) => !value)}>Configuración avanzada</button>
              {advanced ? <p className="note">{frame?.prompt || request?.prompt || "El prompt se prepara al generar."}{onSaveReference && image ? <button type="button" className="text-btn" onClick={() => onSaveReference(scene, role)}>Guardar referencia</button> : null}</p> : null}
            </aside>
          </div>
          <div className="filmstrip" aria-label="Planos del capítulo">
            {visible.map((item) => card(item, true))}
          </div>
        </>
      ) : (
        <>
          <header className="board-bar">
            <p className="note">{counts.approved} aprobados · {counts.review} por revisar · {counts.ready} por generar{counts.blocked ? ` · ${counts.blocked} con incidencia` : ""}</p>
            <span className="spacer" />
            <CineIconButton label={list ? "Ver galería" : "Ver lista"} pressed={list} onClick={() => setList((value) => !value)}>
              <CineGlyph name={list ? "grid" : "density"} />
            </CineIconButton>
            <CineIconButton
              label={density === "compact" ? "Miniaturas grandes" : density === "2" ? "Miniaturas medias" : density === "3" ? "Miniaturas pequeñas" : "Miniaturas compactas"}
              onClick={() => setDensity((value) => value === "2" ? "3" : value === "3" ? "4" : value === "4" ? "compact" : "2")}
            >
              <CineGlyph name="density" />
            </CineIconButton>
            <CineMenu label="Filtrar">
              {(["all", "place", "reference", "generate", "review", "approved"] as const).map((value) => (
                <button type="button" key={value} onClick={() => setFilter(value)}>
                  {value === "all" ? "Todos" : value === "place" ? "Falta decorado" : value === "reference" ? "Falta referencia" : value === "generate" ? "Por generar" : value === "review" ? "Por aprobar" : "Aprobados"}
                </button>
              ))}
            </CineMenu>
            <CineIconButton label="Seleccionar" pressed={selecting} onClick={() => { setSelecting((value) => !value); setPicked([]); }}>
              <CineGlyph name="select" />
            </CineIconButton>
            <CineMenu label="Más acciones">
              <button type="button" onClick={() => onPrepare?.()}>Preparar storyboard</button>
              <button type="button" onClick={() => visible.forEach((item) => { const next = prepareSceneMotion(item); if (next.motion) onUpdateShot?.(item.id, { motion: next.motion }); })}>Preparar movimiento</button>
              <button type="button" onClick={() => void download("compact")}>Exportar PDF</button>
              <button type="button" onClick={() => void download("detailed")}>Exportar PDF plano</button>
              <button type="button" onClick={() => void download("zip")}>Exportar ZIP</button>
            </CineMenu>
            <button type="button" className="primary" onClick={primaryAction}>{primaryLabel}</button>
          </header>
          {picked.length ? <div className="row"><span className="note">{picked.length} seleccionados</span><button type="button" className="ghost" onClick={() => { const ready = visible.filter((item) => picked.includes(item.id) && needs.get(item.id) === "review"); const skipped = picked.length - ready.length; if (onApproveMany) onApproveMany(ready.map((item) => item.id)); else ready.forEach((item) => onApprove(item, primary(item))); setNote(skipped ? `${skipped} no están pendientes de aprobación y no se han aprobado.` : "Fotogramas aprobados."); }}>Aprobar</button><button type="button" className="ghost" onClick={() => setBriefing(true)}>Generar</button>{onArchive ? <button type="button" className="ghost" onClick={() => { onArchive(picked); setPicked([]); }}>Archivar</button> : null}</div> : null}
          {note ? <p className="note">{note}</p> : null}
          {message ? <p className="note">{message}</p> : null}
          {exceptions && decisions.length ? (
            <section className="exceptions">
              {decisions.map((item) => <button type="button" key={item.id} onClick={() => { if (item.id === "place") { setQuery(""); setPicker({ kind: "place", sceneIds: item.sceneIds }); return; } const first = item.sceneIds[0]; if (first) openShot(first); }}>{item.label}</button>)}
              <button type="button" className="text-btn" onClick={() => setExceptions(false)}>Cerrar</button>
            </section>
          ) : null}
          {list ? (
            <table className="plan"><tbody>{shown.map((item) => <tr key={item.id}><td>{item.order}</td><td>{item.durationSeconds ?? "—"} s</td><td>{shotTitle(item)}</td><td>{NEED_LABEL[needs.get(item.id) ?? "generate"]}</td></tr>)}</tbody></table>
          ) : <div className={`board d-${density}`}>{shown.map((item) => card(item))}</div>}
          <p className="note">{visible.length} planos · {seconds} s</p>
        </>
      )}
      {picker ? (
        <div className="picker" role="dialog" aria-label={picker.kind === "place" ? "Elegir decorado" : picker.kind === "character" ? "Añadir personaje" : "Añadir atrezo"}>
          <header>
            <h2>{picker.kind === "place" ? "Decorado" : picker.kind === "character" ? "Personaje" : "Atrezo"}</h2>
            <input aria-label="Buscar" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar" />
            <button type="button" className="ghost" onClick={() => setPicker(null)}>Cerrar</button>
          </header>
          <div className="picker-grid">
            {(picker.kind === "place" ? rankLocations(scene ?? visible[0]!, backgrounds).map((item) => backgrounds.find((place) => place.id === item.id)).filter((item): item is CineBackground => Boolean(item)) : []).filter((item) => {
              if (!presentName(item.name).toLowerCase().includes(query.toLowerCase())) return false;
              const interiorShot = scene ? shotReadsInterior(scene) : true;
              if (interiorShot && !query.trim() && placeLooksExterior(item)) return false;
              return true;
            }).map((item) => (
              <button type="button" key={item.id} className="place" onClick={() => { if (picker.sceneIds.length > 1 && onApplyPlace) onApplyPlace(picker.sceneIds, item.id); else if (scene) onUpdateShot ? onUpdateShot(scene.id, { backgroundId: item.id, placeLocked: true }) : onAssignLocation?.(scene.id, item.id); setPicker(null); }}>
                {srcOf(libraryMaster(item).assetId) ? <img src={srcOf(libraryMaster(item).assetId)} alt="" /> : <span>{presentName(item.name)}</span>}
                <strong>{presentName(item.name)}</strong>
                <em>{item.type === "exterior" || item.type === "natural" ? "Exterior" : "Interior"}</em>
              </button>
            ))}
            {picker.kind === "character" ? characters.filter((item) => !scene?.characters.includes(item.id) && presentName(item.name).toLowerCase().includes(query.toLowerCase())).map((item) => (
              <button type="button" key={item.id} className="place" onClick={() => { if (scene) onUpdateShot?.(scene.id, { characters: [...scene.characters, item.id], castLocked: true }); setPicker(null); }}>
                {srcOf(libraryMaster(item).assetId) ? <img src={srcOf(libraryMaster(item).assetId)} alt="" /> : <span>{presentName(item.name)}</span>}
                <strong>{presentName(item.name)}</strong>
              </button>
            )) : null}
            {picker.kind === "prop" ? props.filter((item) => presentName(item.name).toLowerCase().includes(query.toLowerCase())).map((item) => (
              <button type="button" key={item.id} className="place" onClick={() => { if (scene) onUpdateShot?.(scene.id, { propIds: [...new Set([...(scene.propIds ?? []), item.id])] }); setPicker(null); }}>
                {srcOf(libraryMaster(item).assetId) ? <img src={srcOf(libraryMaster(item).assetId)} alt="" /> : <span>{presentName(item.name)}</span>}
                <strong>{presentName(item.name)}</strong>
              </button>
            )) : null}
          </div>
          {picker.kind === "place" && scene?.backgroundId && onRenameResource ? (
            <form className="rename" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); onRenameResource("location", scene.backgroundId!, { name: String(data.get("name") || ""), type: String(data.get("type") || "interior") as CineBackground["type"] }); }}>
              <input name="name" aria-label="Nombre del decorado" defaultValue={presentName(backgrounds.find((item) => item.id === scene.backgroundId)?.name)} />
              <select name="type" aria-label="Interior o exterior" defaultValue={backgrounds.find((item) => item.id === scene.backgroundId)?.type || "interior"}><option value="interior">Interior</option><option value="exterior">Exterior</option></select>
              <button type="submit" className="ghost">Corregir nombre</button>
            </form>
          ) : null}
        </div>
      ) : null}
      {zoom ? <CineModal label="Imagen ampliada" onClose={() => setZoom(null)}><img src={zoom} alt="Imagen ampliada" /></CineModal> : null}
      {briefing ? (
        <CineModal label="Generar storyboard" onClose={() => setBriefing(false)}>
          <h2>Generar</h2>
          <p className="note">{visible.length} planos · {seconds} s</p>
          <p className="note">{storyboardCostLabel(plan.frameCount)}</p>
          <p className="note">Un fotograma sin aprobar no se usa como continuidad. Cada imagen pide confirmación. Si una falla, no se reintenta.</p>
          <div className="row">
            <button type="button" className="ghost" onClick={() => setBriefing(false)}>Cerrar</button>
            {generatingTarget ? <button type="button" className="ghost" onClick={onPause}>Pausar</button> : null}
            <button type="button" className="ghost" disabled={!scene} onClick={() => { if (!scene) return; setBriefing(false); run(storyboardJobs(visible, { kind: "shot", sceneId: scene.id })); }}>Este plano</button>
            <button type="button" className="ghost" disabled={!picked.length} onClick={() => { setBriefing(false); run(storyboardJobs(visible, { kind: "selection", sceneIds: picked })); }}>Selección</button>
            <button type="button" className="primary" onClick={() => { setBriefing(false); run(storyboardJobs(visible, { kind: "pending" })); }}>Pendientes</button>
          </div>
        </CineModal>
      ) : null}
    </div>
  );
}

function takeLabel(scene: CineScene, generating: boolean): string {
  if (generating) return "Generando";
  if (scene.video?.status === "error") return "Error";
  if (scene.video?.approvedVideoAssetId && scene.video.approvedVideoAssetId === scene.video.videoAssetId && !scene.videoOutdated) return "Aprobado";
  if (scene.videoOutdated && scene.video?.videoAssetId) return "Desactualizado";
  if (scene.video?.videoAssetId) return "Pendiente de aprobación";
  if (scene.video?.status === "missing_frames") return "Pendiente";
  return "Pendiente";
}

export function CinematicVideo({
  title = "Vídeo",
  scenes,
  generatingTarget,
  message,
  onGenerateJobs,
  onPrepare,
  onApprove,
  onPause,
  onRestore,
  onDeleteVersion,
}: {
  title?: string;
  scenes: CineScene[];
  generatingTarget: string | null;
  message: string;
  onGenerateJobs: (jobs: CineVideoJob[], correction?: string) => void;
  onPrepare: () => void;
  onApprove: (scene: CineScene) => void;
  onPause: () => void;
  onRestore: (scene: CineScene, assetId: string) => void;
  onDeleteVersion: (scene: CineScene, assetId: string) => void;
}) {
  const visible = scenes.filter((item) => !item.archived);
  const review = reviewScenesForVideo(visible, "720p");
  const [selected, setSelected] = useState(visible[0]?.id ?? "");
  const [compare, setCompare] = useState("");
  const [note, setNote] = useState("");
  const player = useRef<HTMLVideoElement>(null);
  const scene = visible.find((item) => item.id === selected) ?? visible[0];
  const still = scene ? srcOf(getEffectiveCineFrameAsset(scene.frames[primary(scene)])) : undefined;
  const videoSrc = scene?.video?.videoAssetId && /^(https?:|data:|blob:|\/)/.test(scene.video.videoAssetId) ? scene.video.videoAssetId : undefined;
  const editorial = visible.reduce((sum, item) => sum + (item.durationSeconds ?? item.shot.durationSeconds ?? 0), 0);
  const done = visible.filter((item) => item.video?.videoAssetId).length;
  const waiting = visible.filter((item) => item.video?.videoAssetId && item.video.approvedVideoAssetId !== item.video.videoAssetId).length;
  const primaryLabel = review.incidents.length ? "Resolver pendientes" : review.jobs.length ? "Generar vídeos" : waiting ? "Revisar tomas" : "Preparar generación";
  const runPrimary = () => {
    if (review.incidents.length) return;
    if (review.jobs.length) onGenerateJobs(review.jobs);
    else if (waiting) {
      const next = visible.find((item) => item.video?.videoAssetId && item.video.approvedVideoAssetId !== item.video.videoAssetId);
      if (next) setSelected(next.id);
    } else onPrepare();
  };
  if (!visible.length) return <CineEmpty title="Vídeo" lead="Todavía no hay planos de vídeo." />;
  return (
    <div className="cine-video">
      <CineSectionHead title={`${title} · ${visible.length} planos · ${editorial} s · ${done}/${visible.length}`}>
        {generatingTarget ? <button type="button" className="ghost" onClick={onPause}>Pausar</button> : null}
        <button type="button" className="primary" disabled={Boolean(generatingTarget) || review.incidents.length > 0} onClick={runPrimary}>{primaryLabel}</button>
      </CineSectionHead>
      <p className="note">{CINE_VIDEO_PROVIDER.name}. {review.segments} vídeos · {review.generativeSeconds} s generativos · máximo {review.estimatedUsd.toFixed(2)} USD. {CINE_VIDEO_PROVIDER.notes[3]}</p>
      {review.incidents.map((item) => <p key={item.sceneId} className="note">{item.title}: {item.message}</p>)}
      {review.adaptations.slice(0, 4).map((item) => <p key={item} className="note">{item}</p>)}
      {message ? <p className="note">{message}</p> : null}
      <div className="cine-video-gallery">
        {visible.map((item) => {
          const image = srcOf(getEffectiveCineFrameAsset(item.frames[primary(item)]));
          const active = generatingTarget === `video:${item.id}`;
          return (
            <button type="button" key={item.id} className={scene?.id === item.id ? "cine-video-card on" : "cine-video-card"} onClick={() => { setSelected(item.id); setCompare(""); }}>
              {image ? <img src={image} alt="" /> : <span className="missing">Sin fotograma</span>}
              <span className="meta"><b>{item.order}</b><em>{item.durationSeconds ?? item.shot.durationSeconds ?? "—"} s</em><strong>{shotTitle(item)}</strong><i>{takeLabel(item, active)}</i></span>
            </button>
          );
        })}
      </div>
      {scene ? (
        <section className="cine-video-stage">
          <div className="cine-motion-head">
            <h2>Plano {scene.order}</h2>
            <div className="cine-empty-secondary">
              <CineIconButton label="Plano anterior" onClick={() => { const index = visible.findIndex((item) => item.id === scene.id); setSelected(visible[Math.max(0, index - 1)]?.id ?? scene.id); }}>‹</CineIconButton>
              <CineIconButton label={player.current?.paused === false ? "Pausar" : "Reproducir"} onClick={() => { const node = player.current; if (!node) return; if (node.paused) void node.play(); else node.pause(); }}>▶</CineIconButton>
              <CineIconButton label="Plano siguiente" onClick={() => { const index = visible.findIndex((item) => item.id === scene.id); setSelected(visible[Math.min(visible.length - 1, index + 1)]?.id ?? scene.id); }}>›</CineIconButton>
            </div>
          </div>
          {videoSrc ? <video ref={player} key={videoSrc} src={videoSrc} poster={still} controls playsInline /> : still ? <img src={still} alt="" /> : <p className="note">Sin toma</p>}
          {scene.video?.generatedDurationSeconds && scene.video.generatedDurationSeconds !== (scene.durationSeconds ?? scene.shot.durationSeconds) ? <p className="note">Archivo de {scene.video.generatedDurationSeconds} s. El plano sigue en {scene.durationSeconds ?? scene.shot.durationSeconds} s. Entrada {scene.video.inPointSeconds ?? 0} s, salida {scene.video.outPointSeconds ?? scene.video.generatedDurationSeconds} s. El archivo no se recorta.</p> : null}
          {scene.video?.warnings?.slice(0, 2).map((item) => <p key={item} className="note">{item}</p>)}
          <div className="cine-cover-actions">
            {videoSrc ? <a className="ghost" href={videoSrc} download>Descargar</a> : null}
            {scene.video?.videoAssetId && scene.video.approvedVideoAssetId !== scene.video.videoAssetId ? <button type="button" className="ghost" onClick={() => onApprove(scene)}>Aprobar toma</button> : null}
            <button type="button" className="ghost" disabled={Boolean(generatingTarget) || !jobsForScene(scene).length} onClick={() => onGenerateJobs(jobsForScene(scene), note.trim() || undefined)}>{note.trim() ? "Generar corrección" : scene.video?.videoAssetId ? "Generar otra toma" : "Generar esta toma"}</button>
          </div>
          <textarea className="cine-textarea" aria-label="Corrección de la toma" placeholder="Cómo debe cambiar el movimiento. Se genera una toma nueva y se conserva la anterior." value={note} onChange={(event) => setNote(event.target.value)} />
          {(scene.videoSegments?.length ?? 0) > 1 || (scene.video?.versions?.length ?? 0) > 0 ? (
            <details className="advanced">
              <summary>Segmentos y versiones</summary>
              {(scene.videoSegments ?? []).map((segment, index) => (
                <p key={`${segment.segmentIndex ?? index}`} className="note">Segmento {(segment.segmentIndex ?? index) + 1}: {segment.generatedDurationSeconds ?? segment.durationSeconds} s{segment.videoAssetId ? "" : " · pendiente"}</p>
              ))}
              {(scene.video?.versions ?? []).map((version) => version.assetId ? (
                <div key={version.id} className="cine-empty-secondary">
                  <button type="button" className="text-btn" onClick={() => setCompare(compare === version.assetId ? "" : version.assetId || "")}>Comparar</button>
                  <button type="button" className="text-btn" onClick={() => onRestore(scene, version.assetId || "")}>Recuperar</button>
                  <button type="button" className="text-btn" onClick={() => { if (window.confirm("¿Eliminar esta alternativa?")) onDeleteVersion(scene, version.assetId || ""); }}>Eliminar</button>
                </div>
              ) : null)}
              {compare && /^(https?:|data:|blob:|\/)/.test(compare) ? <video src={compare} controls playsInline /> : null}
            </details>
          ) : null}
          <details className="advanced">
            <summary>Configuración del proveedor</summary>
            {CINE_VIDEO_PROVIDER.notes.map((item) => <p key={item} className="note">{item}</p>)}
            <p className="note">La posproducción no entra en el vídeo. {scene.document?.postNotes || scene.onScreenText?.join(" ") || "Sin rótulos pendientes."}</p>
            {chapterVideoInventory([scene]).map((item) => <p key={`${item.sceneId}-${item.segmentIndex}`} className="note">Inventario · plano {item.order} · segmento {item.segmentIndex + 1} · editorial {item.editorialDuration} s · archivo {item.fileDuration} s</p>)}
          </details>
        </section>
      ) : null}
    </div>
  );
}
