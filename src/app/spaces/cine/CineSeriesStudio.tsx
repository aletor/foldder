"use client";

import React, { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import "./cine-cinematic.css";
import {
  readActiveCineChapter,
  type CineNodeData,
  type CineScene,
} from "../cine-types";
import { libraryMaster, type LibraryGenerateRequest } from "../cine-library";
import {
  approveChapterLevel,
  chapterPhaseLabel,
  chapterProgress,
  createCineChapter,
  deleteCineChapter,
  duplicateCineChapter,
  reorderCineChapters,
  restoreChapterPlan,
} from "../cine-chapters";
import { canRevertCineSeries, renameActiveCineChapter, renameCineSeries, revertCineSeriesToIndividual, selectCineChapter } from "../cine-series-setup";
import { getEffectiveCineFrameAsset } from "../cine-engine";
import { productionIssues } from "../cine-composition";
import { CineChapterScriptPanel, documentFromFile, ScriptProposalPicker } from "./CineChapterScriptPanel";
import { installSelectedProposals } from "../cine-script";
import { readProductionDocument } from "../cine-script-structure";
import type { CineScriptDocument } from "../cine-types";
import { CineLibraryBoard } from "./CineLibraryBoard";
import { CineUniverseDirection } from "./CineUniverseDirection";
import { CineUniverseImportReview } from "./CineUniverseImportReview";
import { readUniverseFiles } from "./cine-universe-files";
import { proposeUniverseImport, type UniverseExtractImage } from "../cine-universe-import";
import { applyUniverseVision, itemWasAnalyzed, planUniverseVisionBatches, universeVisionBody, universeVisionCandidates, universeVisionScope, UNIVERSE_VISION_ROUTE } from "../cine-universe-vision";

type Screen = "home" | "direction" | "characters" | "locations" | "props" | "voices" | "references" | "chapter" | "import";
type ChapterSurface = "script" | "storyboard" | "video";
type UniverseSection = "characters" | "locations" | "props" | "voices" | "references";

async function assetToDataUrl(assetId: string): Promise<string | null> {
  if (assetId.startsWith("data:image")) return assetId;
  if (!/^(https?:|\/)/.test(assetId)) return null;
  try {
    const response = await fetch(assetId);
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) return null;
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function srcOf(assetId?: string) {
  if (!assetId) return undefined;
  return /^(https?:|data:|blob:|\/)/.test(assetId) ? assetId : undefined;
}

function sceneStill(scene?: CineScene) {
  if (!scene) return undefined;
  const role = scene.framesMode === "start_end" ? "start" : "single";
  return srcOf(getEffectiveCineFrameAsset(scene.frames[role]));
}

function Icon({ name }: { name: "menu" | "close" | "more" | "home" | "eye" | "user" | "place" | "box" | "wave" | "grid" }) {
  const common = { width: 15, height: 15, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.2 };
  if (name === "menu") return <svg {...common}><path d="M2 4h12M2 8h12M2 12h12" /></svg>;
  if (name === "close") return <svg {...common}><path d="M4 4l8 8M12 4l-8 8" /></svg>;
  if (name === "more") return <svg {...common}><path d="M3 8h.01M8 8h.01M13 8h.01" strokeWidth="2" /></svg>;
  if (name === "home") return <svg {...common}><path d="M2 7l6-4 6 4v6H2z" /></svg>;
  if (name === "eye") return <svg {...common}><path d="M1 8s3-4 7-4 7 4 7 4-3 4-7 4-7-4-7-4z" /><circle cx="8" cy="8" r="2" /></svg>;
  if (name === "user") return <svg {...common}><circle cx="8" cy="6" r="2.2" /><path d="M3.5 13c.6-2 2.2-3 4.5-3s3.9 1 4.5 3" /></svg>;
  if (name === "place") return <svg {...common}><path d="M8 14s4-3.4 4-7a4 4 0 1 0-8 0c0 3.6 4 7 4 7z" /><circle cx="8" cy="7" r="1.2" /></svg>;
  if (name === "box") return <svg {...common}><path d="M2 5l6-3 6 3-6 3zM2 5v6l6 3 6-3V5" /></svg>;
  if (name === "wave") return <svg {...common}><path d="M2 8h2l1.5-3 2 6 2-4 1.5 1H14" /></svg>;
  return <svg {...common}><path d="M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z" /></svg>;
}

export function CineSeriesStudio({
  data,
  onChange,
  onClose,
  onGenerate,
  libraryFocus,
  chapterWorkspace,
}: {
  data: CineNodeData;
  onChange: (next: CineNodeData) => void;
  onClose: () => void;
  onGenerate?: (request: LibraryGenerateRequest) => void;
  libraryFocus?: { section: UniverseSection | "direction"; id: string } | null;
  chapterWorkspace?: (surface: "storyboard" | "video") => React.ReactNode;
}) {
  const chapters = data.chapters ?? [];
  const active = readActiveCineChapter(data);
  const pendingImport = data.universe?.importProposals?.some((item) => item.status === "pending_review") ?? false;
  const latestProposal = [...(data.universe?.importProposals ?? [])].reverse().find((proposal) => proposal.status !== "discarded");
  const pendingItems = latestProposal?.items.filter((item) => item.assetId && item.disposition !== "discard" && !itemWasAnalyzed(item)) ?? [];
  const pendingScope = universeVisionScope(pendingItems.length);
  const [screen, setScreen] = useState<Screen>(libraryFocus ? (libraryFocus.section === "direction" ? "direction" : libraryFocus.section) : pendingImport ? "import" : data.studioPlace?.screen ?? "home");
  const [chapterSurface, setChapterSurface] = useState<ChapterSurface>(data.studioPlace?.surface ?? "storyboard");
  const [navOpen, setNavOpen] = useState(true);
  const [seriesTitle, setSeriesTitle] = useState(data.seriesTitle || "Serie");
  const [seriesDescription, setSeriesDescription] = useState(data.seriesDescription || "");
  const [saveLabel, setSaveLabel] = useState("");
  const [chapterTitle, setChapterTitle] = useState(active?.title || "");
  const [menu, setMenu] = useState(false);
  const [deleteChapterId, setDeleteChapterId] = useState<string | null>(null);
  const [revertOpen, setRevertOpen] = useState(false);
  const [importError, setImportError] = useState("");
  const [readingImport, setReadingImport] = useState(false);
  const [scriptOffer, setScriptOffer] = useState<CineScriptDocument | null>(null);
  const scriptFileRef = useRef<HTMLInputElement>(null);
  const [analyzingVision, setAnalyzingVision] = useState(false);
  const [visionStatus, setVisionStatus] = useState("");
  const [completeOpen, setCompleteOpen] = useState(false);
  const universeFileRef = useRef<HTMLInputElement>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const issues = productionIssues(data);
  useEffect(() => {
    const onSave = (event: Event) => {
      const detail = (event as CustomEvent<{ state?: string; message?: string }>).detail;
      if (detail?.state === "saving") setSaveLabel("Guardando");
      else if (detail?.state === "saved" || detail?.state === "idle") setSaveLabel("Guardado");
      else if (detail?.state) setSaveLabel(detail.message || "No se ha guardado");
    };
    window.addEventListener("foldder-save-health", onSave);
    return () => window.removeEventListener("foldder-save-health", onSave);
  }, []);
  useEffect(() => {
    const current = dataRef.current;
    const chapterId = readActiveCineChapter(current)?.id;
    const place = current.studioPlace;
    if (place?.screen === screen && place.chapterId === chapterId && place.surface === chapterSurface) return;
    onChange({ ...current, studioPlace: { screen, chapterId, surface: chapterSurface } });
  }, [chapterSurface, onChange, screen]);
  const reversible = canRevertCineSeries(data);
  const cover = srcOf(data.coverAssetId)
    || srcOf(libraryMaster(data.universe?.locations[0] ?? { references: [] }).assetId)
    || srcOf(libraryMaster(data.universe?.characters[0] ?? { references: [] }).assetId)
    || sceneStill(chapters[0]?.scenes[0]);

  useEffect(() => {
    if (!libraryFocus) return;
    setScreen(libraryFocus.section === "direction" ? "direction" : libraryFocus.section);
  }, [libraryFocus]);
  useEffect(() => { setSeriesTitle(data.seriesTitle || "Serie"); }, [data.seriesTitle]);
  useEffect(() => { setChapterTitle(active?.title || ""); }, [active?.id, active?.title]);

  const commitSeriesTitle = () => {
    const next = renameCineSeries(data, seriesTitle);
    if (next === data) setSeriesTitle(data.seriesTitle || "Serie");
    else onChange(next);
  };
  const commitChapterTitle = () => {
    if (!active) return;
    const next = renameActiveCineChapter(data, active.id, chapterTitle);
    if (next === data) setChapterTitle(active.title);
    else onChange(next);
  };
  const openChapter = (id: string) => {
    if (active?.id !== id) onChange(selectCineChapter(data, id));
    const chapter = chapters.find((item) => item.id === id);
    setChapterSurface(chapter?.approvals.planning === "approved" && chapter.scenes.length ? "storyboard" : "script");
    setScreen("chapter");
    setMenu(false);
  };
  const openUniverseFile = () => universeFileRef.current?.click();
  const readScriptFiles = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (!files.length || readingImport) return;
    setReadingImport(true);
    setImportError("");
    let next = data;
    try {
      for (const file of files) {
        const extracted = await documentFromFile(file);
        const read = readProductionDocument(extracted);
        if (read.proposals.length > 1) {
          setScriptOffer(extracted);
          continue;
        }
        if (!read.valid) {
          setImportError(read.reason || "No he podido interpretar el documento.");
          continue;
        }
        next = installSelectedProposals(next, extracted, read.proposals.map((proposal) => proposal.key));
      }
      if (next !== data) {
        onChange(next);
        setScreen("chapter");
        setChapterSurface("script");
      }
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "No he podido leer el guion.");
    } finally {
      setReadingImport(false);
      if (scriptFileRef.current) scriptFileRef.current.value = "";
    }
  };
  const readUniverseFile = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (!files.length || readingImport) return;
    setReadingImport(true);
    setImportError("");
    try {
      const extracted = await readUniverseFiles(files);
      if (!extracted.images.length) throw new Error("No he encontrado imágenes separables. Puedes importarlas una a una.");
      onChange(proposeUniverseImport(data, extracted));
      setScreen("import");
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "No se ha podido leer el documento.");
    } finally {
      setReadingImport(false);
      if (universeFileRef.current) universeFileRef.current.value = "";
    }
  };
  const knownNames = (current: CineNodeData, proposalId: string) => {
    const proposal = current.universe?.importProposals?.find((item) => item.id === proposalId);
    return [
      ...(proposal?.items.filter(itemWasAnalyzed).map((item) => item.name) ?? []),
      ...(current.universe?.characters ?? []).map((card) => card.name),
      ...(current.universe?.locations ?? []).map((card) => card.name),
      ...(current.universe?.props ?? []).map((card) => card.name),
    ];
  };
  const runVisionBatches = async (proposalId: string, images: UniverseExtractImage[], pages: Array<{ page: number; text: string }>) => {
    const { batches, waiting } = planUniverseVisionBatches(images);
    if (!batches.length) throw new Error("No hay imágenes preparadas para analizar.");
    let current = dataRef.current;
    for (let index = 0; index < batches.length; index += 1) {
      setVisionStatus(`Lote ${index + 1} de ${batches.length}. Si se detiene, no se repite.`);
      const response = await fetch(UNIVERSE_VISION_ROUTE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(universeVisionBody(current, batches[index] ?? [], pages, knownNames(current, proposalId))),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string; reading?: unknown };
      if (!response.ok || !payload.reading) {
        const done = index > 0 ? ` Los ${index} lotes anteriores se conservan.` : "";
        throw new Error(`${payload.error || "El análisis se ha detenido."}${done} No se reintenta.`);
      }
      current = applyUniverseVision(current, proposalId, payload.reading);
      onChange(current);
    }
    setVisionStatus(waiting.length ? `${waiting.length} imágenes superan el límite y siguen pendientes de clasificación.` : "Análisis terminado. Revisa el resultado antes de guardarlo.");
  };
  const analyzeUniverse = async () => {
    if (analyzingVision) return;
    const proposal = dataRef.current.universe?.importProposals?.find((item) => item.status === "pending_review");
    if (!proposal) {
      flushSync(() => setImportError("No hay una propuesta pendiente para analizar."));
      return;
    }
    const images: UniverseExtractImage[] = universeVisionCandidates(proposal.items.filter((item) => !itemWasAnalyzed(item)));
    if (!images.length) {
      flushSync(() => setImportError("No quedan imágenes nuevas. Las ya leídas no se vuelven a enviar."));
      return;
    }
    flushSync(() => {
      setAnalyzingVision(true);
      setImportError("");
      setVisionStatus("Preparando los lotes.");
    });
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => resolve());
      else setTimeout(resolve, 0);
    });
    try {
      await runVisionBatches(proposal.id, images, proposal.pageNotes ?? []);
      flushSync(() => setImportError(""));
    } catch (error) {
      flushSync(() => {
        setImportError(error instanceof Error ? error.message : "El análisis se ha detenido. No se reintenta.");
      });
    } finally {
      flushSync(() => setAnalyzingVision(false));
    }
  };
  const completeUniverse = async () => {
    if (analyzingVision) return;
    const proposal = [...(dataRef.current.universe?.importProposals ?? [])].reverse().find((item) => item.items.some((entry) => entry.assetId && !itemWasAnalyzed(entry)));
    if (!proposal) {
      setImportError("No hay recursos pendientes de clasificación.");
      return;
    }
    const pending = proposal.items.filter((item) => item.assetId && item.disposition !== "discard" && !itemWasAnalyzed(item));
    flushSync(() => {
      setCompleteOpen(false);
      setAnalyzingVision(true);
      setImportError("");
      setVisionStatus("Preparando las imágenes pendientes.");
    });
    const images: UniverseExtractImage[] = [];
    const missed: string[] = [];
    for (const item of pending) {
      const dataUrl = await assetToDataUrl(item.assetId || "");
      if (!dataUrl || item.provenance?.image == null) {
        missed.push(item.name);
        continue;
      }
      images.push({
        page: item.provenance.page ?? item.page ?? 1,
        index: item.provenance.image,
        x: item.provenance.x ?? 0,
        y: item.provenance.y ?? 0,
        w: item.provenance.w ?? 1,
        h: item.provenance.h ?? 1,
        width: 1,
        height: 1,
        assetId: dataUrl,
        deferred: item.kind === "storyboard",
      });
    }
    if (!images.length) {
      flushSync(() => {
        setAnalyzingVision(false);
        setImportError(missed.length ? `No he podido preparar ${missed.length} imágenes. No se ha hecho ninguna llamada.` : "No hay imágenes pendientes.");
      });
      return;
    }
    try {
      await runVisionBatches(proposal.id, images, proposal.pageNotes ?? []);
      if (missed.length) setImportError(`${missed.length} imágenes no se han podido preparar y siguen pendientes. No se han cobrado.`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "El análisis se ha detenido. No se reintenta.");
    } finally {
      flushSync(() => setAnalyzingVision(false));
    }
  };

  const counts = {
    characters: data.universe?.characters.length ?? 0,
    locations: data.universe?.locations.length ?? 0,
    props: data.universe?.props.length ?? 0,
  };

  return (
    <div className="cine-ux" data-foldder-studio-panel data-foldder-cine-studio data-cine-series-studio role="dialog" aria-modal="true" aria-label="Cine serie">
      <header className="top">
        <button type="button" className="icon" aria-label={navOpen ? "Plegar navegación" : "Mostrar navegación"} onClick={() => setNavOpen((value) => !value)}><Icon name="menu" /></button>
        <span className="mark">Cine</span>
        <input data-cine-series-title aria-label="Nombre de la serie" value={seriesTitle} onChange={(event) => setSeriesTitle(event.target.value)} onBlur={commitSeriesTitle} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        <span className="spacer" />
        <span className="note" data-cine-save-state>{saveLabel}</span>
        {reversible ? <button type="button" className="text-btn" data-cine-revert onClick={() => setRevertOpen(true)}>Individual</button> : null}
        <button type="button" className="icon" aria-label="Cerrar estudio" onClick={onClose}><Icon name="close" /></button>
      </header>
      <div className="body">
        {navOpen ? (
          <nav className="nav" aria-label="Cine">
            <div className="nav-fixed">
              <p>Producción</p>
              <button type="button" className={screen === "home" ? "on" : ""} onClick={() => setScreen("home")}><Icon name="home" />Resumen</button>
              <p>Universo</p>
              <button type="button" className={screen === "direction" ? "on" : ""} onClick={() => setScreen("direction")}><Icon name="eye" />Dirección artística</button>
              <button type="button" data-cine-universe-section="characters" className={screen === "characters" ? "on" : ""} onClick={() => setScreen("characters")}><Icon name="user" />Personajes</button>
              <button type="button" data-cine-universe-section="locations" className={screen === "locations" ? "on" : ""} onClick={() => setScreen("locations")}><Icon name="place" />Localizaciones</button>
              <button type="button" data-cine-universe-section="props" className={screen === "props" ? "on" : ""} onClick={() => setScreen("props")}><Icon name="box" />Atrezo</button>
              <button type="button" data-cine-universe-section="voices" className={screen === "voices" ? "on" : ""} onClick={() => setScreen("voices")}><Icon name="wave" />Voces</button>
              <button type="button" data-cine-universe-section="references" className={screen === "references" ? "on" : ""} onClick={() => setScreen("references")}><Icon name="grid" />Referencias</button>
              <p>Capítulos</p>
            </div>
            <div className="chapters" data-cine-chapter-list>
              {chapters.map((chapter) => (
                <button type="button" key={chapter.id} data-cine-chapter-id={chapter.id} className={screen === "chapter" && active?.id === chapter.id ? "on" : ""} onClick={() => openChapter(chapter.id)}>
                  <i>{String(chapter.order).padStart(2, "0")}</i>
                  <span>{chapter.title}</span>
                  <em>{chapter.scenes.length ? `${chapterProgress(chapter).shots} planos` : "Sin guion"}</em>
                </button>
              ))}
              <button type="button" className="add" onClick={() => { onChange(createCineChapter(data)); setScreen("chapter"); setChapterSurface("script"); }}>Nuevo capítulo</button>
            </div>
          </nav>
        ) : null}
        <main className="stage">
          {screen === "home" ? (
            <section className="home">
              {scriptOffer ? (
                <ScriptProposalPicker document={scriptOffer} onConfirm={(keys) => {
                  onChange(installSelectedProposals(data, scriptOffer, keys));
                  setScriptOffer(null);
                  setScreen("chapter");
                  setChapterSurface("script");
                }} />
              ) : null}
              {!chapters.length && counts.characters === 0 ? (
                <div className="drop">
                  <h1>Empieza la serie</h1>
                  <p>Importa un documento de dirección o crea el primer capítulo. No hace falta completar todas las fichas antes del guion.</p>
                  <div className="row">
                    <button type="button" className="primary" onClick={() => scriptFileRef.current?.click()}>Importar guiones</button>
                    <button type="button" className="ghost" onClick={openUniverseFile}>Importar referencias</button>
                    {pendingItems.length && !pendingImport ? <button type="button" className="ghost" disabled={analyzingVision} onClick={() => setCompleteOpen(true)}>Completar análisis del universo</button> : null}
                    <button type="button" className="ghost" onClick={() => setScreen("characters")}>Importar imágenes</button>
                    {pendingImport ? <button type="button" className="ghost" onClick={() => setScreen("import")}>Revisar universo</button> : null}
                    <button type="button" className="ghost" onClick={() => { onChange(createCineChapter(data)); setScreen("chapter"); setChapterSurface("script"); }}>Crear el primer capítulo</button>
                  </div>
                  {readingImport ? <p className="note">Leyendo el documento. No se genera ninguna imagen.</p> : null}
                  {importError ? <p className="note">{importError}</p> : null}
                </div>
              ) : (
                <>
                  <button type="button" className="hero" onClick={() => { const id = active?.id || chapters[0]?.id; if (id) openChapter(id); }}>
                    {cover ? <img src={cover} alt="" /> : <span className="bare-hero">Sin imagen de portada</span>}
                    <span className="hero-copy">
                      <p className="kicker">Serie · {data.universe?.visualDirection?.aspectRatio || data.visualDirection.aspectRatio}</p>
                      <h1>{seriesTitle || "Serie"}</h1>
                      <p>{data.seriesDescription || `${plural(counts.characters, "personaje", "personajes")} · ${plural(counts.locations, "localización", "localizaciones")} · ${plural(counts.props, "objeto", "objetos")} · ${plural(chapters.length, "capítulo", "capítulos")}`}</p>
                      {chapters[0] ? <span className="primary">Continuar producción</span> : null}
                    </span>
                  </button>
                  <div className="chapter-row">
                    {chapters.map((chapter) => {
                      const progress = chapterProgress(chapter);
                      const still = sceneStill(chapter.scenes[0]);
                      return (
                        <button type="button" key={chapter.id} className={still ? "tile" : "tile bare"} onClick={() => openChapter(chapter.id)}>
                          {still ? <img src={still} alt="" /> : <span className="bare-face">Sin imagen</span>}
                          <span><b>{String(chapter.order).padStart(2, "0")}</b><strong>{chapter.title}</strong><em>{progress.shots ? `${progress.duration} s · ${chapterPhaseLabel(chapter)}` : chapterPhaseLabel(chapter)}</em></span>
                        </button>
                      );
                    })}
                  </div>
                  <label className="note">Descripción
                    <input aria-label="Descripción de la producción" value={seriesDescription} onChange={(event) => setSeriesDescription(event.target.value)} onBlur={() => { if ((data.seriesDescription || "") !== seriesDescription.trim()) onChange({ ...data, seriesDescription: seriesDescription.trim() }); }} style={{ display: "block", width: "min(640px, 100%)", background: "transparent", border: 0, borderBottom: "1px solid #252525" }} />
                  </label>
                  <label className="ghost">Cambiar portada
                    <input aria-label="Cambiar portada" type="file" accept="image/*" className="is-hidden" onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => onChange({ ...dataRef.current, coverAssetId: String(reader.result || "") });
                      reader.readAsDataURL(file);
                    }} />
                  </label>
                  {issues.length ? (
                    <section>
                      <h2>Pendientes</h2>
                      {issues.slice(0, 8).map((issue) => (
                        <button type="button" key={issue.id} className="text-btn" onClick={() => {
                          if ((issue.surface === "script" || issue.surface === "storyboard") && issue.chapterId) {
                            if (readActiveCineChapter(data)?.id !== issue.chapterId) onChange(selectCineChapter(data, issue.chapterId));
                            setChapterSurface(issue.surface);
                            setScreen("chapter");
                            return;
                          }
                          if (issue.surface === "characters" || issue.surface === "locations" || issue.surface === "props") setScreen(issue.surface);
                        }}>{issue.tone === "block" ? "Bloqueo" : "Aviso"} · {issue.text}</button>
                      ))}
                    </section>
                  ) : null}
                  <div className="row">
                    <button type="button" className="primary" onClick={() => scriptFileRef.current?.click()}>Importar guiones</button>
                    <button type="button" className="ghost" onClick={openUniverseFile}>Importar referencias</button>
                    {pendingItems.length && !pendingImport ? <button type="button" className="ghost" disabled={analyzingVision} onClick={() => setCompleteOpen(true)}>Completar análisis del universo</button> : null}
                    {pendingImport ? <button type="button" className="ghost" onClick={() => setScreen("import")}>Revisar universo</button> : null}
                    {readingImport ? <p className="note">Leyendo el documento. No se genera ninguna imagen.</p> : null}
                    {importError ? <p className="note">{importError}</p> : null}
                  </div>
                </>
              )}
            </section>
          ) : null}
          {screen === "direction" ? <CineUniverseDirection data={data} onChange={onChange} /> : null}
          {screen === "characters" || screen === "locations" || screen === "props" || screen === "voices" || screen === "references" ? (
            <CineLibraryBoard data={data} section={screen} focusId={libraryFocus?.section === screen ? libraryFocus.id : null} onChange={onChange} onGenerate={onGenerate} onImportUniverse={openUniverseFile} />
          ) : null}
          {screen === "chapter" && active ? (
            <>
              <div className="chapter-head">
                <div>
                  <input aria-label="Nombre del capítulo" data-cine-chapter-title value={chapterTitle} onChange={(event) => setChapterTitle(event.target.value)} onBlur={commitChapterTitle} style={{ background: "transparent", border: 0, fontFamily: '"Passion One", sans-serif', fontSize: 36, width: "100%" }} />
                  <p data-cine-chapter-status>{active.scenes.length ? `${chapterProgress(active).shots} planos · ${chapterProgress(active).duration} s · ${chapterPhaseLabel(active)}` : chapterPhaseLabel(active)}</p>
                </div>
                <button type="button" className="ghost" aria-label="Acciones del capítulo" aria-expanded={menu} onClick={() => setMenu((value) => !value)}>Acciones</button>
                {menu ? (
                  <div className="menu" role="menu">
                    <button type="button" onClick={() => { setMenu(false); document.querySelector<HTMLInputElement>("[data-cine-chapter-title]")?.focus(); }}>Renombrar</button>
                    <button type="button" onClick={() => onChange(reorderCineChapters(data, active.id, -1))}>Subir</button>
                    <button type="button" onClick={() => onChange(reorderCineChapters(data, active.id, 1))}>Bajar</button>
                    <button type="button" onClick={() => onChange(duplicateCineChapter(data, active.id))}>Duplicar</button>
                    <button type="button" onClick={() => onChange(duplicateCineChapter(data, active.id, { copyMedia: true }))}>Duplicar con imágenes y vídeos</button>
                    <button type="button" onClick={() => onChange(approveChapterLevel(data, active.id, "planning"))}>Aprobar planificación</button>
                    <button type="button" onClick={() => onChange(approveChapterLevel(data, active.id, "frames"))}>Aprobar fotogramas</button>
                    <button type="button" onClick={() => onChange(approveChapterLevel(data, active.id, "video"))}>Aprobar vídeo</button>
                    {active.planArchive?.length ? <button type="button" onClick={() => onChange(restoreChapterPlan(data, active.id))}>Recuperar planificación</button> : null}
                    <button type="button" className="danger" onClick={() => { setMenu(false); setDeleteChapterId(active.id); }}>Eliminar</button>
                  </div>
                ) : null}
              </div>
              <div className="subnav" role="tablist">
                <button type="button" aria-current={chapterSurface === "script" ? "page" : undefined} onClick={() => setChapterSurface("script")}>Guion</button>
                <button type="button" aria-current={chapterSurface === "storyboard" ? "page" : undefined} onClick={() => setChapterSurface("storyboard")}>Storyboard</button>
                <button type="button" aria-current={chapterSurface === "video" ? "page" : undefined} onClick={() => setChapterSurface("video")}>Vídeo</button>
              </div>
              {chapterSurface === "script" ? <CineChapterScriptPanel data={data} onChange={onChange} onGenerate={onGenerate} /> : null}
              {chapterSurface !== "script" && !(active.scenes.length && (active.script.scriptMode !== "technical" || active.approvals.planning === "approved")) ? (
                <p className="note">Confirma la planificación antes de generar. Una lectura incompleta no abre imágenes ni vídeo.</p>
              ) : (
              <div className={chapterSurface === "script" ? "is-hidden" : undefined}>
                {chapterWorkspace?.(chapterSurface === "video" ? "video" : "storyboard")}
              </div>
              )}
            </>
          ) : null}
          {screen === "chapter" && !active ? <p className="note">Todavía no hay capítulos.</p> : null}
          {screen === "import" ? <CineUniverseImportReview data={data} onChange={onChange} onAnalyze={analyzeUniverse} analyzing={analyzingVision} message={importError} progress={visionStatus} /> : null}
          {visionStatus && screen !== "import" ? <p className="note" role="status">{visionStatus}</p> : null}
          {importError && screen !== "import" ? <p role="alert" style={{ color: "#f0b4b4" }}>{importError}</p> : null}
        </main>
      </div>
      <input ref={universeFileRef} className="is-hidden" type="file" multiple accept="application/pdf,.pdf,.docx,image/*" aria-label="Importar referencias" onChange={(event) => void readUniverseFile(event.target.files)} />
      <input ref={scriptFileRef} className="is-hidden" type="file" multiple accept=".pdf,.docx,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp" aria-label="Importar guiones" onChange={(event) => void readScriptFiles(event.target.files)} />
      {completeOpen ? (
        <div className="dialog" role="dialog" aria-label="Completar análisis del universo">
          <article style={{ width: "min(520px, 100%)" }}>
            <h2>Completar análisis del universo</h2>
            <p className="note">{pendingScope.covered} recursos pendientes en {pendingScope.calls} {pendingScope.calls === 1 ? "llamada" : "llamadas"} · estimación {pendingScope.usd.toFixed(4)} USD. Las fichas ya leídas no se envían. Si una llamada falla, no se repite.{pendingScope.waiting ? ` ${pendingScope.waiting} quedan fuera de este límite y seguirán pendientes.` : ""}</p>
            <p>{pendingItems.slice(0, 8).map((item) => item.name).join(", ")}{pendingItems.length > 8 ? ` y ${pendingItems.length - 8} más` : ""}</p>
            <div className="row">
              <button type="button" className="ghost" onClick={() => setCompleteOpen(false)}>Cancelar</button>
              <button type="button" className="primary" onClick={() => void completeUniverse()}>Confirmar análisis</button>
            </div>
          </article>
        </div>
      ) : null}
      {deleteChapterId ? (
        <div className="dialog" role="alertdialog" aria-label="Eliminar capítulo">
          <article>
            <p>Se elimina este capítulo. El universo y el material de los demás capítulos se quedan.</p>
            <div className="row">
              <button type="button" className="ghost" onClick={() => setDeleteChapterId(null)}>Cancelar</button>
              <button type="button" className="primary" onClick={() => { onChange(deleteCineChapter(data, deleteChapterId)); setDeleteChapterId(null); }}>Eliminar</button>
            </div>
          </article>
        </div>
      ) : null}
      {revertOpen ? (
        <div className="dialog" role="alertdialog" aria-label="Volver a producción individual">
          <article>
            <p>Esta serie vuelve a ser una producción individual. El universo y el capítulo de la copia se retiran. Los medios se quedan.</p>
            <div className="row">
              <button type="button" className="ghost" data-cine-revert-cancel onClick={() => setRevertOpen(false)}>Cancelar</button>
              <button type="button" className="primary" data-cine-revert-confirm onClick={() => { setRevertOpen(false); onChange(revertCineSeriesToIndividual(data)); }}>Volver</button>
            </div>
          </article>
        </div>
      ) : null}
    </div>
  );
}
