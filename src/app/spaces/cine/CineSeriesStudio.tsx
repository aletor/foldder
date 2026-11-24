"use client";

import React, { useEffect, useState } from "react";
import { FoldderStudioHeader } from "../FoldderStudioHeader";
import {
  CINE_STATUS_LABELS,
  readActiveCineChapter,
  type CineNodeData,
} from "../cine-types";
import { type LibraryGenerateRequest } from "../cine-library";
import {
  approveChapterLevel,
  associateChapterMention,
  chapterProgress,
  createCineChapter,
  deleteCineChapter,
  duplicateCineChapter,
  reorderCineChapters,
  restoreChapterPlan,
  updateCineChapter,
} from "../cine-chapters";
import { canRevertCineSeries, renameActiveCineChapter, renameCineSeries, revertCineSeriesToIndividual, selectCineChapter } from "../cine-series-setup";
import { CineChapterScriptPanel } from "./CineChapterScriptPanel";
import { CineLibraryBoard } from "./CineLibraryBoard";
import { CineUniverseDirection } from "./CineUniverseDirection";
import { PillButton, PrimaryButton, cx } from "./CineStudioChrome";

type SeriesZone = "universe" | "chapters";
type UniverseSection = "direction" | "characters" | "locations" | "props" | "voices" | "references";

const UNIVERSE_SECTIONS: Array<{ id: UniverseSection; label: string }> = [
  { id: "direction", label: "Dirección" },
  { id: "characters", label: "Personajes" },
  { id: "locations", label: "Localizaciones" },
  { id: "props", label: "Atrezo" },
  { id: "voices", label: "Voces" },
  { id: "references", label: "Referencias" },
];


function EmptyLine({ children }: { children: React.ReactNode }) {
  return <p className="py-16 text-center text-[11px] font-black uppercase tracking-[0.14em] text-white/35">{children}</p>;
}

function ChapterStatus({
  data,
  onChange,
  title,
  onTitle,
  onCommitTitle,
  onDelete,
}: {
  data: CineNodeData;
  onChange: (next: CineNodeData) => void;
  title: string;
  onTitle: (value: string) => void;
  onCommitTitle: () => void;
  onDelete: () => void;
}) {
  const active = readActiveCineChapter(data);
  if (!active) return null;
  const progress = chapterProgress(active);
  const universe = data.universe;
  return (
    <div className="border-b border-white/10 px-4 py-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[9px] font-black uppercase tracking-[0.12em] text-white/35">Capítulo {active.order}</div>
          <input
            data-cine-chapter-title
            aria-label="Nombre del capítulo"
            value={title}
            onChange={(event) => onTitle(event.target.value)}
            onBlur={onCommitTitle}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            className="mt-1 w-full bg-transparent text-lg font-semibold tracking-[-0.02em] text-white outline-none"
          />
        </div>
        <div className="text-right text-[10px] font-black uppercase tracking-[0.08em] text-white/45" data-cine-chapter-status>
          <div>{CINE_STATUS_LABELS[active.status]}</div>
          <div className="mt-1 text-white/30">{progress.shots} planos · {progress.duration} s · fotogramas {progress.frames}/{progress.shots} · vídeo {progress.videos}/{progress.shots}</div>
        </div>
      </div>
      <input
        aria-label="Descripción del capítulo"
        defaultValue={active.description || ""}
        key={`${active.id}-description`}
        placeholder="Descripción"
        onBlur={(event) => onChange(updateCineChapter(data, active.id, { description: event.target.value }))}
        className="mt-2 w-full bg-transparent text-sm text-white/70 outline-none placeholder:text-white/25"
      />
      <div className="mt-3 flex flex-wrap gap-3 text-[10px] font-black uppercase tracking-[0.08em] text-white/55">
        <button type="button" onClick={() => onChange(reorderCineChapters(data, active.id, -1))}>Subir</button>
        <button type="button" onClick={() => onChange(reorderCineChapters(data, active.id, 1))}>Bajar</button>
        <button type="button" onClick={() => onChange(duplicateCineChapter(data, active.id))}>Duplicar</button>
        <button type="button" onClick={() => onChange(duplicateCineChapter(data, active.id, { copyMedia: true }))}>Duplicar con medios</button>
        <button type="button" onClick={onDelete}>Eliminar</button>
        <button type="button" onClick={() => onChange(approveChapterLevel(data, active.id, "planning"))}>Aprobar planificación</button>
        <button type="button" onClick={() => onChange(approveChapterLevel(data, active.id, "frames"))}>Aprobar fotogramas</button>
        <button type="button" onClick={() => onChange(approveChapterLevel(data, active.id, "video"))}>Aprobar vídeo</button>
        {active.planArchive?.length ? <button type="button" onClick={() => onChange(restoreChapterPlan(data, active.id))}>Recuperar planificación</button> : null}
      </div>
      {active.planningStale ? <p className="mt-2 text-xs text-amber-100/80">El guion cambió. Analízalo de nuevo cuando quieras. La planificación actual se conserva.</p> : null}
      {active.unresolvedMentions.length ? (
        <div className="mt-3 flex flex-col gap-2">
          {active.unresolvedMentions.map((mention) => (
            <label key={mention.id} className="flex items-center gap-3 text-xs text-white/70">
              <span>{mention.name} sin asociar</span>
              <select
                aria-label={`Asociar ${mention.name}`}
                className="bg-transparent text-white outline-none"
                defaultValue=""
                onChange={(event) => {
                  if (event.target.value) onChange(associateChapterMention(data, active.id, mention.id, event.target.value));
                }}
              >
                <option value="">Elegir</option>
                {(mention.kind === "location" ? universe?.locations : mention.kind === "prop" ? universe?.props : universe?.characters)?.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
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
  libraryFocus?: { section: UniverseSection; id: string } | null;
  chapterWorkspace?: React.ReactNode;
}) {
  const chapters = data.chapters ?? [];
  const active = readActiveCineChapter(data);
  const [zone, setZone] = useState<SeriesZone>(libraryFocus ? "universe" : chapters.length > 0 ? "chapters" : "universe");
  const [section, setSection] = useState<UniverseSection>(libraryFocus?.section ?? "direction");
  const [seriesTitle, setSeriesTitle] = useState(data.seriesTitle || "Serie");
  const [chapterTitle, setChapterTitle] = useState(active?.title || "");
  const [chapterQuery, setChapterQuery] = useState("");
  const [deleteChapterId, setDeleteChapterId] = useState<string | null>(null);
  const [revertOpen, setRevertOpen] = useState(false);
  const reversible = canRevertCineSeries(data);

  useEffect(() => {
    if (!libraryFocus) return;
    setZone("universe");
    setSection(libraryFocus.section);
  }, [libraryFocus]);

  useEffect(() => {
    setSeriesTitle(data.seriesTitle || "Serie");
  }, [data.seriesTitle]);

  useEffect(() => {
    setChapterTitle(active?.title || "");
  }, [active?.id, active?.title]);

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

  return (
    <div
      className="fixed inset-0 z-[100090] flex flex-col bg-[#0b0f14] text-white"
      data-foldder-studio-panel
      data-foldder-cine-studio
      data-cine-series-studio
      role="dialog"
      aria-modal="true"
      aria-label="Cine serie"
      style={{ ["--foldder-studio-accent" as string]: "#de323f" }}
    >
      <FoldderStudioHeader
        nodeType="cine"
        nodeLabel={seriesTitle || "Serie"}
        subtitle={active ? active.title : "Serie"}
        onClose={onClose}
        titleSlot={
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <input
              data-cine-series-title
              aria-label="Nombre de la serie"
              value={seriesTitle}
              onChange={(event) => setSeriesTitle(event.target.value)}
              onBlur={commitSeriesTitle}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              className="min-w-0 flex-1 bg-transparent text-[11px] font-black uppercase tracking-[0.1em] text-white outline-none placeholder:text-white/30"
              placeholder="Nombre de la serie"
            />
            <span className="shrink-0 truncate text-[10px] font-medium uppercase tracking-[0.08em] text-white/45">
              {active ? active.title : "Sin capítulos"}
            </span>
          </div>
        }
        actions={
          reversible ? (
            <button
              type="button"
              data-cine-revert
              title="Volver a producción individual"
              className="flex h-10 items-center px-3 text-[10px] font-black uppercase tracking-[0.08em] text-white/55 transition hover:bg-black/40 hover:text-white"
              onClick={() => setRevertOpen(true)}
            >
              Individual
            </button>
          ) : null
        }
      />

      <nav className="flex h-10 shrink-0 divide-x divide-white/10 border-b border-white/10 bg-white/[0.06]" aria-label="Serie">
        {([
          ["universe", "Universo"],
          ["chapters", "Capítulos"],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            data-cine-zone={id}
            aria-current={zone === id ? "page" : undefined}
            onClick={() => setZone(id)}
            className={cx(
              "flex flex-1 items-center justify-center text-[10px] font-black uppercase tracking-[0.1em] transition",
              zone === id ? "bg-white text-slate-950" : "text-white/45 hover:bg-white/[0.08] hover:text-white",
            )}
          >
            {label}
            {id === "chapters" ? <span className="ml-2 text-current/60">{chapters.length}</span> : null}
          </button>
        ))}
      </nav>

      {zone === "universe" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex h-10 shrink-0 divide-x divide-white/10 overflow-x-auto border-b border-white/10" aria-label="Universo">
            {UNIVERSE_SECTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-cine-universe-section={item.id}
                aria-current={section === item.id ? "page" : undefined}
                onClick={() => setSection(item.id)}
                className={cx(
                  "shrink-0 px-4 text-[10px] font-black uppercase tracking-[0.08em] transition",
                  section === item.id
                    ? "text-white shadow-[inset_0_-2px_0_var(--foldder-studio-accent,#de323f)]"
                    : "text-white/38 hover:text-white/70",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <main className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-6">
            {section === "direction" ? <CineUniverseDirection data={data} onChange={onChange} /> : null}
            {section !== "direction" ? (
              <CineLibraryBoard
                data={data}
                section={section}
                focusId={libraryFocus?.section === section ? libraryFocus.id : null}
                onChange={onChange}
                onGenerate={onGenerate}
              />
            ) : null}
          </main>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <aside className="flex w-56 shrink-0 flex-col border-r border-white/10" aria-label="Capítulos" data-cine-chapter-list>
            <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
              <input
                aria-label="Buscar capítulo"
                value={chapterQuery}
                onChange={(event) => setChapterQuery(event.target.value)}
                placeholder="Buscar"
                className="w-full bg-transparent text-xs text-white outline-none placeholder:text-white/30"
              />
              <button type="button" className="shrink-0 text-[10px] font-black uppercase tracking-[0.08em] text-white/70" onClick={() => onChange(createCineChapter(data))}>Nuevo</button>
            </div>
            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
              {chapters.length ? (
                chapters.filter((chapter) => chapter.title.toLowerCase().includes(chapterQuery.trim().toLowerCase())).map((chapter) => {
                  const selected = chapter.id === active?.id;
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      data-cine-chapter-id={chapter.id}
                      onClick={() => onChange(selectCineChapter(data, chapter.id))}
                      className={cx(
                        "flex h-11 w-full items-center gap-3 border-b border-white/8 px-4 text-left transition",
                        selected ? "bg-[var(--foldder-studio-accent,#de323f)]/16 text-white" : "text-white/55 hover:bg-white/[0.04] hover:text-white",
                      )}
                    >
                      <span className="w-6 shrink-0 text-[10px] font-black tabular-nums text-white/35">{chapter.order}</span>
                      <span className="truncate text-[11px] font-semibold">{chapter.title}</span>
                    </button>
                  );
                })
              ) : (
                <p className="px-4 py-6 text-[10px] font-black uppercase tracking-[0.12em] text-white/30">Sin capítulos</p>
              )}
            </div>
          </aside>
          <div className="flex min-w-0 flex-1 flex-col">
            {active ? (
              <ChapterStatus
                data={data}
                onChange={onChange}
                title={chapterTitle}
                onTitle={setChapterTitle}
                onCommitTitle={commitChapterTitle}
                onDelete={() => setDeleteChapterId(active.id)}
              />
            ) : null}
            {active ? <CineChapterScriptPanel data={data} onChange={onChange} /> : null}
            <div className="min-h-0 flex-1">
              {active && chapterWorkspace ? chapterWorkspace : <EmptyLine>Sin capítulos</EmptyLine>}
            </div>
          </div>
        </div>
      )}

      {deleteChapterId ? (
        <div className="fixed inset-0 z-[100110] flex items-center justify-center bg-black/70 px-6" role="alertdialog" aria-label="Eliminar capítulo">
          <div className="w-full max-w-md">
            <p className="text-sm leading-relaxed text-white">Se elimina este capítulo. El universo y el material de los demás capítulos se quedan.</p>
            <div className="mt-6 flex gap-3">
              <PillButton type="button" onClick={() => setDeleteChapterId(null)}>Cancelar</PillButton>
              <PrimaryButton type="button" onClick={() => { onChange(deleteCineChapter(data, deleteChapterId)); setDeleteChapterId(null); }}>Eliminar</PrimaryButton>
            </div>
          </div>
        </div>
      ) : null}
      {revertOpen ? (
        <div className="fixed inset-0 z-[100110] flex items-center justify-center bg-black/70 px-6" role="alertdialog" aria-label="Volver a producción individual">
          <div className="w-full max-w-md">
            <p className="text-sm leading-relaxed text-white">Esta serie vuelve a ser una producción individual. El universo y el capítulo de la copia se retiran. Los medios se quedan.</p>
            <div className="mt-6 flex gap-3">
              <PillButton type="button" data-cine-revert-cancel onClick={() => setRevertOpen(false)}>Cancelar</PillButton>
              <PrimaryButton
                type="button"
                data-cine-revert-confirm
                onClick={() => {
                  setRevertOpen(false);
                  onChange(revertCineSeriesToIndividual(data));
                }}
              >
                Volver
              </PrimaryButton>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
