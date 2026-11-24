"use client";

import React, { useEffect, useState } from "react";
import { FoldderStudioHeader } from "../FoldderStudioHeader";
import {
  CINE_COLOR_GRADING_LABELS,
  CINE_LIGHTING_STYLE_LABELS,
  CINE_MODE_LABELS,
  CINE_STATUS_LABELS,
  CINE_VISUAL_STYLE_LABELS,
  readActiveCineChapter,
  type CineBackground,
  type CineChapter,
  type CineCharacter,
  type CineNodeData,
  type CineScene,
} from "../cine-types";
import {
  getEffectiveCineBackgroundAsset,
  getEffectiveCineBackgroundS3Key,
  getEffectiveCineCharacterAsset,
  getEffectiveCineCharacterS3Key,
  getEffectiveCineFrameAsset,
  getEffectiveCineFrameS3Key,
} from "../cine-engine";
import { canRevertCineSeries, renameActiveCineChapter, renameCineSeries, revertCineSeriesToIndividual, selectCineChapter } from "../cine-series-setup";
import { DirectionHeaderBar, DirectionStat, DirectionStatRow, PillButton, PrimaryButton, cx } from "./CineStudioChrome";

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

function displayableSrc(src?: string): string | undefined {
  if (!src) return undefined;
  return /^(https?:|data:|blob:|\/)/.test(src) ? src : undefined;
}

const stillUrlCache = new globalThis.Map<string, string>();

function useStillUrl(src?: string, s3Key?: string): string | undefined {
  const direct = displayableSrc(src);
  const key = s3Key?.trim() || "";
  const [url, setUrl] = useState<string | undefined>(key ? stillUrlCache.get(key) : direct);
  useEffect(() => {
    if (!key) {
      setUrl(direct);
      return;
    }
    const cached = stillUrlCache.get(key);
    if (cached) {
      setUrl(cached);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/spaces/s3-presign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ keys: [key] }),
        });
        if (!res.ok) return;
        const payload = (await res.json()) as { urls?: Record<string, string> };
        const next = payload.urls?.[key];
        if (!next || cancelled) return;
        stillUrlCache.set(key, next);
        setUrl(next);
      } catch {
        if (!cancelled) setUrl(direct);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [direct, key]);
  return url ?? direct;
}

function chapterDuration(chapter: CineChapter): number {
  return chapter.scenes.reduce((sum, scene) => sum + (scene.shot?.durationSeconds ?? 0), 0);
}

function Still({ src, s3Key, label }: { src?: string; s3Key?: string; label: string }) {
  const image = useStillUrl(src, s3Key);
  return (
    <figure className="w-28 shrink-0">
      <div className="flex aspect-video items-center justify-center overflow-hidden bg-white/[0.05]">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="h-full w-full object-cover" draggable={false} />
        ) : (
          <span className="text-[11px] font-black uppercase tracking-[0.12em] text-white/30">{label.slice(0, 2)}</span>
        )}
      </div>
      <figcaption className="mt-1 truncate text-[10px] font-semibold uppercase tracking-[0.06em] text-white/50">{label}</figcaption>
    </figure>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return <p className="py-16 text-center text-[11px] font-black uppercase tracking-[0.14em] text-white/35">{children}</p>;
}

function Filmstrip({ scenes }: { scenes: CineScene[] }) {
  if (!scenes.length) return <EmptyLine>Sin planos</EmptyLine>;
  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {scenes.map((scene) => {
        const frame = scene.frames.single || scene.frames.start || scene.frames.end;
        return (
          <Still
            key={scene.id}
            src={getEffectiveCineFrameAsset(frame)}
            s3Key={getEffectiveCineFrameS3Key(frame)}
            label={`${scene.order} · ${scene.shot.durationSeconds}s`}
          />
        );
      })}
    </div>
  );
}

function PeopleStrip({ people }: { people: Array<{ id: string; name: string; src?: string; s3Key?: string }> }) {
  if (!people.length) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {people.map((person) => (
        <Still key={person.id} src={person.src} s3Key={person.s3Key} label={person.name || "Sin nombre"} />
      ))}
    </div>
  );
}

function characterStill(character: CineCharacter) {
  return {
    id: character.id,
    name: character.name,
    src: getEffectiveCineCharacterAsset(character),
    s3Key: getEffectiveCineCharacterS3Key(character),
  };
}

function locationStill(location: CineBackground) {
  return {
    id: location.id,
    name: location.name,
    src: getEffectiveCineBackgroundAsset(location),
    s3Key: getEffectiveCineBackgroundS3Key(location),
  };
}

export function CineSeriesStudio({
  data,
  onChange,
  onClose,
}: {
  data: CineNodeData;
  onChange: (next: CineNodeData) => void;
  onClose: () => void;
}) {
  const chapters = data.chapters ?? [];
  const active = readActiveCineChapter(data);
  const universe = data.universe;
  const direction = universe?.visualDirection ?? data.visualDirection;
  const [zone, setZone] = useState<SeriesZone>(chapters.length > 0 ? "chapters" : "universe");
  const [section, setSection] = useState<UniverseSection>("direction");
  const [seriesTitle, setSeriesTitle] = useState(data.seriesTitle || "Serie");
  const [chapterTitle, setChapterTitle] = useState(active?.title || "");
  const [revertOpen, setRevertOpen] = useState(false);
  const reversible = canRevertCineSeries(data);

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

  const referenceCount = (universe?.lookRefs.length ?? 0) + (universe?.reusableReferences.length ?? 0);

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
            {section === "direction" ? (
              <DirectionHeaderBar>
                <DirectionStatRow>
                  <DirectionStat label="Pieza" value={CINE_MODE_LABELS[direction.mode]} />
                  <DirectionStat label="Formato" value={direction.aspectRatio} />
                  <DirectionStat label="Estilo" value={CINE_VISUAL_STYLE_LABELS[direction.visualStyle]} />
                  <DirectionStat label="Color" value={CINE_COLOR_GRADING_LABELS[direction.colorGrading]} />
                  <DirectionStat label="Luz" value={CINE_LIGHTING_STYLE_LABELS[direction.lightingStyle]} />
                </DirectionStatRow>
              </DirectionHeaderBar>
            ) : null}
            {section === "characters" ? (
              universe?.characters.length ? <PeopleStrip people={universe.characters.map(characterStill)} /> : <EmptyLine>Sin personajes</EmptyLine>
            ) : null}
            {section === "locations" ? (
              universe?.locations.length ? <PeopleStrip people={universe.locations.map(locationStill)} /> : <EmptyLine>Sin localizaciones</EmptyLine>
            ) : null}
            {section === "props" ? (
              universe?.props.length ? <PeopleStrip people={universe.props.map((prop) => ({ id: prop.id, name: prop.name }))} /> : <EmptyLine>Sin atrezo</EmptyLine>
            ) : null}
            {section === "voices" ? (
              universe?.voices.length ? <PeopleStrip people={universe.voices.map((voice) => ({ id: voice.id, name: voice.name }))} /> : <EmptyLine>Sin voces</EmptyLine>
            ) : null}
            {section === "references" ? (
              referenceCount ? (
                <PeopleStrip
                  people={[
                    ...(universe?.lookRefs ?? []).map((look) => ({ id: look.id, name: look.name, src: look.references?.[0]?.assetId, s3Key: look.references?.[0]?.s3Key })),
                    ...(universe?.reusableReferences ?? []).map((ref) => ({ id: ref.id, name: ref.note || "Referencia", src: ref.assetId, s3Key: ref.s3Key })),
                  ]}
                />
              ) : (
                <EmptyLine>Sin referencias</EmptyLine>
              )
            ) : null}
          </main>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <aside className="custom-scrollbar w-56 shrink-0 overflow-y-auto border-r border-white/10" aria-label="Capítulos" data-cine-chapter-list>
            {chapters.length ? (
              chapters.map((chapter) => {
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
          </aside>
          <main className="custom-scrollbar min-w-0 flex-1 overflow-y-auto px-6 py-6">
            {active ? (
              <div className="mx-auto flex max-w-5xl flex-col gap-6">
                <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
                  <div className="min-w-0 flex-1">
                    <div className="text-[9px] font-black uppercase tracking-[0.12em] text-white/35">Capítulo {active.order}</div>
                    <input
                      data-cine-chapter-title
                      aria-label="Nombre del capítulo"
                      value={chapterTitle}
                      onChange={(event) => setChapterTitle(event.target.value)}
                      onBlur={commitChapterTitle}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.currentTarget.blur();
                      }}
                      className="mt-1 w-full bg-transparent text-lg font-semibold tracking-[-0.02em] text-white outline-none"
                    />
                  </div>
                  <div className="text-right text-[10px] font-black uppercase tracking-[0.1em] text-white/45">
                    <div data-cine-chapter-status>{CINE_STATUS_LABELS[active.status]}</div>
                    <div className="mt-1 text-white/30">
                      {active.scenes.length} planos
                      {chapterDuration(active) ? ` · ${chapterDuration(active)} s` : ""}
                    </div>
                  </div>
                </div>
                <Filmstrip scenes={active.scenes} />
              </div>
            ) : (
              <EmptyLine>Sin capítulos</EmptyLine>
            )}
          </main>
        </div>
      )}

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
