"use client";

import React, { useState } from "react";
import {
  acceptPendingDocument,
  acceptProposedPlan,
  assignAssociationAlias,
  confirmChapterAssociation,
  createResourceForAssociation,
  importChapterDocument,
  interpretChapter,
  setChapterScriptMode,
  setChapterScriptText,
} from "../cine-script";
import { extractImageScript, extractScriptFile } from "../cine-script-extract";
import { readActiveCineChapter, type CineNodeData } from "../cine-types";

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
  onChange,
}: {
  data: CineNodeData;
  chapterId: string;
  associationId: string;
  mention: string;
  status: "resolved" | "doubtful" | "absent";
  kind: "character" | "location" | "zone" | "prop" | "voice" | "reference";
  onChange: (next: CineNodeData) => void;
}) {
  const [entityId, setEntityId] = useState("");
  const options = kind === "prop" ? data.universe?.props : kind === "character" ? data.universe?.characters : data.universe?.locations;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-white/75">
      <span>{mention} · {status === "doubtful" ? "dudosa" : "ausente"}</span>
      <select aria-label={`Asociar ${mention}`} value={entityId} className="bg-transparent" onChange={(event) => setEntityId(event.target.value)}>
        <option value="">Elegir</option>
        {options?.map((entity) => <option key={entity.id} value={entity.id}>{entity.name}</option>)}
      </select>
      <button type="button" disabled={!entityId} onClick={() => onChange(confirmChapterAssociation(data, chapterId, associationId, entityId))}>Confirmar</button>
      <button type="button" disabled={!entityId} onClick={() => onChange(assignAssociationAlias(data, chapterId, associationId, entityId))}>Guardar alias</button>
      <button type="button" onClick={() => onChange(createResourceForAssociation(data, chapterId, associationId))}>Crear recurso</button>
    </div>
  );
}

export function CineChapterScriptPanel({ data, onChange }: { data: CineNodeData; onChange: (next: CineNodeData) => void }) {
  const chapter = readActiveCineChapter(data);
  const [message, setMessage] = useState("");
  if (!chapter) return null;
  const activeDocument = chapter.documents?.find((item) => item.id === chapter.activeDocumentId) ?? chapter.documents?.at(-1);
  const total = chapter.scenes.reduce((sum, scene) => sum + (scene.durationSeconds ?? 0), 0);

  const importFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const files = [...list];
    const images = files.filter((file) => /\.(png|jpe?g|webp|gif)$/i.test(file.name));
    const documents = files.filter((file) => !images.includes(file));
    let next = data;
    for (const file of documents) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      next = importChapterDocument(next, chapter.id, await extractScriptFile(file.name, bytes));
    }
    if (images.length) {
      const pages = [];
      for (const file of images) pages.push({ assetId: await readFile(file) });
      next = importChapterDocument(next, chapter.id, extractImageScript(images.map((file) => file.name).join(", "), pages));
    }
    onChange(next);
    setMessage("Documento conservado. La interpretación espera a que pulses el botón.");
  };

  return (
    <section className={chapter.scenes.length ? "" : "drop"} aria-label="Guion del capítulo">
      <div className="row">
        <button type="button" className="primary" onClick={() => document.getElementById(`cine-script-file-${chapter.id}`)?.click()}>Adjuntar guion</button>
        <input id={`cine-script-file-${chapter.id}`} className="is-hidden" aria-label="Adjuntar guion" type="file" multiple accept=".pdf,.docx,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp" onChange={(event) => void importFiles(event.target.files)} />
      </div>
      <label className="note">Escribir o pegar el guion
        <textarea
          aria-label="Texto del guion"
          defaultValue={chapter.script.text}
          key={chapter.script.sourceName || chapter.id}
          onBlur={(event) => {
            if (event.target.value !== chapter.script.text) onChange(setChapterScriptText(data, chapter.id, event.target.value));
          }}
          style={{ display: "block", width: "100%", minHeight: 120, marginTop: 8, background: "#111", border: "1px solid #252525", padding: 8 }}
        />
      </label>
      {chapter.script.text.trim() || chapter.documents?.length ? (
      <div className="row">
        <p className="note">{chapter.script.scriptMode === "technical" ? "Guion técnico detectado en la elección actual. Cine respetará los planos del documento." : "Cine propondrá los planos a partir del texto."}</p>
        <button type="button" className="ghost" aria-pressed={chapter.script.scriptMode === "literary"} onClick={() => onChange(setChapterScriptMode(data, chapter.id, "literary"))}>Proponer planos</button>
        <button type="button" className="ghost" aria-pressed={chapter.script.scriptMode === "technical"} onClick={() => onChange(setChapterScriptMode(data, chapter.id, "technical"))}>Respetar los planos</button>
        <button type="button" className="primary" onClick={() => onChange(interpretChapter(data, chapter.id))}>Preparar planos</button>
        {chapter.pendingDocumentId ? (
          <button type="button" className="text-sm text-amber-100" onClick={() => onChange(acceptPendingDocument(data, chapter.id))}>Usar el documento nuevo</button>
        ) : null}
        {chapter.planningReview === "needs_user_match" ? (
          <button type="button" className="text-sm text-amber-100" onClick={() => onChange(acceptProposedPlan(data, chapter.id))}>Revisar y sustituir la planificación</button>
        ) : null}
      </div>
      ) : <p className="note">Cuando haya texto, podrás preparar los planos. Todavía no hace falta elegir cómo interpretarlos.</p>}
      {chapter.script.text.trim() || chapter.documents?.length ? (
      <p className="mt-2 text-sm text-white/55">
        {chapter.script.scriptMode === "technical" ? "Se respetan los planos del guion" : "Cine propondrá los planos"}
        {chapter.script.sourceName ? ` · ${chapter.script.sourceName}` : ""}
        {chapter.scenes.length ? ` · ${chapter.scenes.length} planos · ${total}s` : ""}
        {chapter.declaredDurationSeconds ? ` · documento ${chapter.declaredDurationSeconds}s` : ""}
      </p>
      ) : null}
      {message ? <p className="mt-1 text-sm text-white/45">{message}</p> : null}
      {chapter.pendingDocumentId ? <p className="mt-1 text-sm text-amber-100/80">Hay un documento nuevo. La planificación aprobada sigue vigente hasta que lo aceptes.</p> : null}
      {activeDocument?.needsVisualAnalysis ? (
        <p className="mt-1 text-sm text-amber-100/80">Este original no tiene capa de texto suficiente. Importarlo no gasta créditos. Pega la lectura en el guion para interpretarla. La misma visión del universo podría transcribirlo más adelante, en una llamada que tendrías que confirmar. Hoy no se lanza sola.</p>
      ) : null}
      {chapter.planningReview === "needs_user_match" ? <p className="mt-1 text-sm text-amber-100/80">No se puede emparejar esta versión con la planificación anterior. No se ha sustituido.</p> : null}
      {chapter.timing?.length ? (
        <ul className="mt-2 space-y-1 text-sm text-white/70">
          {chapter.timing.slice(0, 6).map((issue) => <li key={`${issue.kind}-${issue.shot}-${issue.message}`}>{issue.message}</li>)}
        </ul>
      ) : null}
      {chapter.associations?.filter((item) => item.status !== "resolved").map((item) => (
        <AssociationRow key={item.id} data={data} chapterId={chapter.id} associationId={item.id} mention={item.mention} status={item.status} kind={item.kind} onChange={onChange} />
      ))}
      {chapter.scenes.length ? (
        <table className="plan">
          <thead>
            <tr><th>#</th><th>Duración</th><th>Plano</th><th>Acción</th><th>Locución</th></tr>
          </thead>
          <tbody>
            {chapter.scenes.map((scene) => (
              <tr key={scene.id}>
                <td>{scene.order}</td>
                <td>{scene.durationSeconds !== undefined ? `${scene.durationSeconds} s` : "—"}</td>
                <td>{scene.title}</td>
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
