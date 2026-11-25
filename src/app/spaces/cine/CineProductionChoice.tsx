"use client";

import React from "react";
import "./cine-cinematic.css";
import { CineGlyph, CineIconButton } from "./CineDesign";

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
      data-cine-block="choice"
      role="dialog"
      aria-modal="true"
      aria-label="Tipo de producción"
      style={{ ["--foldder-studio-accent" as string]: "#de323f" }}
    >
      <header className="top">
        <span className="mark">Cine</span>
        <span className="spacer" />
        <CineIconButton label="Cancelar" onClick={onCancel}><CineGlyph name="close" /></CineIconButton>
      </header>
      <main className="choice-split">
        <button type="button" data-cine-choice-individual aria-label="Producción individual" onClick={onIndividual}>
          <span className="kicker">Producción</span>
          <strong>Individual</strong>
          <span>Una película, un anuncio o un cortometraje. Un solo relato, de principio a fin.</span>
        </button>
        <button type="button" data-cine-choice-series aria-label="Serie" onClick={onSeries}>
          <span className="kicker">Producción</span>
          <strong>Serie</strong>
          <span>Varios capítulos con el mismo reparto, los mismos escenarios y una dirección artística.</span>
        </button>
      </main>
    </div>
  );
}
