"use client";

import React from "react";
import { FoldderStudioHeader } from "../FoldderStudioHeader";

export function CineProductionChoice({
  onIndividual,
  onSeries,
  onCancel,
}: {
  onIndividual: () => void;
  onSeries: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="cine-ux"
      data-foldder-studio-panel
      data-foldder-cine-studio
      data-cine-production-choice
      role="dialog"
      aria-modal="true"
      aria-label="Tipo de producción"
      style={{ ["--foldder-studio-accent" as string]: "#de323f" }}
    >
      <FoldderStudioHeader
        nodeType="cine"
        nodeLabel="Cine"
        subtitle="Nueva producción"
        onClose={onCancel}
        closeLabel="Cancelar"
      />
      <main className="stage choice-stage">
        <p className="kicker">Cine</p>
        <h1>¿Qué vas a producir?</h1>
        <div className="choice-grid">
          <button type="button" data-cine-choice-individual onClick={onIndividual}>
            <span className="choice-mark" aria-hidden>I</span>
            <strong>Producción individual</strong>
            <span>Una película, un anuncio, un cortometraje o una pieza independiente.</span>
          </button>
          <button type="button" data-cine-choice-series onClick={onSeries}>
            <span className="choice-mark" aria-hidden>S</span>
            <strong>Serie</strong>
            <span>Varios capítulos que comparten personajes, escenarios y dirección artística.</span>
          </button>
        </div>
      </main>
    </div>
  );
}
