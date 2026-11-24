"use client";

import React, { useState } from "react";
import type { CineNodeData, CineUniverseImportItem, CineUniverseImportKind, CineUniverseImportProposal } from "../cine-types";
import { acceptUniverseDirection, applyUniverseImport, updateUniverseImportItem } from "../cine-universe-import";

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

export function CineUniverseImportReview({ data, onChange }: { data: CineNodeData; onChange: (next: CineNodeData) => void }) {
  const proposal = pending(data);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  if (!proposal) return <p className="note">No hay una propuesta pendiente. Adjunta un documento desde el resumen.</p>;
  const selected = proposal.items.find((item) => item.id === selectedId) ?? null;
  const included = proposal.items.filter((item) => item.accepted !== false && item.disposition !== "discard");

  return (
    <div data-cine-universe-import>
      <div className="head">
        <div>
          <h1>Universo propuesto</h1>
          <p className="note">{proposal.sourceName} · {included.length} recursos listos · la lectura local no gasta créditos</p>
        </div>
        <div className="row">
          <button type="button" className="ghost" onClick={() => onChange(applyUniverseImport(rejectAll(data, proposal.id), proposal.id))}>Descartar</button>
          <button type="button" className="primary" onClick={() => onChange(applyUniverseImport(data, proposal.id))}>Incorporar seleccionados</button>
        </div>
      </div>
      {proposal.directionNote ? <p className="note">{proposal.directionNote}</p> : null}
      {proposal.directionPrompt ? (
        <button type="button" className="ghost" onClick={() => onChange(acceptUniverseDirection(data, proposal.id, !proposal.directionAccepted))}>
          {proposal.directionAccepted ? "La nota de dirección se incorporará" : "Incorporar la nota de dirección"}
        </button>
      ) : null}
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {GROUPS.map((group) => {
            const items = proposal.items.filter((item) => group.kind === "reference" ? isReference(item.kind) : item.kind === group.kind);
            if (!items.length) return null;
            return (
              <section key={group.title}>
                <h2>{group.title}</h2>
                <div className={group.kind === "character" ? "cast" : group.kind === "location" ? "places" : "props"}>
                  {items.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      className={item.kind === "character" ? `portrait${selectedId === item.id ? " on" : ""}` : item.kind === "prop" ? `prop${selectedId === item.id ? " on" : ""}` : `tile${selectedId === item.id ? " on" : ""}`}
                      onClick={() => setSelectedId(item.id)}
                    >
                      {item.assetId ? <img src={item.assetId} alt="" /> : <span className="bare-face">Sin imagen</span>}
                      <span><strong>{item.name}</strong><em>{item.accepted === false || item.disposition === "discard" ? "Fuera" : item.disposition === "complement" ? "Vista" : "Nuevo"}</em></span>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        {selected ? <Inspector data={data} proposal={proposal} item={selected} onChange={onChange} /> : null}
      </div>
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
      <p className="note">{item.provenance?.document}{item.provenance?.page ? ` · página ${item.provenance.page}` : ""} · {item.confidence === "explicit" ? "Nombre escrito" : item.confidence === "proposal" ? "Pendiente de asignar" : "Lectura de la página"}</p>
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
