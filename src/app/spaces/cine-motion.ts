import type { CineMotionBeat, CineMotionDirection, CineScene } from "./cine-types";

/** Tope de clip del proveedor de vídeo actual. Sirve para planificar, no para generar. */
export const VIDEO_SEGMENT_LIMIT_SECONDS = 8;

const PROVIDER_NOTE = "El proveedor interpreta la dirección en lenguaje natural. Los tiempos del secuenciador no son un control determinista del modelo.";

function durationOf(scene: CineScene): number {
  return Math.max(1, scene.durationSeconds ?? scene.shot.durationSeconds ?? 1);
}

function frameMark(scene: CineScene): string {
  const frames = [scene.frames.single, scene.frames.start, scene.frames.end, ...(scene.frames.controls ?? [])];
  return frames.map((frame) => frame?.approvedImageAssetId || frame?.imageAssetId || "").join("|");
}

export function motionFingerprint(scene: CineScene): string {
  return [durationOf(scene), scene.shot.action || "", scene.shot.cameraMovementType || "", frameMark(scene)].join("::");
}

function explicitBeats(action: string, duration: number): CineMotionBeat[] | null {
  const matches = [...action.matchAll(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})\s*[:.]?\s*([^\n.]+)/g)];
  if (!matches.length) return null;
  return matches.map((match, index) => {
    const at = Number(match[1]) * 60 + Number(match[2]);
    const end = Number(match[3]) * 60 + Number(match[4]);
    return {
      id: `beat_${index + 1}`,
      at: Math.min(duration, Math.max(0, at)),
      duration: Math.max(0.5, Math.min(duration, end) - at),
      action: match[5]?.trim() || action,
    };
  });
}

function clauses(action: string): string[] {
  const clean = action.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const parts = clean.split(/(?<=[.!?])\s+|;\s+|\s+y luego\s+|\s+después\s+/i).map((part) => part.trim()).filter((part) => part.length > 3);
  return (parts.length ? parts : [clean]).slice(0, 4);
}

export function proposeMotion(scene: CineScene): CineMotionDirection {
  const duration = durationOf(scene);
  const action = scene.shot.action?.trim() || scene.visualSummary?.trim() || scene.title;
  const timed = explicitBeats(action, duration);
  const pieces = timed ?? clauses(action);
  const slice = duration / Math.max(1, pieces.length);
  const beats: CineMotionBeat[] = (timed ?? pieces.map((text, index) => ({
    id: `beat_${index + 1}`,
    at: Math.round(index * slice * 10) / 10,
    duration: Math.round((index === pieces.length - 1 ? duration - index * slice : slice) * 10) / 10,
    action: typeof text === "string" ? text : text.action,
  })));
  const segments: Array<{ start: number; end: number }> = [];
  for (let start = 0; start < duration; start += VIDEO_SEGMENT_LIMIT_SECONDS) {
    segments.push({ start, end: Math.min(duration, start + VIDEO_SEGMENT_LIMIT_SECONDS) });
  }
  const adaptations = segments.length > 1
    ? [`El plano dura ${duration} s. La generación tendrá que partirse en ${segments.length} segmentos de hasta ${VIDEO_SEGMENT_LIMIT_SECONDS} s. El plano sigue siendo uno.`]
    : [];
  if ((scene.frames.controls?.length ?? 0) > 0) {
    adaptations.push("Los fotogramas intermedios describen la intención. El proveedor actual no los usa como control exacto.");
  }
  const post = scene.document?.postNotes?.trim();
  return {
    status: "prepared",
    instruction: [action, scene.shot.cameraMovement, post ? `Posproducción, fuera del vídeo: ${post}` : ""].filter(Boolean).join(". "),
    beats,
    ...(scene.shot.cameraMovementType ? { cameraType: scene.shot.cameraMovementType } : {}),
    segmentLimitSeconds: VIDEO_SEGMENT_LIMIT_SECONDS,
    segments,
    providerNote: PROVIDER_NOTE,
    adaptations,
    fingerprint: motionFingerprint(scene),
  };
}

export function motionStatus(scene: CineScene): CineMotionDirection["status"] {
  if (!scene.motion) return "pending";
  if (scene.motion.status === "confirmed" && scene.motion.confirmedFingerprint !== motionFingerprint(scene)) return "outdated";
  return scene.motion.status;
}

export function confirmMotion(scene: CineScene): CineMotionDirection {
  const motion = scene.motion ?? proposeMotion(scene);
  return { ...motion, status: "confirmed", confirmedFingerprint: motionFingerprint(scene), fingerprint: motionFingerprint(scene) };
}

export function prepareSceneMotion(scene: CineScene, force = false): CineScene {
  if (!force && scene.motion && motionStatus(scene) === "confirmed") return scene;
  return { ...scene, motion: proposeMotion(scene) };
}

export function motionIssues(scene: CineScene): string[] {
  const issues: string[] = [];
  const text = `${scene.shot.action || ""} ${scene.document?.postNotes || ""}`;
  const counts = [...text.matchAll(/(\d+|un|una|dos|tres|cuatro|cinco)\s+interrogantes?/gi)].map((match) => match[1]?.toLowerCase());
  if (new Set(counts).size > 1) issues.push("El número de interrogantes no coincide. No se ha reescrito el guion.");
  if (motionStatus(scene) === "outdated") issues.push("La dirección de movimiento usa un fotograma o una duración que ya cambió.");
  return issues;
}

export function videoDirectionBrief(scene: CineScene): string {
  const motion = scene.motion;
  if (!motion) return "";
  const clock = (seconds: number) => `00:${String(Math.floor(seconds)).padStart(2, "0")}`;
  const beats = motion.beats.map((beat) => `${clock(beat.at)}–${clock(beat.at + beat.duration)} ${beat.action}`).join("\n");
  return [motion.instruction, beats, motion.providerNote, ...motion.adaptations].filter(Boolean).join("\n");
}
