"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { CineNodeData } from "../cine-types";
import {
  CHARACTER_REFERENCE_VIEWS,
  LOCATION_REFERENCE_VIEWS,
  LOOK_REFERENCE_VIEWS,
  PROP_REFERENCE_VIEWS,
  LOOK_KIND_LABELS,
  addLibraryVariant,
  addLocationZone,
  approveLibraryEntity,
  classifyLibraryReference,
  createLibraryEntity,
  deleteLibraryEntity,
  removeLibraryReference,
  duplicateLibraryEntity,
  importLibraryImages,
  libraryMaster,
  lockLibraryEntity,
  restoreLibraryVersion,
  setLibraryMaster,
  updateLibraryEntity,
  type LibraryGenerateRequest,
  type LibraryKind,
  type LibraryVisualKind,
} from "../cine-library";
import { CineEmpty, CineGlyph, CineIconButton, CineMenu, CineModal, CineSectionHead } from "./CineDesign";
import { TextArea, TextInput } from "./CineStudioChrome";

const STATUS_LABEL: Record<string, string> = {
  draft: "Borrador",
  generated: "Generada",
  approved: "Aprobada",
  locked: "Bloqueada",
};

const SECTION_KIND: Record<string, LibraryKind> = {
  characters: "character",
  locations: "location",
  props: "prop",
  voices: "voice",
  references: "look",
};

const EMPTY_LABEL: Record<string, string> = {
  characters: "Sin personajes",
  locations: "Sin localizaciones",
  props: "Sin atrezo",
  voices: "Sin voces",
  references: "Sin referencias",
};

function displayable(src?: string): string | undefined {
  if (!src) return undefined;
  return /^(https?:|data:|blob:|\/)/.test(src) ? src : undefined;
}

async function readFiles(files: FileList | File[], accept: "image" | "audio"): Promise<Array<{ assetId: string; name: string }>> {
  const list = [...files].filter((file) => file.type.startsWith(accept === "audio" ? "audio/" : "image/"));
  return Promise.all(list.map((file) => new Promise<{ assetId: string; name: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ assetId: String(reader.result || ""), name: file.name });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  })));
}

function proposalItemFor(data: CineNodeData, assetId?: string) {
  if (!assetId) return undefined;
  for (const proposal of data.universe?.importProposals ?? []) {
    const item = proposal.items.find((entry) => entry.assetId === assetId);
    if (item) return item;
  }
  return undefined;
}

function collectiveSheet(data: CineNodeData, assetId: string): boolean {
  const item = proposalItemFor(data, assetId);
  if (!item?.provenance) return false;
  const wide = (item.provenance.w ?? 0) >= (item.provenance.h ?? 1) * 0.85;
  const names = (data.universe?.importProposals ?? []).flatMap((proposal) => proposal.items.filter((entry) => entry.kind === "character" && entry.provenance?.page === item.provenance?.page && entry.disposition === "new").map((entry) => entry.name));
  return wide && new Set(names).size > 1;
}

function contextualProp(data: CineNodeData, assetId?: string): boolean {
  const item = proposalItemFor(data, assetId);
  return Boolean(item && item.kind === "prop" && (item.provenance?.w ?? 0) > (item.provenance?.h ?? 1));
}

function Still({ src, label }: { src?: string; label: string }) {
  const image = displayable(src);
  return (
    <div className="still">
      {image ? <img src={image} alt={label} draggable={false} /> : <span className="bare-face">{label}</span>}
    </div>
  );
}

export function CineLibraryBoard({
  data,
  section,
  focusId,
  onChange,
  onGenerate,
  onImportUniverse,
}: {
  data: CineNodeData;
  section: "characters" | "locations" | "props" | "voices" | "references";
  focusId?: string | null;
  onChange: (next: CineNodeData) => void;
  onGenerate?: (request: LibraryGenerateRequest) => void;
  onImportUniverse?: () => void;
}) {
  const kind = SECTION_KIND[section];
  const visualKind = kind === "voice" ? null : kind;
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [density, setDensity] = useState<"normal" | "compact">("normal");
  const [galleryZoom, setGalleryZoom] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(focusId ?? null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; accept: string; run: () => void } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const importTarget = useRef<string | null>(null);

  useEffect(() => {
    setOpenId(focusId ?? null);
    setPickedIds([]);
    setSelecting(false);
  }, [focusId, section]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      if (galleryZoom) { setGalleryZoom(null); return; }
      setOpenId(null);
      setAddOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [galleryZoom]);

  const items = useMemo(() => {
    const universe = data.universe;
    const source = section === "characters"
      ? universe?.characters ?? []
      : section === "locations"
        ? universe?.locations ?? []
        : section === "props"
          ? universe?.props ?? []
          : section === "voices"
            ? universe?.voices ?? []
            : universe?.lookRefs ?? [];
    const needle = query.trim().toLowerCase();
    return source.filter((item) => !needle || item.name.toLowerCase().includes(needle));
  }, [data.universe, query, section]);

  const selected = (section === "characters" ? data.universe?.characters : section === "locations" ? data.universe?.locations : section === "props" ? data.universe?.props : section === "voices" ? data.universe?.voices : data.universe?.lookRefs)?.find((item) => item.id === openId);

  const create = () => {
    const created = createLibraryEntity(data, kind);
    onChange(created.data);
    setOpenId(created.id);
  };

  const onFiles = (files: FileList | null, id: string | null) => {
    if (!files?.length || kind === "voice" || !visualKind) return;
    void readFiles(files, "image").then((images) => {
      if (!images.length) return;
      if (id) onChange(importLibraryImages(data, visualKind, id, images));
      else {
        const created = createLibraryEntity(data, visualKind, images[0]?.name?.replace(/\.[^.]+$/, ""));
        onChange(importLibraryImages(created.data, visualKind, created.id, images));
        setOpenId(created.id);
      }
    });
  };

  return (
    <div
      data-cine-library={section}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        onFiles(event.dataTransfer.files, openId);
      }}
    >
      <CineSectionHead title={section === "characters" ? "Personajes" : section === "locations" ? "Localizaciones" : section === "props" ? "Atrezo" : section === "voices" ? "Voces" : "Referencias"}>
        {items.length ? <input className="cine-search" aria-label="Buscar" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar" /> : null}
        {items.length ? (
          <CineIconButton label="Seleccionar" pressed={selecting} onClick={() => { setSelecting((value) => !value); setPickedIds([]); }}>
            <CineGlyph name="select" />
          </CineIconButton>
        ) : null}
        {visualKind && items.length ? (
          <CineIconButton
            label={density === "compact" ? "Miniaturas grandes" : "Miniaturas compactas"}
            pressed={density === "compact"}
            onClick={() => setDensity((value) => value === "compact" ? "normal" : "compact")}
          >
            <CineGlyph name="density" />
          </CineIconButton>
        ) : null}
        <div className="cine-menu">
          <button
            type="button"
            className="primary"
            aria-expanded={addOpen}
            onClick={() => setAddOpen((value) => !value)}
          >
            {section === "characters" ? "Añadir personaje" : section === "locations" ? "Añadir localización" : section === "props" ? "Añadir objeto" : section === "voices" ? "Añadir voz" : "Añadir referencia"}
          </button>
          {addOpen ? (
            <div className="menu" role="menu">
              {visualKind ? <button type="button" onClick={() => { setAddOpen(false); importTarget.current = null; fileRef.current?.click(); }}>Importar imágenes</button> : null}
              {onImportUniverse ? <button type="button" onClick={() => { setAddOpen(false); onImportUniverse(); }}>Importar desde documento</button> : null}
              {onGenerate && visualKind ? <button type="button" onClick={() => { setAddOpen(false); const created = createLibraryEntity(data, visualKind); onChange(created.data); onGenerate({ kind: visualKind, id: created.id, intent: "version" }); }}>Crear con IA</button> : null}
              <button type="button" onClick={() => { setAddOpen(false); create(); }}>Crear manualmente</button>
            </div>
          ) : null}
        </div>
      </CineSectionHead>
      <input ref={fileRef} type="file" accept={kind === "voice" ? "audio/*" : "image/*"} multiple className="is-hidden" aria-label="Importar archivos" onChange={(event) => { onFiles(event.target.files, importTarget.current); event.target.value = ""; }} />
      {selecting && pickedIds.length ? (
        <div className="row">
          <p className="note">{pickedIds.length} seleccionados</p>
          {visualKind ? <button type="button" className="ghost" onClick={() => {
            const missing = pickedIds.filter((id) => {
              const card = items.find((item) => item.id === id);
              return !card || !libraryMaster(card as Visualish).assetId;
            });
            let next = data;
            for (const id of pickedIds) {
              if (missing.includes(id)) continue;
              next = approveLibraryEntity(next, visualKind, id);
            }
            onChange(next);
            setNotice(missing.length ? `${missing.length} fichas no tienen imagen y no se han aprobado.` : "Fichas aprobadas.");
            setPickedIds([]);
          }}>Aprobar</button> : null}
          <button type="button" className="ghost" onClick={() => setConfirm({
            title: "Eliminar las fichas seleccionadas",
            accept: "Eliminar",
            run: () => {
              let next = data;
              let blocked = 0;
              for (const id of pickedIds) {
                const result = deleteLibraryEntity(next, kind, id);
                if (!result.ok) blocked += 1;
                else next = result.data;
              }
              onChange(next);
              setNotice(blocked ? "Algunas fichas tienen planos asociados y no se han eliminado." : "Selección eliminada.");
              setPickedIds([]);
            },
          })}>Eliminar</button>
        </div>
      ) : null}

      {section === "locations" && (data.universe?.importProposals ?? []).some((proposal) => proposal.analysis === "intelligent" && proposal.items.some((item) => item.kind === "location" && /^Interior\b/.test(item.name) && !item.setting)) ? (
        <p className="note">Algunas localizaciones no entraron en la llamada de visión: el máximo es 16 y antes se reservaban huecos para el storyboard. «Interior» es el nombre de la lectura básica. Cámbialo aquí y marca exterior si es una fachada.</p>
      ) : null}
      <div data-density={density} className="cine-library-layout">
        <div className="cine-gallery">
          {items.length ? (
            section === "voices" ? (
              <div className="voices">
                {items.map((item) => (
                  <article key={item.id}>
                    <img src={displayable("sampleAssetId" in item ? item.sampleAssetId : undefined) || ""} alt="" />
                    <div>
                      <strong>{item.name}</strong>
                      <p>{"language" in item && item.language === "gl" ? "Gallego" : "language" in item ? item.language || "Sin idioma" : ""}</p>
                    </div>
                    <button type="button" className="ghost" onClick={() => setOpenId(item.id)}>Abrir</button>
                  </article>
                ))}
              </div>
            ) : (
              <div className={section === "characters" ? "cast" : section === "locations" ? "places" : "props"}>
                {items.map((item) => {
                  const master = "references" in item || "approvedImageAssetId" in item ? libraryMaster(item as Visualish) : {};
                  const image = displayable(master.assetId || ("sampleAssetId" in item ? item.sampleAssetId : undefined));
                  const status = "libraryStatus" in item ? STATUS_LABEL[item.libraryStatus || "draft"] : "";
                  const refs = "references" in item ? (item.references?.length ?? 0) : 0;
                  const pickOrOpen = () => {
                    if (selecting) {
                      setPickedIds((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]);
                      return;
                    }
                    setOpenId(item.id);
                  };
                  if (section === "props") {
                    return (
                      <button type="button" key={item.id} data-cine-library-card={item.id} data-selected={pickedIds.includes(item.id) ? "true" : undefined} className={openId === item.id ? "cine-gallery-card on" : "cine-gallery-card"} onClick={pickOrOpen} onDoubleClick={() => { if (image) setGalleryZoom(image); }}>
                        {image ? <img src={image} alt="" style={{ maxHeight: 160, objectFit: "contain" }} /> : <span className="bare-face">Sin imagen</span>}
                        <span className="cine-gallery-meta">
                          <strong>{item.name}</strong>
                          <em>{contextualProp(data, master.assetId) ? "Referencia contextual · " : ""}{status}</em>
                        </span>
                      </button>
                    );
                  }
                  return (
                    <button type="button" key={item.id} data-cine-library-card={item.id} data-selected={pickedIds.includes(item.id) ? "true" : undefined} className={openId === item.id ? "cine-gallery-card on" : "cine-gallery-card"} onClick={pickOrOpen} onDoubleClick={() => { if (image) setGalleryZoom(image); }}>
                      {image ? <img src={image} alt="" /> : <span className="bare-face">Sin imagen</span>}
                      <span className="cine-gallery-meta">
                        <strong>{item.name}</strong>
                        <em>{status}{refs ? ` · ${refs} referencias` : ""}</em>
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <CineEmpty
              title={EMPTY_LABEL[section] || "Sin recursos"}
              lead={visualKind ? "Importa imágenes o crea la primera ficha. No se analiza ni se genera nada." : "Importa una muestra o crea la ficha a mano."}
              action={<button type="button" className="primary" onClick={() => { importTarget.current = null; fileRef.current?.click(); }}>{visualKind ? "Importar imágenes" : "Importar muestra"}</button>}
              secondary={<button type="button" className="text-btn" onClick={() => create()}>Crear sin imagen</button>}
            />
          )}
          {section === "references" && data.universe?.reusableReferences.length ? (
            <div className="sheet" style={{ marginTop: 16 }}>
              {data.universe.reusableReferences.map((reference) => (
                <figure key={reference.id}>
                  <Still src={reference.assetId} label={reference.note || "Ref"} />
                  <figcaption>{reference.note || "Fotograma reutilizable"}</figcaption>
                </figure>
              ))}
            </div>
          ) : null}
        </div>
        {selected && visualKind ? (
          <aside className="inspector">
            <LibrarySheet data={data} kind={visualKind} card={selected as Visualish} notice={notice} onBack={() => setOpenId(null)} onChange={onChange} onGenerate={onGenerate} onNotice={setNotice} onConfirm={setConfirm} onImport={() => { importTarget.current = selected.id; fileRef.current?.click(); }} />
          </aside>
        ) : null}
        {selected && kind === "voice" ? (
          <aside className="inspector">
            <VoiceSheet data={data} voiceId={selected.id} onBack={() => setOpenId(null)} onChange={onChange} onNotice={setNotice} />
          </aside>
        ) : null}
      </div>

      {galleryZoom ? (
        <CineModal label="Imagen ampliada" onClose={() => setGalleryZoom(null)}>
          <img src={galleryZoom} alt="" />
          <div className="row">
            <button type="button" className="ghost" onClick={() => setGalleryZoom(null)}>Cerrar</button>
          </div>
        </CineModal>
      ) : null}
      {notice ? <p className="note">{notice}</p> : null}
      {confirm ? (
        <CineModal role="alertdialog" label={confirm.title} onClose={() => setConfirm(null)}>
          <p>{confirm.title}</p>
          <div className="row">
            <button type="button" className="ghost" onClick={() => setConfirm(null)}>Cancelar</button>
            <button type="button" className="primary" onClick={() => { confirm.run(); setConfirm(null); }}>{confirm.accept}</button>
          </div>
        </CineModal>
      ) : null}
    </div>
  );
}

type Visualish = {
  id: string;
  name: string;
  description?: string;
  visualPrompt?: string;
  libraryStatus?: string;
  isLocked?: boolean;
  aliases?: string[];
  references?: Array<{ id: string; assetId?: string; s3Key?: string; role: string; classification?: string; note?: string }>;
  versions?: Array<{ id: string; assetId?: string; s3Key?: string; source: string; note?: string }>;
  approvedImageAssetId?: string;
  approvedImageS3Key?: string;
  referenceImageAssetId?: string;
  referenceImageS3Key?: string;
  role?: string;
  wardrobe?: string;
  personality?: string;
  appearance?: string;
  lockedTraits?: string[];
  emotionalRange?: string[];
  variants?: Array<{ id: string; name: string; wardrobe?: string }>;
  type?: string;
  lighting?: string;
  spatialNotes?: string;
  zones?: Array<{ id: string; name: string }>;
  material?: string;
  color?: string;
  relativeScale?: string;
  characterId?: string;
  locationId?: string;
  kind?: string;
};

function LibrarySheet({
  data,
  kind,
  card,
  onBack,
  onChange,
  onGenerate,
  onNotice,
  onConfirm,
  onImport,
}: {
  data: CineNodeData;
  kind: LibraryVisualKind;
  card: Visualish;
  notice: string | null;
  onBack: () => void;
  onChange: (next: CineNodeData) => void;
  onGenerate?: (request: LibraryGenerateRequest) => void;
  onNotice: (message: string | null) => void;
  onConfirm: (confirm: { title: string; accept: string; run: () => void } | null) => void;
  onImport: () => void;
}) {
  const master = libraryMaster(card);
  const locked = Boolean(card.isLocked || card.libraryStatus === "locked");
  const views = kind === "location" ? LOCATION_REFERENCE_VIEWS : kind === "prop" ? PROP_REFERENCE_VIEWS : kind === "look" ? LOOK_REFERENCE_VIEWS : CHARACTER_REFERENCE_VIEWS;
  const sheetWarning = master.assetId ? collectiveSheet(data, master.assetId) : false;
  const contextual = master.assetId ? contextualProp(data, master.assetId) : false;
  const [showSheet, setShowSheet] = useState(false);
  const [more, setMore] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null);
  const extras = (card.references ?? []).filter((reference) => reference.role !== "master");
  const patch = (values: Record<string, unknown>) => onChange(updateLibraryEntity(data, kind, card.id, values));
  const fail = (reason: string, dependents?: string[]) => {
    if (reason === "locked") onNotice("La identidad está bloqueada. Desbloquéala para cambiar la maestra.");
    else if (reason === "dependencies") onNotice(dependents?.length ? `En uso: ${dependents.join(" · ")}` : "En uso.");
    else onNotice(null);
  };

  return (
    <div data-cine-library-sheet={card.id}>
      <button type="button" className="ghost" onClick={onBack}>Cerrar</button>
      <div className="sheet-side">
        <div>
          <Still src={master.assetId} label={card.name} />
          {sheetWarning ? <p className="note">Esta imagen junta varias figuras. Usarla como imagen principal puede mezclar identidades. Elige un retrato suelto si lo tienes en las referencias.</p> : null}
          {contextual ? <p className="note">Referencia contextual: se ve el espacio, no un recorte del objeto. La imagen original se conserva.</p> : null}
          <div className="mt-2 text-[10px] font-black uppercase tracking-[0.1em] text-white/40">{STATUS_LABEL[card.libraryStatus || "draft"]}</div>
        </div>
        <div className="min-w-0">
          <TextInput
            aria-label="Nombre"
            defaultValue={card.name}
            key={`${card.id}-name`}
            onBlur={(event) => patch({ name: event.target.value.trim() || card.name })}
            className="text-lg font-semibold"
          />
          <label className="note">Descripción
            <textarea aria-label="Descripción" defaultValue={card.description || ""} key={`${card.id}-lead`} onBlur={(event) => patch({ description: event.target.value })} style={{ display: "block", width: "100%", minHeight: 64, marginTop: 4, background: "transparent", border: "1px solid #252525", padding: 6 }} />
          </label>
          {kind === "location" ? (
            <label className="note">Interior o exterior
              <select aria-label="Tipo de espacio" className="plain" value={card.type || "interior"} onChange={(event) => patch({ type: event.target.value })}>
                <option value="interior">Interior</option>
                <option value="exterior">Exterior</option>
                <option value="natural">Natural</option>
                <option value="urban">Urbano</option>
                <option value="studio">Estudio</option>
                <option value="abstract">Abstracto</option>
                <option value="other">Otro</option>
              </select>
            </label>
          ) : null}
          <div className="actions">
            {master.assetId ? <button type="button" className="ghost" title="Ampliar" onClick={() => setZoom(master.assetId || null)}>Ver</button> : null}
            {onGenerate && master.assetId ? <button type="button" className="ghost" title="Editar con IA. Es una generación de pago y conserva la imagen anterior como versión." onClick={() => onGenerate({ kind, id: card.id, intent: "version" })}>Editar</button> : null}
            <button type="button" className="ghost" title="Sustituir imagen" onClick={onImport}>Cambiar</button>
            {master.assetId ? <a className="ghost" title="Descargar" href={master.assetId} download>Bajar</a> : null}
            <button type="button" className="ghost" title="Más acciones" aria-expanded={more} onClick={() => setMore((value) => !value)}>Más</button>
          </div>
          {more ? (
            <div className="menu" role="menu" style={{ position: "relative", top: 0, marginTop: 8 }}>
              <button type="button" onClick={() => onChange(approveLibraryEntity(data, kind, card.id))}>Aprobar</button>
              <button type="button" onClick={() => onChange(lockLibraryEntity(data, kind, card.id, !locked))}>{locked ? "Desbloquear" : "Proteger"}</button>
              <button type="button" onClick={() => onChange(duplicateLibraryEntity(data, kind, card.id))}>Duplicar</button>
              {onGenerate && master.assetId ? <button type="button" onClick={() => onGenerate({ kind, id: card.id, intent: "complement", classification: kind === "location" ? "side" : "profile" })}>Añadir una vista con IA</button> : null}
              <button
                type="button"
                className="danger"
                onClick={() => onConfirm({
                  title: "Eliminar este recurso. Si un capítulo lo usa, no se borra.",
                  accept: "Eliminar",
                  run: () => {
                    const result = deleteLibraryEntity(data, kind, card.id);
                    if (!result.ok) fail(result.reason, result.dependents);
                    else {
                      onNotice(null);
                      onChange(result.data);
                      onBack();
                    }
                  },
                })}
              >
                Eliminar
              </button>
            </div>
          ) : null}
          {extras.length ? (
            <div className="mt-6 flex gap-3 overflow-x-auto">
              {extras.map((reference) => (
                <figure key={reference.id} className="w-24 shrink-0">
                  <button
                    type="button"
                    className="block w-full"
                    onClick={() => {
                      const image = { assetId: reference.assetId || "", s3Key: reference.s3Key };
                      const result = setLibraryMaster(data, kind, card.id, image, false);
                      if (!result.ok && result.reason === "confirm-master") {
                        onConfirm({
                          title: "Sustituir la imagen maestra aprobada.",
                          accept: "Sustituir",
                          run: () => {
                            const confirmed = setLibraryMaster(data, kind, card.id, image, true);
                            if (confirmed.ok) onChange(confirmed.data);
                            else fail(confirmed.reason);
                          },
                        });
                        return;
                      }
                      if (!result.ok) fail(result.reason);
                      else onChange(result.data);
                    }}
                  >
                    <Still src={reference.assetId} label={reference.classification || "Ref"} />
                  </button>
                  <select
                    aria-label="Clasificación"
                    className="mt-1 w-full bg-transparent text-[9px] uppercase tracking-[0.06em] text-white/55 outline-none"
                    value={reference.classification || "other"}
                    onChange={(event) => onChange(classifyLibraryReference(data, kind, card.id, reference.id, event.target.value))}
                  >
                    {views.some(([value]) => value === (reference.classification || "other")) ? null : <option value={reference.classification}>{reference.classification}</option>}
                    {views.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  <button type="button" className="ghost" onClick={() => {
                    const result = removeLibraryReference(data, kind, card.id, reference.id);
                    if (!result.ok) fail(result.reason, result.dependents);
                    else onChange(result.data);
                  }}>Quitar</button>
                </figure>
              ))}
            </div>
          ) : null}
          {card.versions?.length ? (
            <div className="mt-6">
              <div className="mb-2 text-[9px] font-black uppercase tracking-[0.12em] text-white/35">Versiones</div>
              <div className="flex gap-3 overflow-x-auto">
                {card.versions.map((version) => (
                  <button
                    key={version.id}
                    type="button"
                    className="w-20 shrink-0 text-left"
                    onClick={() => {
                      const result = restoreLibraryVersion(data, kind, card.id, version.id, false);
                      if (!result.ok && result.reason === "confirm-master") {
                        onConfirm({
                          title: "Recuperar esta versión como imagen maestra.",
                          accept: "Recuperar",
                          run: () => {
                            const confirmed = restoreLibraryVersion(data, kind, card.id, version.id, true);
                            if (confirmed.ok) onChange(confirmed.data);
                            else fail(confirmed.reason);
                          },
                        });
                        return;
                      }
                      if (!result.ok) fail(result.reason);
                      else onChange(result.data);
                    }}
                  >
                    <Still src={version.assetId} label={version.source} />
                    <span className="mt-1 block truncate text-[9px] uppercase tracking-[0.06em] text-white/40">{version.note || version.source}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mt-6 border-t border-white/10 pt-4">
            <button type="button" className="text-[10px] font-black uppercase tracking-[0.1em] text-white/45" onClick={() => setShowSheet((open) => !open)}>
              {showSheet ? "Ocultar más datos" : "Más datos"}
            </button>
            {showSheet ? <div className="mt-4 grid gap-4">
              <TextInput aria-label="Alias" placeholder="Alias" defaultValue={(card.aliases ?? []).join(", ")} key={`${card.id}-alias`} onBlur={(event) => patch({ aliases: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} />
              {kind === "character" ? (
                <>
                  <select
                    aria-label="Rol"
                    className="bg-transparent py-2 text-sm text-white outline-none"
                    value={card.role || "secondary"}
                    onChange={(event) => patch({ role: event.target.value })}
                  >
                    <option value="protagonist">Protagonista</option>
                    <option value="secondary">Secundario</option>
                    <option value="extra">Extra</option>
                  </select>
                  <TextArea aria-label="Descripción" placeholder="Descripción" defaultValue={card.description || ""} key={`${card.id}-description`} onBlur={(event) => patch({ description: event.target.value })} />
                  <TextInput aria-label="Personalidad" placeholder="Personalidad" defaultValue={card.personality || ""} key={`${card.id}-personality`} onBlur={(event) => patch({ personality: event.target.value })} />
                  <TextInput aria-label="Apariencia" placeholder="Apariencia" defaultValue={card.appearance || ""} key={`${card.id}-appearance`} onBlur={(event) => patch({ appearance: event.target.value })} />
                  <TextInput aria-label="Vestuario" placeholder="Vestuario" defaultValue={card.wardrobe || ""} key={`${card.id}-wardrobe`} onBlur={(event) => patch({ wardrobe: event.target.value })} />
                  <TextInput aria-label="Rasgos" placeholder="Rasgos permanentes" defaultValue={(card.lockedTraits ?? []).join(", ")} key={`${card.id}-traits`} onBlur={(event) => patch({ lockedTraits: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} />
                  <TextInput aria-label="Gestualidad" placeholder="Gestualidad" defaultValue={(card.emotionalRange ?? []).join(", ")} key={`${card.id}-gesture`} onBlur={(event) => patch({ emotionalRange: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} />
                  <div className="flex flex-wrap gap-2 text-[11px] text-white/60">
                    {(card.variants ?? []).map((variant) => <span key={variant.id}>{variant.name}</span>)}
                    <button type="button" className="uppercase tracking-[0.08em] text-white/45" onClick={() => onChange(addLibraryVariant(data, card.id, "Variante"))}>Añadir variante</button>
                  </div>
                </>
              ) : null}
              {kind === "location" ? (
                <>
                  <select
                    aria-label="Tipo de espacio"
                    className="bg-transparent py-2 text-sm text-white outline-none"
                    value={card.type || "interior"}
                    onChange={(event) => patch({ type: event.target.value })}
                  >
                    <option value="interior">Interior</option>
                    <option value="exterior">Exterior</option>
                    <option value="natural">Natural</option>
                    <option value="urban">Urbano</option>
                    <option value="studio">Estudio</option>
                    <option value="abstract">Abstracto</option>
                    <option value="other">Otro</option>
                  </select>
                  <TextArea aria-label="Descripción" placeholder="Descripción" defaultValue={card.description || ""} key={`${card.id}-description`} onBlur={(event) => patch({ description: event.target.value })} />
                  <TextInput aria-label="Distribución" placeholder="Distribución" defaultValue={card.spatialNotes || ""} key={`${card.id}-space`} onBlur={(event) => patch({ spatialNotes: event.target.value })} />
                  <TextInput aria-label="Iluminación" placeholder="Iluminación" defaultValue={card.lighting || ""} key={`${card.id}-light`} onBlur={(event) => patch({ lighting: event.target.value })} />
                  <div className="flex flex-wrap gap-2 text-[11px] text-white/60">
                    {(card.zones ?? []).map((zone) => <span key={zone.id}>{zone.name}</span>)}
                    <button type="button" className="uppercase tracking-[0.08em] text-white/45" onClick={() => onChange(addLocationZone(data, card.id, "Zona"))}>Añadir zona</button>
                  </div>
                </>
              ) : null}
              {kind === "prop" ? (
                <>
                  <TextArea aria-label="Descripción" placeholder="Descripción" defaultValue={card.description || ""} key={`${card.id}-description`} onBlur={(event) => patch({ description: event.target.value })} />
                  <TextInput aria-label="Material" placeholder="Material" defaultValue={card.material || ""} key={`${card.id}-material`} onBlur={(event) => patch({ material: event.target.value })} />
                  <TextInput aria-label="Color" placeholder="Color" defaultValue={card.color || ""} key={`${card.id}-color`} onBlur={(event) => patch({ color: event.target.value })} />
                  <TextInput aria-label="Escala" placeholder="Escala" defaultValue={card.relativeScale || ""} key={`${card.id}-scale`} onBlur={(event) => patch({ relativeScale: event.target.value })} />
                  <select aria-label="Personaje asociado" className="bg-transparent py-2 text-sm text-white outline-none" value={card.characterId || ""} onChange={(event) => patch({ characterId: event.target.value || undefined })}>
                    <option value="">Sin personaje</option>
                    {data.universe?.characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
                  </select>
                  <select aria-label="Localización asociada" className="bg-transparent py-2 text-sm text-white outline-none" value={card.locationId || ""} onChange={(event) => patch({ locationId: event.target.value || undefined })}>
                    <option value="">Sin localización</option>
                    {data.universe?.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                  </select>
                </>
              ) : null}
              {kind === "look" ? (
                <select
                  aria-label="Tipo de referencia"
                  className="bg-transparent py-2 text-sm text-white outline-none"
                  value={card.kind || "style"}
                  onChange={(event) => patch({ kind: event.target.value })}
                >
                  {Object.entries(LOOK_KIND_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              ) : null}
            </div> : null}
          </div>
        </div>
      </div>
      {zoom ? (
        <div className="dialog" role="dialog" aria-label="Imagen ampliada" onClick={() => setZoom(null)}>
          <article style={{ width: "min(920px, 100%)", background: "#080808" }}>
            <img src={zoom} alt="" style={{ width: "100%", maxHeight: "72vh", objectFit: "contain" }} />
            <div className="row">
              <button type="button" className="ghost" onClick={() => setZoom(null)}>Cerrar</button>
            </div>
          </article>
        </div>
      ) : null}
    </div>
  );
}

function VoiceSheet({
  data,
  voiceId,
  onBack,
  onChange,
  onNotice,
}: {
  data: CineNodeData;
  voiceId: string;
  onBack: () => void;
  onChange: (next: CineNodeData) => void;
  onNotice: (message: string | null) => void;
}) {
  const voice = data.universe?.voices.find((item) => item.id === voiceId);
  const fileRef = useRef<HTMLInputElement>(null);
  if (!voice) return null;
  const patch = (values: Record<string, unknown>) => onChange(updateLibraryEntity(data, "voice", voice.id, values));
  return (
    <div data-cine-library-sheet={voice.id}>
      <button type="button" className="mb-4 text-[10px] font-black uppercase tracking-[0.1em] text-white/45" onClick={onBack}>Biblioteca</button>
      <TextInput aria-label="Nombre de la voz" defaultValue={voice.name} key={`${voice.id}-name`} onBlur={(event) => patch({ name: event.target.value })} />
      <TextInput aria-label="Idioma" defaultValue={voice.language || ""} key={`${voice.id}-language`} className="mt-3" onBlur={(event) => patch({ language: event.target.value })} />
      <TextArea aria-label="Descripción de la voz" defaultValue={voice.description || ""} key={`${voice.id}-description`} className="mt-3" onBlur={(event) => patch({ description: event.target.value })} />
      <select
        aria-label="Personaje asociado"
        className="mt-3 bg-transparent py-2 text-sm text-white outline-none"
        value={voice.characterId || ""}
        onChange={(event) => patch({ characterId: event.target.value || undefined })}
      >
        <option value="">Sin personaje</option>
        {(data.universe?.characters ?? []).map((character) => (
          <option key={character.id} value={character.id}>{character.name}</option>
        ))}
      </select>
      <div className="mt-4 flex items-center gap-4">
        <button type="button" className="text-[10px] font-black uppercase tracking-[0.1em] text-white/60" onClick={() => fileRef.current?.click()}>Importar muestra</button>
        <button
          type="button"
          className="text-[10px] font-black uppercase tracking-[0.1em] text-white/40"
          onClick={() => {
            const result = deleteLibraryEntity(data, "voice", voice.id);
            if (!result.ok) onNotice(result.dependents?.join(" · ") || "En uso.");
            else {
              onChange(result.data);
              onBack();
            }
          }}
        >
          Eliminar
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          className="hidden"
          aria-label="Muestra de audio"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            void readFiles(event.target.files!, "audio").then((clips) => {
              if (clips[0]) patch({ sampleAssetId: clips[0].assetId });
            });
          }}
        />
      </div>
      {voice.sampleAssetId ? <audio className="mt-4 w-full" controls src={voice.sampleAssetId} /> : null}
    </div>
  );
}
