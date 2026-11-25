"use client";

import React, { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { CineNodeData, CineUniverseImportItem, CineUniverseImportKind, CineUniverseImportProposal } from "../cine-types";
import { acceptUniverseDirection, applyUniverseImport, updateUniverseImportItem } from "../cine-universe-import";
import { universeVisionCandidates, universeVisionCostLabel, selectUniverseVisionImages } from "../cine-universe-vision";

const GROUPS: Array<{ kind: CineUniverseImportKind | "reference"; title: string }> = [
  { kind: "character", title: "Personajes" },
  { kind: "location", title: "Localizaciones" },
  { kind: "prop", title: "Atrezo" },
  { kind: "reference", title: "Referencias" },
];

function isReference(kind: CineUniverseImportKind): boolean {
  return kind === "style" || kind === "lighting" || kind === "composition" || kind === "storyboard";
}

function pending(data: CineNodeData): CineUniverseImportProposal | undefined {
  return data.universe?.importProposals?.find((proposal) => proposal.status === "pending_review");
}

export function CineUniverseImportReview({
  data,
  onChange,
  onAnalyze,
  analyzing = false,
  message = "",
  progress = "",
}: {
  data: CineNodeData;
  onChange: (next: CineNodeData) => void;
  onAnalyze?: () => Promise<void>;
  analyzing?: boolean;
  message?: string;
  progress?: string;
}) {
  const proposal = pending(data);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [briefing, setBriefing] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const wasAnalyzingRef = useRef(false);
  useEffect(() => {
    if (analyzing) {
      wasAnalyzingRef.current = true;
      setBriefing(true);
      return;
    }
    if (wasAnalyzingRef.current) {
      wasAnalyzingRef.current = false;
      if (message) setBriefing(true);
      else {
        setBriefing(false);
        setResultOpen(true);
      }
      return;
    }
    if (message) setBriefing(true);
  }, [analyzing, message]);
  if (!proposal) return <p className="note">No hay una propuesta pendiente. Adjunta un documento desde el resumen.</p>;
  const selected = proposal.items.find((item) => item.id === selectedId) ?? null;
  const included = proposal.items.filter((item) => item.accepted !== false && item.disposition !== "discard");
  const candidates = universeVisionCandidates(proposal.items);
  const visionImages = selectUniverseVisionImages(candidates);
  const omitted = Math.max(0, candidates.length - visionImages.length);
  const intelligent = proposal.analysis === "intelligent";
  const report = proposal.visionReport;

  return (
    <div data-cine-universe-import>
      <div className="head">
        <div>
          <h1>Universo propuesto</h1>
          <p className="note">{proposal.sourceName} · {included.length} recursos listos · {intelligent ? "organizado con IA, todavía sin guardar" : "lectura básica, sin créditos"}</p>
        </div>
        <div className="row">
          {onAnalyze ? <button type="button" className="ghost" disabled={analyzing || !visionImages.length} onClick={() => setBriefing(true)}>{intelligent ? "Volver a organizar" : "Organizar con IA"}</button> : null}
          <button type="button" className="ghost" onClick={() => onChange(applyUniverseImport(rejectAll(data, proposal.id), proposal.id))}>No incluir</button>
          <button type="button" className="primary" onClick={() => onChange(applyUniverseImport(data, proposal.id))}>Guardar universo</button>
        </div>
      </div>
      {analyzing ? <p className="note" role="status">Analizando el documento con visión… puede tardar un minuto. No pulses de nuevo.</p> : null}
      {message ? <p role="alert" style={{ color: "#f0b4b4", border: "1px solid #5a3030", padding: "8px 10px" }}>{message}</p> : null}
      {proposal.directionNote ? <p className="note">{proposal.directionNote}</p> : null}
      {proposal.directionPrompt ? (
        <button type="button" className="ghost" onClick={() => onChange(acceptUniverseDirection(data, proposal.id, !proposal.directionAccepted))}>
          {proposal.directionAccepted ? "La nota de dirección se incorporará" : "Incorporar la nota de dirección"}
        </button>
      ) : null}
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {proposal.directionPrompt ? (
            <section>
              <h2>Dirección artística</h2>
              <p className="note">{proposal.directionPrompt}</p>
            </section>
          ) : null}
          {GROUPS.map((group) => {
            const items = proposal.items.filter((item) => group.kind === "reference" ? isReference(item.kind) : item.kind === group.kind);
            if (!items.length) return null;
            return (
              <section key={group.title}>
                <h2>{group.title}</h2>
                <div className={group.kind === "character" ? "cast" : group.kind === "location" ? "places" : "props"}>
                  {rootsOf(items).map((item) => {
                    const views = items.filter((entry) => entry.id !== item.id && entry.disposition === "complement" && (entry.groupId === item.groupId || entry.matchId === item.id || entry.matchId === item.groupId));
                    return (
                      <div key={item.id}>
                        <button
                          type="button"
                          className={item.kind === "character" ? `portrait${selectedId === item.id ? " on" : ""}` : item.kind === "prop" ? `prop${selectedId === item.id ? " on" : ""}` : `tile${selectedId === item.id ? " on" : ""}`}
                          onClick={() => setSelectedId(item.id)}
                        >
                          {item.assetId ? <img src={item.assetId} alt="" /> : <span className="bare-face">Sin imagen</span>}
                          <span><strong>{item.name}</strong><em>{itemLabel(item)}</em></span>
                        </button>
                        {views.length ? (
                          <div className="row">
                            {views.map((view) => (
                              <button type="button" key={view.id} className="ghost" onClick={() => setSelectedId(view.id)}>
                                {view.assetId ? <img src={view.assetId} alt="" style={{ width: 42, height: 56, objectFit: "cover" }} /> : view.view || "Vista"}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
        {selected ? <Inspector data={data} proposal={proposal} item={selected} onChange={onChange} /> : null}
      </div>
      {briefing ? (
        <div className="dialog" role="dialog" aria-label="Importación inteligente" style={{ zIndex: 80 }}>
          <article>
            <h2>Organizar con IA</h2>
            <p className="note">{universeVisionCostLabel(visionImages.length)}{omitted ? ` ${omitted} quedan fuera: primero entran personajes y espacios.` : ""}</p>
            <p className="note">{intelligent ? "Es otra llamada de pago." : "Adjuntar el documento no ha consumido créditos."} La lectura básica se conserva si cancelas.</p>
            {analyzing ? <p className="note" role="status">{progress || "Analizando. Si una llamada falla, no se repite."}</p> : null}
            {message ? <p role="alert" style={{ color: "#f0b4b4", border: "1px solid #5a3030", padding: "8px 10px" }}>{message}</p> : null}
            <div className="row">
              <button type="button" className="ghost" disabled={analyzing} onClick={() => setBriefing(false)}>{message ? "Cerrar" : "Cancelar"}</button>
              <button
                type="button"
                className="primary"
                disabled={analyzing || !onAnalyze || !visionImages.length}
                onClick={() => {
                  // Pintar estado antes de serializar el body (puede bloquear el hilo varios segundos).
                  flushSync(() => setBriefing(true));
                  void onAnalyze?.();
                }}
              >
                {analyzing ? "Analizando…" : message ? "Reintentar (otro coste)" : "Confirmar análisis"}
              </button>
            </div>
          </article>
        </div>
      ) : null}
      {resultOpen ? (
        <div className="dialog" role="dialog" aria-label="Resultado de la organización" style={{ zIndex: 90 }}>
          <article style={{ width: "min(520px, 100%)" }}>
            <h2>Resultado</h2>
            <p className="note">Esto todavía no está en el universo. Revisa y pulsa Guardar universo.</p>
            <p>Personajes: {report?.characters.length ? report.characters.join(", ") : "no se han identificado nombres nuevos."}</p>
            <p>Interiores: {report?.interiors.length ? report.interiors.join(", ") : "ninguno."}</p>
            <p>Exteriores: {report?.exteriors.length ? report.exteriors.join(", ") : "ninguno. Si una fachada sigue como interior, cámbiala al guardar."}</p>
            <p>Objetos: {report?.props.length ? report.props.join(", ") : "ninguno."}</p>
            <p className="note">{report?.review ? `${report.review} elementos quedan pendientes de identificar.` : "No hay elementos marcados para revisar."}</p>
            {report?.omitted.length ? <p className="note">No han entrado en esta llamada las imágenes {report.omitted.join(", ")}. El máximo es 16. No se ha hecho otra llamada.</p> : null}
            {report?.direction ? (
              <>
                <p>{report.direction}</p>
                <button type="button" className="ghost" onClick={() => onChange(acceptUniverseDirection(data, proposal.id, !proposal.directionAccepted))}>
                  {proposal.directionAccepted ? "La dirección se guardará" : "Usar esta dirección"}
                </button>
              </>
            ) : (
              <p className="note">No ha propuesto una dirección artística. Siguen los valores iniciales: Naturalista / Realista y Film Emulation. No vienen del documento.</p>
            )}
            <div className="row">
              <button type="button" className="ghost" onClick={() => setResultOpen(false)}>Ver la propuesta</button>
              <button type="button" className="primary" onClick={() => { onChange(applyUniverseImport(data, proposal.id)); setResultOpen(false); }}>Guardar universo</button>
            </div>
          </article>
        </div>
      ) : null}
    </div>
  );
}

function Inspector({
  data,
  proposal,
  item,
  onChange,
}: {
  data: CineNodeData;
  proposal: CineUniverseImportProposal;
  item: CineUniverseImportItem;
  onChange: (next: CineNodeData) => void;
}) {
  const patch = (values: Partial<Pick<CineUniverseImportItem, "name" | "kind" | "accepted" | "disposition" | "matchId">>) => {
    onChange(updateUniverseImportItem(data, proposal.id, item.id, values));
  };
  const targets = candidateTargets(data, proposal, item.kind);
  return (
    <aside className="inspector">
      <h2>{item.name}</h2>
      {item.assetId ? <img src={item.assetId} alt="" style={{ width: "100%", aspectRatio: "3/4", objectFit: "cover" }} /> : null}
      <p className="note">{item.provenance?.document}{item.provenance?.page ? ` · página ${item.provenance.page}` : ""} · {item.review ? "Pendiente de revisión" : item.confidence === "explicit" ? "Nombre escrito" : item.confidence === "proposal" ? "Pendiente de asignar" : "Lectura de la página"}{item.relation === "master_proposal" ? " · no sustituye la maestra" : ""}</p>
      <label className="block">Nombre
        <input aria-label="Nombre del recurso" value={item.name} onChange={(event) => patch({ name: event.target.value })} style={{ width: "100%", background: "transparent", border: 0, borderBottom: "1px solid #252525" }} />
      </label>
      <div className="row">
        <button type="button" className="ghost" onClick={() => patch({ disposition: "new", accepted: true, matchId: undefined })}>Nuevo</button>
        <button type="button" className="ghost" onClick={() => patch({ disposition: "complement", accepted: true })}>Añadir vista</button>
        <button type="button" className="ghost" onClick={() => patch({ disposition: "discard", accepted: false })}>Descartar</button>
      </div>
      {item.disposition === "complement" ? (
        <label className="block">Ficha
          <select aria-label="Ficha existente" value={item.matchId || ""} onChange={(event) => patch({ matchId: event.target.value, disposition: "complement", accepted: true })}>
            <option value="">Elegir</option>
            {targets.map((target) => <option key={target.id} value={target.id}>{target.name}</option>)}
          </select>
        </label>
      ) : null}
      {item.description ? <p className="note">{item.description}</p> : null}
    </aside>
  );
}

function candidateTargets(data: CineNodeData, proposal: CineUniverseImportProposal, kind: CineUniverseImportKind): Array<{ id: string; name: string }> {
  const libraryKind = kind === "location" ? "locations" : kind === "prop" ? "props" : "characters";
  const existing = (data.universe?.[libraryKind] ?? []).map((card) => ({ id: card.id, name: card.name }));
  const proposed = proposal.items
    .filter((item) => item.kind === kind && item.disposition === "new" && item.groupId)
    .map((item) => ({ id: item.groupId || item.id, name: item.name }));
  return [...existing, ...proposed];
}

function rootsOf(items: CineUniverseImportItem[]): CineUniverseImportItem[] {
  const shown = new Set<string>();
  const roots: CineUniverseImportItem[] = [];
  for (const item of items) {
    if (item.disposition === "complement") continue;
    roots.push(item);
    shown.add(item.id);
    if (item.groupId) shown.add(item.groupId);
  }
  for (const item of items) {
    if (item.disposition !== "complement") continue;
    const key = item.groupId || item.matchId || item.id;
    if ([item.groupId, item.matchId, key].some((id) => id && shown.has(id))) continue;
    roots.push(item);
    shown.add(key);
  }
  return roots;
}

function itemLabel(item: CineUniverseImportItem): string {
  const state = item.accepted === false || item.disposition === "discard"
    ? "No incluir"
    : item.relation === "duplicate"
      ? "Duplicada"
      : item.relation === "wardrobe"
        ? "Vestuario"
        : item.relation === "master_proposal"
          ? "Imagen principal propuesta"
          : item.disposition === "complement"
            ? "Vista"
            : "Nuevo";
  const place = item.setting === "exterior" ? "Exterior" : item.setting === "interior" ? "Interior" : "";
  const review = item.review ? "Revisar" : "";
  return [place, state, review].filter(Boolean).join(" · ");
}

function rejectAll(data: CineNodeData, proposalId: string): CineNodeData {
  const proposal = data.universe?.importProposals?.find((item) => item.id === proposalId);
  if (!proposal || !data.universe) return data;
  return {
    ...data,
    universe: {
      ...data.universe,
      importProposals: data.universe.importProposals?.map((item) => item.id === proposalId ? { ...item, items: item.items.map((entry) => ({ ...entry, accepted: false, disposition: "discard" as const })) } : item),
    },
  };
}
