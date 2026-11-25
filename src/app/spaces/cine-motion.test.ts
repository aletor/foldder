import { describe, expect, it } from "vitest";
import { confirmMotion, motionIssues, prepareSceneMotion, proposeMotion, videoDirectionBrief } from "./cine-motion";
import type { CineScene } from "./cine-types";

function shot(partial: Partial<CineScene> & { action: string; seconds: number }): CineScene {
  return {
    id: partial.id || "shot",
    order: partial.order || 1,
    title: partial.title || partial.action,
    sourceText: partial.action,
    visualSummary: partial.action,
    durationSeconds: partial.seconds,
    characters: [],
    shot: { shotType: "medium", action: partial.action, durationSeconds: partial.seconds, cameraMovementType: partial.shot?.cameraMovementType },
    framesMode: "single",
    frames: {},
    status: "draft",
    document: partial.document,
  };
}

describe("motion direction", () => {
  it("splits a six second action without adding new events", () => {
    const scene = shot({
      action: "Lara consulta su tableta. Levanta la mirada hacia la izquierda. Dirige su mirada a cámara.",
      seconds: 6,
    });
    const motion = proposeMotion(scene);
    expect(motion.beats).toHaveLength(3);
    expect(motion.beats.map((beat) => beat.action).join(" ")).not.toMatch(/sonríe|interrogante/);
    expect(motion.beats.reduce((sum, beat) => sum + beat.duration, 0)).toBeCloseTo(6, 0);
    expect(motion.segments).toEqual([{ start: 0, end: 6 }]);
  });

  it("keeps explicit times and splits a twelve second shot into provider segments", () => {
    const scene = shot({
      action: "00:00–00:04 Lara señala la pantalla. 00:04–00:12 Los interrogantes siguen sobre el texto.",
      seconds: 12,
    });
    scene.shot.cameraMovementType = "push_in";
    const motion = proposeMotion(scene);
    expect(motion.beats[0]?.at).toBe(0);
    expect(motion.beats[0]?.action).toMatch(/Lara señala/);
    expect(motion.segments).toEqual([{ start: 0, end: 8 }, { start: 8, end: 12 }]);
    expect(motion.cameraType).toBe("push_in");
    expect(motion.adaptations[0]).toMatch(/12 s/);
  });

  it("does not replace a confirmed direction and marks it outdated when the duration changes", () => {
    const scene = prepareSceneMotion(shot({ action: "Brais abre la carpeta.", seconds: 6 }));
    const confirmed = { ...scene, motion: confirmMotion(scene) };
    expect(prepareSceneMotion(confirmed).motion?.status).toBe("confirmed");
    const changed = { ...confirmed, durationSeconds: 8, shot: { ...confirmed.shot, durationSeconds: 8 } };
    expect(motionIssues(changed).join(" ")).toMatch(/cambió/);
  });

  it("prepares the eight Brais durations as one chapter of sixty seconds", () => {
    const durations = [6, 6, 6, 12, 10, 8, 5, 7];
    const actions = [
      "Lara consulta su tableta. Levanta la mirada hacia la izquierda. Dirige su mirada a cámara.",
      "Brais abre la carpeta, la cierra y se rasca la cabeza. Aparecen tres interrogantes. Luego quedan cuatro interrogantes.",
      "Lara se acerca a Brais.",
      "00:00–00:04 La cámara se acerca a la pantalla. 00:04–00:12 Los interrogantes permanecen.",
      "Lara consulta fuentes en la tableta.",
      "Lara señala el teléfono. El último interrogante sigue visible.",
      "Brais cambia la expresión y hace un gesto de aprobación.",
      "Lara está junto al ventanal, se gira hacia cámara y sonríe.",
    ];
    const scenes = durations.map((seconds, index) => prepareSceneMotion(shot({
      id: `s${index + 1}`,
      order: index + 1,
      action: actions[index]!,
      seconds,
    })));
    expect(scenes).toHaveLength(8);
    expect(scenes.reduce((sum, scene) => sum + (scene.durationSeconds || 0), 0)).toBe(60);
    expect(videoDirectionBrief(scenes[0]!)).toMatch(/Lara consulta/);
    expect(motionIssues(scenes[1]!).join(" ")).toMatch(/interrogantes/);
    expect(scenes[3]?.motion?.segments).toHaveLength(2);
    expect(scenes.every((scene) => scene.motion?.providerNote)).toBe(true);
  });
});
