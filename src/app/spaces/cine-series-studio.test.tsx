import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CineStudio } from "./CineStudio";
import { chooseCineSeriesProduction, convertCineIndividualToSeries } from "./cine-series-setup";
import { createEmptyCineNodeData, normalizeCineData, type CineNodeData } from "./cine-types";

function studio(data: CineNodeData, onChange = vi.fn(), onCancelProductionChoice = vi.fn()) {
  const onClose = vi.fn();
  render(
    <CineStudio
      nodeId="cine_1"
      data={data}
      onChange={onChange}
      onClose={onClose}
      onCancelProductionChoice={onCancelProductionChoice}
    />,
  );
  return { onChange, onClose, onCancelProductionChoice };
}

describe("Cine series studio", () => {
  it("offers individual or series on a new node and cancel writes nothing", async () => {
    const user = userEvent.setup();
    const pending = normalizeCineData({ ...createEmptyCineNodeData(), productionChoice: "pending" });
    const { onChange, onCancelProductionChoice } = studio(pending);
    expect(screen.getByRole("button", { name: /Producción individual/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Serie/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancelProductionChoice).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("commits an individual or an empty series from the choice", async () => {
    const user = userEvent.setup();
    const pending = normalizeCineData({ ...createEmptyCineNodeData(), productionChoice: "pending" });
    const onIndividual = vi.fn();
    studio(pending, onIndividual);
    await user.click(screen.getByRole("button", { name: /Producción individual/ }));
    expect(onIndividual.mock.calls[0][0].productionMode).toBe("single");
    expect(onIndividual.mock.calls[0][0].productionChoice).toBeUndefined();
    expect(onIndividual.mock.calls[0][0].universe).toBeUndefined();

    const onSeries = vi.fn();
    studio(pending, onSeries);
    await user.click(screen.getAllByRole("button", { name: /^Serie/ })[1]);
    const chosen = onSeries.mock.calls[0][0] as CineNodeData;
    expect(chosen.productionMode).toBe("series");
    expect(chosen.productionChoice).toBeUndefined();
    expect(chosen.chapters).toEqual([]);
    expect(chosen.universe?.characters).toEqual([]);
  });

  it("shows the series shell, empty states, and keeps a cancelled revert", async () => {
    const user = userEvent.setup();
    const series = normalizeCineData(chooseCineSeriesProduction(createEmptyCineNodeData()));
    const onChange = vi.fn();
    studio(series, onChange);
    expect(screen.getByLabelText("Nombre de la serie")).toHaveValue("Serie");
    await user.click(screen.getByRole("button", { name: "Personajes" }));
    await user.click(screen.getByRole("button", { name: "Añadir personaje" }));
    expect(screen.getAllByRole("button", { name: "Importar imágenes" }).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Atrezo" }));
    expect(screen.getByRole("heading", { name: "Atrezo" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Voces" }));
    expect(screen.getByRole("heading", { name: "Voces" })).toBeInTheDocument();
    onChange.mockClear();
    await user.click(screen.getByLabelText("Menú de producción"));
    await user.click(screen.getByRole("button", { name: "Convertir en producción individual" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("converts an individual after confirmation and can return while it is still reversible", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    const individual = normalizeCineData({
      ...createEmptyCineNodeData(),
      manualScript: "Lara mira la mesa.",
      characters: [{ id: "lara", name: "Lara", role: "protagonist", description: "", visualPrompt: "Lara", lockedTraits: [], generatedImageAssetId: "asset://lara" }],
    });
    const onChange = vi.fn();
    studio(individual, onChange);
    expect(screen.queryByRole("button", { name: /Capítulos/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Serie" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Serie" }));
    await user.click(screen.getByRole("button", { name: "Convertir" }));
    const converted = onChange.mock.calls[0][0] as CineNodeData;
    expect(converted.productionMode).toBe("series");
    expect(converted.chapters).toHaveLength(1);
    expect(converted.chapters?.[0]?.script.text).toBe("Lara mira la mesa.");
    expect(converted.characters[0]?.generatedImageAssetId).toBe("asset://lara");
    expect(converted.universe?.characters[0]?.generatedImageAssetId).toBe("asset://lara");

    onChange.mockClear();
    studio(normalizeCineData(converted), onChange);
    await user.click(screen.getByRole("button", { name: "Personajes" }));
    expect(screen.getByText("Lara")).toBeInTheDocument();
    onChange.mockClear();
    await user.click(screen.getByLabelText("Menú de producción"));
    await user.click(screen.getByRole("button", { name: "Convertir en producción individual" }));
    await user.click(screen.getByRole("button", { name: "Volver" }));
    const reverted = onChange.mock.calls.at(-1)?.[0] as CineNodeData;
    expect(reverted.productionMode).toBe("single");
    expect(reverted.chapters).toBeUndefined();
    expect(convertCineIndividualToSeries(converted)).toBe(converted);
  });

  it("opens an empty chapter on the script and an empty storyboard", async () => {
    cleanup();
    const user = userEvent.setup();
    const series = normalizeCineData(chooseCineSeriesProduction(createEmptyCineNodeData()));
    const onChange = vi.fn();
    studio(series, onChange);
    onChange.mockClear();
    await user.click(screen.getByRole("button", { name: "Empezar desde cero" }));
    const created = onChange.mock.calls.map((call) => call[0] as CineNodeData).find((item) => item.chapters?.length === 1);
    expect(created).toBeTruthy();
    expect(created.chapters).toHaveLength(1);
    cleanup();
    studio(normalizeCineData(created));
    await user.click(screen.getAllByRole("button", { name: /Capítulo 1/ })[0]!);
    expect(screen.getByLabelText("Adjuntar guion")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Storyboard" }));
    expect(screen.getByText("Todavía no hay planos. Interpreta el guion para construir el storyboard.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Vídeo" }));
    expect(screen.getByText("Todavía no hay planos de vídeo.")).toBeInTheDocument();
  });
});
