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
      className="fixed inset-0 z-[100090] flex flex-col bg-[#0b0f14] text-white"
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
      <div className="grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-2">
        <button
          type="button"
          data-cine-choice-individual
          onClick={onIndividual}
          className="group flex flex-col items-center justify-center gap-6 border-b border-white/10 px-8 py-12 text-center transition hover:bg-white/[0.03] sm:border-b-0 sm:border-r"
        >
          <span className="flex aspect-video w-[min(100%,280px)] items-center justify-center border border-white/15 bg-white/[0.04] transition group-hover:border-[var(--foldder-studio-accent,#de323f)]">
            <span className="h-[72%] w-[78%] bg-[var(--foldder-studio-accent,#de323f)]/25" />
          </span>
          <span>
            <span className="block text-[12px] font-black uppercase tracking-[0.14em] text-white">Individual</span>
            <span className="mt-1 block text-[11px] text-white/45">Una pieza</span>
          </span>
        </button>
        <button
          type="button"
          data-cine-choice-series
          onClick={onSeries}
          className="group flex flex-col items-center justify-center gap-6 px-8 py-12 text-center transition hover:bg-white/[0.03]"
        >
          <span className="flex w-[min(100%,280px)] items-end justify-center gap-2">
            <span className="h-16 w-14 bg-white/10 transition group-hover:bg-[var(--foldder-studio-accent,#de323f)]/35" />
            <span className="h-24 w-16 bg-white/16 transition group-hover:bg-[var(--foldder-studio-accent,#de323f)]/55" />
            <span className="h-14 w-14 bg-white/10 transition group-hover:bg-[var(--foldder-studio-accent,#de323f)]/35" />
          </span>
          <span>
            <span className="block text-[12px] font-black uppercase tracking-[0.14em] text-white">Serie</span>
            <span className="mt-1 block text-[11px] text-white/45">Capítulos, un universo</span>
          </span>
        </button>
      </div>
    </div>
  );
}
