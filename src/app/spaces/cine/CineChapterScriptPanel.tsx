"use client";

import React, { useState } from "react";
import { approveChapterLevel } from "../cine-chapters";
import {
  acceptPendingDocument,
  acceptProposedPlan,
  assignAssociationAlias,
  confirmChapterAssociation,
  createResourceForAssociation,
  deferChapterAssociation,
  importAssociationImage,
  importChapterDocument,
  installSelectedProposals,
  interpretChapter,
  setChapterScriptMode,
  setChapterScriptText,
} from "../cine-script";
import { extractImageScript, extractScriptFile } from "../cine-script-extract";
import { readProductionDocument } from "../cine-script-structure";
import { applyStoryboardDirection } from "../cine-storyboard";
import { readActiveCineChapter, type CineNodeData, type CineScriptDocument } from "../cine-types";
import { libraryMaster, type LibraryGenerateRequest } from "../cine-library";
import { CineEmpty, CineSectionHead } from "./CineDesign";

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function AssociationRow({
  data,
  chapterId,
  associationId,
  mention,
  status,
  kind,
  indispensable,
  note,
  onChange,
  onGenerate,
}: {
  data: CineNodeData;
  chapterId: string;
  associationId: string;
  mention: string;
  status: "resolved" | "doubtful" | "absent";
  kind: "character" | "location" | "zone" | "prop" | "voice" | "reference";
  indispensable: boolean;
  note?: string;
  onChange: (next: CineNodeData) => void;
  onGenerate?: (request: LibraryGenerateRequest) => void;
}) {
  const [entityId, setEntityId] = useState("");
  const [cropSource, setCropSource] = useState("");
  const options = kind === "prop" ? data.universe?.props : kind === "character" ? data.universe?.characters : data.universe?.locations;
  const images = (options ?? []).flatMap((entity) => {
    const asset = libraryMaster(entity).assetId;
    return asset ? [{ id: entity.id, name: entity.name, asset }] : [];
  });
  const readImage = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onChange(importAssociationImage(data, chapterId, associationId, String(reader.result || "")));
    reader.readAsDataURL(file);
  };
  const crop = async () => {
    const source = images.find((item) => item.id === cropSource)?.asset;
    if (!source) return;
    const image = new Image();
    const loaded = await new Promise<HTMLImageElement>((resolve, reject) => {
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("crop"));
      image.src = source;
    }).catch(() => null);
    if (!loaded) return;
    const canvas = document.createElement("canvas");
    const width = Math.max(1, Math.round(loaded.naturalWidth * 0.72));
    const height = Math.max(1, Math.round(loaded.naturalHeight * 0.72));
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")?.drawImage(loaded, Math.round(loaded.naturalWidth * 0.14), Math.round(loaded.naturalHeight * 0.14), width, height, 0, 0, width, height);
    onChange(importAssociationImage(data, chapterId, associationId, canvas.toDataURL("image/jpeg", 0.9)));
  };
  const [open, setOpen] = useState(false);
  return (
    <article className="pending-card">
      <div>
        <strong>{mention}</strong>
        <p className="note">{kind === "character" ? "Personaje" : kind === "location" || kind === "zone" ? "Decorado" : kind === "prop" ? "Atrezo" : kind === "voice" ? "Voz" : "Referencia"} · {indispensable ? "Impide generar" : "Aviso"}{note ? ` · ${note}` : ""}</p>
      </div>
      <button type="button" className="ghost" onClick={() => setOpen((value) => !value)}>{open ? "Cerrar" : "Resolver"}</button>
      {open ? (
        <div className="pending-actions">
          <select aria-label={`Asociar ${mention}`} value={entityId} onChange={(event) => setEntityId(event.target.value)}>
            <option value="">Asociar a uno existente</option>
            {options?.map((entity) => <option key={entity.id} value={entity.id}>{entity.name}</option>)}
          </select>
          <button type="button" disabled={!entityId} onClick={() => onChange(confirmChapterAssociation(data, chapterId, associationId, entityId))}>Asociar</button>
          <button type="button" disabled={!entityId} onClick={() => onChange(assignAssociationAlias(data, chapterId, associationId, entityId))}>Guardar alias</button>
          <label className="ghost">Importar imagen
            <input aria-label={`Importar imagen de ${mention}`} type="file" accept="image/*" className="is-hidden" onChange={(event) => { readImage(event.target.files?.[0]); event.target.value = ""; }} />
          </label>
          <button type="button" onClick={() => onChange(createResourceForAssociation(data, chapterId, associationId))}>Crear manualmente</button>
          {onGenerate ? <button type="button" onClick={() => {
            const created = createResourceForAssociation(data, chapterId, associationId);
            onChange(created);
            const association = created.chapters?.find((item) => item.id === chapterId)?.associations?.find((item) => item.id === associationId);
            const visual = kind === "prop" ? "prop" : kind === "location" || kind === "zone" ? "location" : "character";
            if (association?.entityId) onGenerate({ kind: visual, id: association.entityId, intent: "version" });
          }}>Crear con IA</button> : null}
          <select aria-label={`Recortar referencia de ${mention}`} value={cropSource} onChange={(event) => setCropSource(event.target.value)}>
            <option value="">Recorte de una referencia</option>
            {images.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <button type="button" disabled={!cropSource} onClick={() => void crop()}>Recorte central</button>
          <button type="button" onClick={() => onChange(deferChapterAssociation(data, chapterId, associationId))}>Dejar pendiente</button>
        </div>
      ) : null}
    </article>
  );
}

export async function documentFromFile(file: File): Promise<CineScriptDocument> {
  if (file.name.toLowerCase().endsWith(".pdf")) {
    const data = await readFile(file);
    const response = await fetch("/api/spaces/cine/script-extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: file.name, data }),
    });
    const body = await response.json().catch(() => ({})) as { document?: CineScriptDocument; error?: string };
    if (!response.ok || !body.document) throw new Error(body.error || "No he podido leer el PDF.");
    return body.document;
  }
  return extractScriptFile(file.name, new Uint8Array(await file.arrayBuffer()));
}

export function ScriptProposalPicker({
  document,
  onConfirm,
}: {
  document: CineScriptDocument;
  onConfirm: (keys: string[]) => void;
}) {
  const read = readProductionDocument(document);
  const [picked, setPicked] = useState<string[]>([]);
  const [alternatives, setAlternatives] = useState(false);
  const selected = read.proposals.filter((proposal) => picked.includes(proposal.key));
  const shots = selected.reduce((sum, proposal) => sum + proposal.shotCount, 0);
  const seconds = selected.reduce((sum, proposal) => sum + proposal.durationSeconds, 0);
  const choose = (chapterTitle: string, key: string) => setPicked((current) => {
    const chapterKeys = read.chapters.find((chapter) => chapter.title === chapterTitle)?.proposals.map((proposal) => proposal.key) ?? [key];
    const without = alternatives ? current : current.filter((item) => !chapterKeys.includes(item));
    return without.includes(key) ? without.filter((item) => item !== key) : [...without, key];
  });
  return (
    <div data-cine-script-review>
      <CineSectionHead title="Propuestas de guion">
        <button type="button" className="primary" disabled={!picked.length} onClick={() => onConfirm(picked)}>Crear capítulos</button>
      </CineSectionHead>
      <p className="note">{read.chapters.length} capítulos · {read.proposals.length} propuestas. Elige una por capítulo.</p>
      <label className="note"><input type="checkbox" checked={alternatives} onChange={(event) => setAlternatives(event.target.checked)} /> Producir varias alternativas</label>
      {read.chapters.map((chapter) => (
        <section key={chapter.title} className="proposal-group">
          <h2>{chapter.title}</h2>
          <div className="proposal-row">
            {chapter.proposals.map((proposal) => {
              const thumb = document.compositionPanels?.find((panel) => panel.proposalTitle === proposal.title || panel.page === proposal.storyboardPage)?.assetId;
              return (
                <button type="button" key={proposal.key} className={picked.includes(proposal.key) ? "cine-gallery-card on" : "cine-gallery-card"} aria-pressed={picked.includes(proposal.key)} onClick={() => choose(chapter.title, proposal.key)}>
                  {thumb ? <img src={thumb} alt="" style={{ aspectRatio: "16/9", objectFit: "cover" }} /> : <span className="bare-face">Sin viñeta</span>}
                  <span className="cine-gallery-meta">
                    <strong>{proposal.title}</strong>
                    <em>{proposal.shotCount} planos · {proposal.durationSeconds} s{proposal.characters.length ? ` · ${proposal.characters.slice(0, 3).join(", ")}` : ""}</em>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
      {read.sharedNotes ? <details className="advanced"><summary>Instrucciones comunes</summary><p className="note">{read.sharedNotes.slice(0, 1600)}</p></details> : null}
      {read.postNotes ? <details className="advanced"><summary>Posproducción común</summary><p className="note">{read.postNotes.slice(0, 800)}</p></details> : null}
      <p className="note">{picked.length ? `${picked.length} capítulos · ${shots} planos · ${seconds} s` : "Elige al menos una propuesta."}</p>
    </div>
  );
}

export function CineChapterScriptPanel({ data, onChange, onGenerate }: { data: CineNodeData; onChange: (next: CineNodeData) => void; onGenerate?: (request: LibraryGenerateRequest) => void }) {
  const chapter = readActiveCineChapter(data);
  const [message, setMessage] = useState("");
  if (!chapter) return null;
  const activeDocument = chapter.documents?.find((item) => item.id === chapter.activeDocumentId) ?? chapter.documents?.at(-1);
  const read = activeDocument ? readProductionDocument(activeDocument) : null;
  const choosing = Boolean(read && read.proposals.length > 1 && !chapter.scenes.length);
  const total = chapter.scenes.reduce((sum, scene) => sum + (scene.durationSeconds ?? 0), 0);

  const importFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const files = [...list];
    const images = files.filter((file) => /\.(png|jpe?g|webp|gif)$/i.test(file.name));
    const documents = files.filter((file) => !images.includes(file));
    let next = data;
    for (const file of documents) {
      try {
        const extracted = await documentFromFile(file);
        const read = readProductionDocument(extracted);
        if (!read.valid && read.proposals.length === 0) {
          next = importChapterDocument(next, chapter.id, extracted);
          setMessage(read.reason || "No he podido interpretar el documento.");
          continue;
        }
        if (read.proposals.length > 1) next = importChapterDocument(next, chapter.id, extracted);
        else next = installSelectedProposals(next, extracted, read.proposals.map((proposal) => proposal.key), chapter.id);
        setMessage("");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "No he podido leer el archivo.");
      }
    }
    if (images.length) {
      const pages = [];
      for (const file of images) pages.push({ assetId: await readFile(file) });
      next = importChapterDocument(next, chapter.id, extractImageScript(images.map((file) => file.name).join(", "), pages));
    }
    onChange(next);
    setMessage("Documento conservado. La interpretación espera a que pulses el botón.");
  };

  const attach = () => document.getElementById(`cine-script-file-${chapter.id}`)?.click();
  return (
    <section aria-label="Guion del capítulo">
      <input id={`cine-script-file-${chapter.id}`} className="is-hidden" aria-label="Adjuntar guion" type="file" multiple accept=".pdf,.docx,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp" onChange={(event) => void importFiles(event.target.files)} />
      {choosing && activeDocument ? (
        <ScriptProposalPicker document={activeDocument} onConfirm={(keys) => onChange(installSelectedProposals(data, activeDocument, keys, chapter.id))} />
      ) : !chapter.scenes.length && !chapter.script.text.trim() && !chapter.documents?.length ? (
        <CineEmpty
          title="Guion"
          lead="Adjunta el documento del capítulo o pega el texto. Cine preparará los planos cuando lo indiques."
          action={<button type="button" className="primary" onClick={attach}>Adjuntar guion</button>}
          secondary={<button type="button" className="text-btn" onClick={() => document.querySelector<HTMLTextAreaElement>(`[data-cine-script-text="${chapter.id}"]`)?.focus()}>Escribir o pegar</button>}
        />
      ) : (
        <CineSectionHead title="Guion">
          {chapter.script.scriptMode === "technical" && chapter.scenes.length && chapter.approvals.planning !== "approved" ? (
            <button type="button" className="primary" onClick={() => onChange(applyStoryboardDirection(approveChapterLevel(data, chapter.id, "planning"), chapter.id))}>Confirmar planificación</button>
          ) : !chapter.scenes.length && (chapter.script.text.trim() || chapter.documents?.length) ? (
            <button type="button" className="primary" onClick={() => onChange(interpretChapter(setChapterScriptMode(data, chapter.id, read?.valid ? "technical" : "literary"), chapter.id))}>Preparar planos</button>
          ) : (
            <button type="button" className="ghost" onClick={attach}>Adjuntar guion</button>
          )}
        </CineSectionHead>
      )}
      {!choosing ? (
        <details className="advanced">
          <summary>{chapter.script.text.trim() ? "Texto del guion" : "Escribir o pegar el guion"}</summary>
          <textarea
            data-cine-script-text={chapter.id}
            className="cine-textarea"
            aria-label="Texto del guion"
            defaultValue={chapter.script.text}
            key={chapter.script.sourceName || chapter.id}
            onBlur={(event) => {
              if (event.target.value !== chapter.script.text) onChange(setChapterScriptText(data, chapter.id, event.target.value));
            }}
          />
        </details>
      ) : null}
      {!choosing && (chapter.script.text.trim() || chapter.documents?.length) && !chapter.scenes.length ? (
        <div className="cine-empty-secondary">
          <p className="note">{read?.valid ? "Hay planos, encuadres y tiempos en el documento." : "No hay planificación técnica. Cine puede proponer los planos."}</p>
          <button type="button" className="text-btn" onClick={() => onChange(setChapterScriptMode(data, chapter.id, chapter.script.scriptMode === "technical" ? "literary" : "technical"))}>{chapter.script.scriptMode === "technical" ? "Proponer planos en su lugar" : "Respetar los planos del documento"}</button>
          {chapter.pendingDocumentId ? <button type="button" className="text-btn" onClick={() => onChange(acceptPendingDocument(data, chapter.id))}>Usar el documento nuevo</button> : null}
          {chapter.planningReview === "needs_user_match" ? <button type="button" className="text-btn" onClick={() => onChange(acceptProposedPlan(data, chapter.id))}>Sustituir la planificación</button> : null}
        </div>
      ) : null}
      {chapter.scenes.length ? (
        <p className="note">
          {chapter.script.scriptMode === "technical" ? "Planificación del documento" : "Planificación propuesta"}
          {chapter.script.sourceName ? ` · ${chapter.script.sourceName}` : ""}
          {` · ${chapter.scenes.length} planos · ${total} s`}
        </p>
      ) : null}
      {message ? <p className="note">{message}</p> : null}
      {chapter.pendingDocumentId ? <p className="note">Hay un documento nuevo. La planificación aprobada sigue vigente hasta que lo aceptes.</p> : null}
      {activeDocument?.needsVisualAnalysis ? (
        <div>
          <p className="note">Hay páginas fotografiadas o sin texto. La transcripción visual es de pago y no se lanza.</p>
          <label className="ghost">Adjuntar páginas en orden
            <input aria-label="Adjuntar páginas fotografiadas" type="file" accept="image/*" multiple className="is-hidden" onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              if (!files.length) return;
              void Promise.all(files.map(readFile)).then((urls) => {
                const document = extractImageScript(files.map((file) => file.name).join(", "), urls.map((assetId) => ({ assetId })));
                onChange(importChapterDocument(data, chapter.id, document));
              });
            }} />
          </label>
          {activeDocument.pages.filter((page) => page.illegible).length ? <p className="note">{activeDocument.pages.filter((page) => page.illegible).length} páginas pendientes de lectura.</p> : null}
        </div>
      ) : null}
      {chapter.planningReview === "needs_user_match" ? <p className="note">No se puede emparejar esta versión con la planificación anterior.</p> : null}
      {chapter.timing?.length ? (
        <details className="advanced">
          <summary>{chapter.timing.length} avisos de locución</summary>
          <ul>
            {chapter.timing.slice(0, 6).map((issue) => <li key={`${issue.kind}-${issue.shot}-${issue.message}`} className="note">{issue.message}</li>)}
          </ul>
        </details>
      ) : null}
      {chapter.associations?.filter((item) => item.status !== "resolved").map((item) => (
        <AssociationRow key={item.id} data={data} chapterId={chapter.id} associationId={item.id} mention={item.mention} status={item.status} kind={item.kind} indispensable={item.indispensable} note={item.note} onChange={onChange} onGenerate={onGenerate} />
      ))}
      {chapter.scenes.length ? (
        <table className="plan">
          <thead>
            <tr><th>#</th><th>Duración</th><th>Encuadre</th><th>Acción</th><th>Locución</th></tr>
          </thead>
          <tbody>
            {chapter.scenes.map((scene) => (
              <tr key={scene.id}>
                <td>{scene.order}</td>
                <td>{scene.durationSeconds !== undefined ? `${scene.durationSeconds} s` : "—"}</td>
                <td>{scene.shot.shotType}</td>
                <td>{scene.shot.action || scene.visualSummary}{scene.document?.timecodeIn ? ` · ${scene.document.timecodeIn}–${scene.document.timecodeOut}` : ""}</td>
                <td>{scene.voiceOver || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}
