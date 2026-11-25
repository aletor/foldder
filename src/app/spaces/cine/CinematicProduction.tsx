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
import { libraryMaster } from "../cine-library";
import { rankLocations } from "../cine-shot-resolve";
import { planChapterStoryboard, storyboardCostLabel, storyboardDecisions, storyboardExportShots, storyboardJobs, type StoryboardJob } from "../cine-storyboard";
import { storyboardPdf, storyboardZip } from "../cine-storyboard-export";

function srcOf(assetId?: string) {
  if (!assetId) return undefined;
  return /^(https?:|data:|blob:|\/)/.test(assetId) ? assetId : undefined;
}

function shortTitle(scene: CineScene): string {
  const sentence = (scene.shot.action || scene.title || "").split(/[.。]/)[0]?.trim() || scene.title;
  return sentence.length > 68 ? `${sentence.slice(0, 65)}…` : sentence;
}

function cardState(scene: CineScene): string {
  const frame = scene.frames[primary(scene)];
  if (frame?.status === "generating") return "Generando";
  if (frame?.status === "error") return "Error";
  if (frame?.status === "approved") return "Aprobado";
  if (getEffectiveCineFrameAsset(frame)) return "Pendiente de aprobación";
  if (!scene.characters.length || !scene.backgroundId) return "Necesita revisión";
  return "Preparado para generar";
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
  onUpdateShot,
  onApplyPlace,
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
  onUpdateShot?: (sceneId: string, patch: { characters?: string[]; backgroundId?: string; propIds?: string[]; placeLocked?: boolean; castLocked?: boolean }) => void;
  onApplyPlace?: (sceneIds: string[], locationId: string) => void;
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
  const [summary, setSummary] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const [placeQuery, setPlaceQuery] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const visible = scenes.filter((item) => !item.archived);
  const archived = scenes.filter((item) => item.archived);
  const plan = useMemo(() => planChapterStoryboard({
    characters,
    backgrounds,
    scenes: visible,
    universe: { characters: [], locations: [], props, voices: [], lookRefs: [], reusableReferences: reusable },
  } as unknown as CineNodeData), [backgrounds, characters, props, reusable, visible]);
  const decisions = useMemo(() => storyboardDecisions({
    characters,
    backgrounds,
    scenes: visible,
    universe: { characters, locations: backgrounds, props, voices: [], lookRefs: looks, reusableReferences: reusable },
  } as unknown as CineNodeData, visible), [backgrounds, characters, looks, props, reusable, visible]);
  const scene = visible.find((item) => item.id === selected) ?? visible.find((item) => item.id === scenes.find((entry) => entry.id === selected)?.id);
  const role = scene ? (scene.framesMode === "start_end" ? frameRole === "single" ? "start" : frameRole : "single") : "single";
  const frame = controlIndex != null ? scene?.frames.controls?.[controlIndex] : scene?.frames[role];
  const image = srcOf(getEffectiveCineFrameAsset(frame));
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

  const seconds = visible.reduce((sum, item) => sum + (item.durationSeconds ?? item.shot.durationSeconds ?? 0), 0);
  const readyCount = visible.filter((item) => cardState(item) === "Preparado para generar" || cardState(item) === "Pendiente de aprobación" || cardState(item) === "Aprobado").length;
  const placeDecision = decisions.find((item) => item.id === "place");
  const rankedPlaces = scene ? rankLocations(scene, backgrounds) : backgrounds.map((item) => ({ id: item.id, score: item.type === "exterior" ? -1 : 1 }));
  const shownPlaces = rankedPlaces
    .map((item) => backgrounds.find((place) => place.id === item.id))
    .filter((item): item is CineBackground => Boolean(item))
    .filter((item) => !placeQuery.trim() || item.name.toLowerCase().includes(placeQuery.trim().toLowerCase()));
  const relevantProps = props.filter((item) => scene?.propIds?.includes(item.id) || (scene && (scene.shot.action || "").toLowerCase().includes(item.name.toLowerCase())));

  return (
    <div>
      <div className="head">
        <div>
          <p className="note">{visible.length} planos · {seconds} s · {readyCount} listos</p>
          <div className="filters">
            <button type="button" aria-current={!list ? "page" : undefined} onClick={() => setList(false)}>Galería</button>
            <button type="button" aria-current={list ? "page" : undefined} onClick={() => setList(true)}>Lista</button>
            <label className="note">Tamaño
              <select aria-label="Tamaño de miniaturas" className="plain" value={density} onChange={(event) => { setDensity(event.target.value as typeof density); setList(false); }}>
                <option value="2">Grande</option>
                <option value="3">Media</option>
                <option value="4">Cuadrícula</option>
                <option value="compact">Compacta</option>
              </select>
            </label>
          </div>
        </div>
        <div className="row">
          <div className="menu">
            <button type="button" className="ghost" aria-expanded={exportOpen} onClick={() => setExportOpen((value) => !value)}>Exportar</button>
            {exportOpen ? (
              <div className="menu-list" role="menu">
                <button type="button" onClick={() => { setExportOpen(false); void download("compact"); }}>PDF</button>
                <button type="button" onClick={() => { setExportOpen(false); void download("detailed"); }}>PDF plano</button>
                <button type="button" onClick={() => { setExportOpen(false); void download("zip"); }}>ZIP</button>
              </div>
            ) : null}
          </div>
          <button type="button" className="primary" onClick={() => { onPrepare?.(); setSummary(true); }}>Preparar storyboard</button>
        </div>
      </div>
      {message && !scene ? <p className="note">{message}</p> : null}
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
        <div className={`story-layout${scene ? " open" : ""}${wide ? " wide" : ""}`}>
        <div className={`board d-${density}`}>
          {visible.map((item) => {
            const shotRole = primary(item);
            const shotImage = srcOf(getEffectiveCineFrameAsset(item.frames[shotRole]));
            const sketch = srcOf(item.compositionPanel?.assetId);
            const state = cardState(item);
            return (
              <button type="button" key={item.id} className={`frame${scene?.id === item.id ? " on" : ""}${picked.includes(item.id) ? " picked" : ""}`} onClick={() => { setSelected(item.id); setFrameRole(shotRole); setControlIndex(undefined); setAdvanced(false); }}>
                {shotImage ? <img src={shotImage} alt="" /> : <span className="missing">{state}</span>}
                {!shotImage && sketch ? <span className="note">Esquema</span> : null}
                <span className="meta"><b onClick={(event) => { event.stopPropagation(); setPicked((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]); }}>{item.order}</b><em>{item.durationSeconds ?? item.shot.durationSeconds ?? "—"} s · {state}</em><strong>{shortTitle(item)}</strong></span>
              </button>
            );
          })}
        </div>
      {scene ? (
        <aside className="inspector">
          <div className="shot-head">
            <div className="row">
              <h2>Plano {scene.order}</h2>
              <span className="note">{scene.durationSeconds ?? scene.shot.durationSeconds ?? "—"} s · {cardState(scene)}</span>
              <span className="spacer" />
              <button type="button" className="ghost" disabled={index <= 0} onClick={() => { const next = visible[index - 1]; if (next) { setSelected(next.id); setFrameRole(primary(next)); } }}>Anterior</button>
              <button type="button" className="ghost" disabled={index < 0 || index >= visible.length - 1} onClick={() => { const next = visible[index + 1]; if (next) { setSelected(next.id); setFrameRole(primary(next)); } }}>Siguiente</button>
              <button type="button" className="ghost" onClick={() => setWide((value) => !value)}>{wide ? "Reducir" : "Ampliar"}</button>
              <button type="button" className="icon" aria-label="Cerrar plano" onClick={() => setSelected("")}>×</button>
            </div>
            <button type="button" className="primary" disabled={Boolean(generatingTarget) || Boolean(frameRequest?.blocked)} onClick={() => image ? onApprove(scene, role) : onGenerate(scene, role)}>
              {generatingTarget ? "Generando" : image ? "Aprobar fotograma" : "Generar fotograma"}
            </button>
            {frameRequest?.blocked ? <p className="note">{frameRequest.blocked}</p> : null}
            {message ? <p className="note">{message}</p> : null}
          </div>
          {image ? <button type="button" onClick={() => setZoom(image)}><img src={image} alt="Fotograma generado" style={{ width: "100%", aspectRatio: "16/9", objectFit: "contain", background: "#000" }} /></button> : <p className="note">{cardState(scene)}. {scheme ? "El esquema de abajo es solo composición." : "Prepara el plano y genera el fotograma."}</p>}
          {image ? (
            <div className="row">
              <button type="button" className="ghost" onClick={() => onGenerate(scene, role)}>Regenerar</button>
              {image ? <a className="ghost" href={image} download={`plano-${scene.order}.png`}>Descargar</a> : null}
              {onReplace ? <label className="ghost">Sustituir<input aria-label="Sustituir fotograma" type="file" accept="image/*" className="is-hidden" onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => onReplace(scene, role, String(reader.result || ""));
                reader.readAsDataURL(file);
              }} /></label> : null}
              <button type="button" className="ghost" disabled={!image} onClick={() => image && setZoom(image)}>Ampliar</button>
            </div>
          ) : null}
          {image && onCorrect ? (
            <label className="block">Corregir con IA
              <input aria-label="Corrección del fotograma" value={correction} onChange={(event) => setCorrection(event.target.value)} placeholder="Mantén la composición y corrige el rostro para que coincida con Lara" />
            </label>
          ) : null}
          {image && onCorrect ? <button type="button" className="ghost" disabled={!correction.trim() || Boolean(generatingTarget)} onClick={() => { onCorrect(scene, role, correction.trim(), controlIndex); setCorrection(""); }}>Aplicar corrección</button> : null}
          <h3>Personajes</h3>
          <div className="portraits">
            {scene.characters.map((id) => {
              const person = characters.find((item) => item.id === id);
              const face = srcOf(libraryMaster(person).assetId);
              return <button type="button" key={id} className="portrait" onClick={() => onUpdateShot?.(scene.id, { characters: scene.characters.filter((item) => item !== id), castLocked: true })}>{face ? <img src={face} alt="" /> : <span className="missing">{person?.name || "Personaje"}</span>}<span>{person?.name}</span></button>;
            })}
          </div>
          <div className="portraits">
            {characters.filter((item) => !scene.characters.includes(item.id)).slice(0, 8).map((item) => {
              const face = srcOf(libraryMaster(item).assetId);
              return <button type="button" key={item.id} className="portrait" onClick={() => onUpdateShot?.(scene.id, { characters: [...scene.characters, item.id], castLocked: true })}>{face ? <img src={face} alt="" /> : <span className="missing">{item.name}</span>}<span>{item.name}</span></button>;
            })}
          </div>
          <h3>Decorado</h3>
          <input aria-label="Buscar decorado" value={placeQuery} onChange={(event) => setPlaceQuery(event.target.value)} placeholder="Buscar" />
          <div className="place-grid">
            {shownPlaces.slice(0, 8).map((item) => {
              const thumb = srcOf(libraryMaster(item).assetId);
              return <button type="button" key={item.id} className={scene.backgroundId === item.id ? "place on" : "place"} onClick={() => (onUpdateShot ? onUpdateShot(scene.id, { backgroundId: item.id, placeLocked: true }) : onAssignLocation?.(scene.id, item.id))}><span>{thumb ? <img src={thumb} alt="" /> : item.name}</span><strong>{item.name}</strong><em>{item.type === "exterior" ? "Exterior" : item.type === "interior" ? "Interior" : ""}</em></button>;
            })}
          </div>
          {relevantProps.length ? <h3>Atrezo</h3> : null}
          {relevantProps.length ? (
            <div className="portraits">
              {relevantProps.map((item) => {
                const thumb = srcOf(libraryMaster(item).assetId);
                return <figure key={item.id}>{thumb ? <img src={thumb} alt="" /> : <span className="missing">{item.name}</span>}<figcaption>{item.name}</figcaption></figure>;
              })}
            </div>
          ) : null}
          <h3>Referencias de este plano</h3>
          <p className="note">Estas imágenes son las que recibe el modelo.</p>
          <div className="thumbs">
            {frameRequest?.references.map((item) => (
              <figure key={`${item.kind}-${item.id}`}>
                {srcOf(item.assetId) ? <img src={srcOf(item.assetId)} alt="" /> : <span className="missing">{item.label}</span>}
                <figcaption>{item.label} · {item.kind === "character" ? "Personaje" : item.kind === "location" ? "Decorado" : item.kind === "style" ? "Estilo" : item.kind === "composition" ? "Composición" : item.kind === "prop" ? "Objeto" : "Continuidad"}</figcaption>
              </figure>
            ))}
          </div>
          {frameRequest?.omitted.length ? <p className="note">No se envían: {frameRequest.omitted.join(", ")}.</p> : null}
          {scheme ? <figure><img src={scheme} alt="Esquema original" style={{ width: "100%", maxHeight: 140, objectFit: "contain", background: "#111" }} /><figcaption className="note">Esquema original · página {scene.compositionPanel?.page} · no es el fotograma ni el estilo</figcaption></figure> : null}
          <button type="button" className="fold" aria-expanded={advanced} onClick={() => setAdvanced((value) => !value)}>Acción, locución y ajustes</button>
          {advanced ? (
            <div>
              <p>{scene.shot.action || scene.visualSummary}</p>
              <p className="note">{CINE_SHOT_LABELS[scene.shot.shotType]} · {CINE_CAMERA_MOVEMENT_LABELS[scene.shot.cameraMovementType ?? "none"]}</p>
              <p className="note">{scene.voiceOver || "Sin locución"}</p>
              {scene.document?.postNotes ? <p className="note">Posproducción: {scene.document.postNotes}</p> : null}
              {shotPlan?.doubts.map((doubt) => <p key={doubt} className="note">{doubt}</p>)}
              <button type="button" className="fold" aria-expanded={prompt} onClick={() => setPrompt((value) => !value)}>Prompt</button>
              {prompt ? <p className="note">{frame?.prompt || frameRequest?.prompt || "El prompt se prepara al generar."}</p> : null}
              {frame?.versions?.length ? <div className="thumbs">{frame.versions.map((version) => <figure key={version.id}><button type="button" onClick={() => { if (version.assetId) onReplace?.(scene, role, version.assetId); }}>{srcOf(version.assetId) ? <img src={srcOf(version.assetId)} alt="" /> : <span className="missing">Versión</span>}</button><figcaption>Versión</figcaption></figure>)}</div> : null}
            </div>
          ) : null}
        </aside>
      ) : null}
        </div>
      )}
      {zoom ? (
        <div className="dialog" role="dialog" aria-label="Fotograma ampliado" onClick={() => setZoom(null)}>
          <img src={zoom} alt="Fotograma ampliado" />
        </div>
      ) : null}
      {summary ? (
        <div className="dialog" role="dialog" aria-label="Preparación del storyboard">
          <article>
            <h2>Storyboard preparado</h2>
            <p className="note">{readyCount} planos listos · {decisions.length ? `${decisions.length} decisiones` : "Nada que decidir"}. No se ha generado ninguna imagen.</p>
            {decisions.map((item) => <p key={item.id} className="note">{item.label}</p>)}
            {placeDecision ? (
              <div className="place-grid">
                {backgrounds.filter((item) => item.type !== "exterior" && item.type !== "natural").slice(0, 8).map((item) => {
                  const thumb = srcOf(libraryMaster(item).assetId);
                  return <button type="button" key={item.id} className="place" onClick={() => onApplyPlace?.(placeDecision.sceneIds, item.id)}>{thumb ? <img src={thumb} alt="" /> : <span>{item.name}</span>}<strong>{item.name}</strong><em>{item.type === "interior" ? "Interior" : ""}</em></button>;
                })}
              </div>
            ) : null}
            <div className="row">
              <button type="button" className="ghost" onClick={() => setSummary(false)}>Cerrar</button>
              <button type="button" className="primary" disabled={Boolean(generatingTarget) || decisions.length > 0} onClick={() => { setSummary(false); setBriefing(true); }}>Generar preparados</button>
            </div>
          </article>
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
