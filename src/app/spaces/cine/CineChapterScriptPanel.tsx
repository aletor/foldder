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
    <section className="border-b border-white/10 px-4 py-3" aria-label="Guion del capítulo">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-white/80">
          Adjuntar guion
          <input
            className="ml-3 text-xs text-white/60"
            aria-label="Adjuntar guion"
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp"
            onChange={(event) => void importFiles(event.target.files)}
          />
        </label>
        <button type="button" className="text-sm text-white" onClick={() => onChange(setChapterScriptMode(data, chapter.id, "literary"))}>Literario</button>
        <button type="button" className="text-sm text-white" onClick={() => onChange(setChapterScriptMode(data, chapter.id, "technical"))}>Técnico</button>
        <button type="button" className="text-sm font-semibold text-white" onClick={() => onChange(interpretChapter(data, chapter.id))}>
          {chapter.script.scriptMode === "technical" ? "Interpretar" : "Analizar"}
        </button>
        {chapter.pendingDocumentId ? (
          <button type="button" className="text-sm text-amber-100" onClick={() => onChange(acceptPendingDocument(data, chapter.id))}>Usar el documento nuevo</button>
        ) : null}
        {chapter.planningReview === "needs_user_match" ? (
          <button type="button" className="text-sm text-amber-100" onClick={() => onChange(acceptProposedPlan(data, chapter.id))}>Revisar y sustituir la planificación</button>
        ) : null}
      </div>
      <p className="mt-2 text-sm text-white/55">
        {chapter.script.scriptMode === "technical" ? "Técnico" : "Literario"}
        {chapter.script.sourceName ? ` · ${chapter.script.sourceName}` : ""}
        {chapter.scenes.length ? ` · ${chapter.scenes.length} planos · ${total}s` : ""}
        {chapter.declaredDurationSeconds ? ` · documento ${chapter.declaredDurationSeconds}s` : ""}
      </p>
      {message ? <p className="mt-1 text-sm text-white/45">{message}</p> : null}
      {chapter.pendingDocumentId ? <p className="mt-1 text-sm text-amber-100/80">Hay un documento nuevo. La planificación aprobada sigue vigente hasta que lo aceptes.</p> : null}
      {activeDocument?.needsVisualAnalysis ? (
        <p className="mt-1 text-sm text-amber-100/80">Este original no tiene capa de texto suficiente. Importarlo no gasta créditos. Pega la lectura en el guion para interpretarla. No se lanza una lectura visual automática.</p>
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
      {chapter.script.scriptMode === "technical" && chapter.scenes.length ? (
        <ol className="mt-3 grid gap-2">
          {chapter.scenes.map((scene) => (
            <li key={scene.id} className="text-sm leading-relaxed text-white/80">
              <span className="font-semibold text-white">{scene.title}</span>
              {scene.durationSeconds !== undefined ? ` · ${scene.durationSeconds}s` : " · duración pendiente"}
              {scene.document?.timecodeIn ? ` · ${scene.document.timecodeIn}–${scene.document.timecodeOut}` : ""}
              {scene.shot.action ? ` · ${scene.shot.action}` : ""}
              {scene.voiceOver ? ` · “${scene.voiceOver}”` : ""}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
