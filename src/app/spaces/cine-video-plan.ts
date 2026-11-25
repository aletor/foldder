import { estimateGeminiVeoVideoUsd, veoResolutionMultiplier } from "@/lib/pricing-config";
import { motionStatus } from "./cine-motion";
import type { CineFrame, CineScene, CineVideoPlan } from "./cine-types";

export type CineVideoResolution = "720p" | "1080p" | "4k";

/** Capacidades reales de la ruta que Cine ya usa. No son una promesa de control exacto. */
export const CINE_VIDEO_PROVIDER = {
  id: "gemini" as const,
  name: "Gemini Veo 3.1",
  resolutions: {
    "720p": [4, 6, 8],
    "1080p": [8],
    "4k": [8],
  } satisfies Record<CineVideoResolution, number[]>,
  aspects: ["16:9", "9:16"] as const,
  imageToVideo: true,
  startAndEnd: true,
  extraReferencesWithFrames: false,
  intermediateFrames: false,
  extendVideo: false,
  generativeAudio: false,
  notes: [
    "720p acepta 4, 6 u 8 segundos. 1080p y 4K solo aceptan 8.",
    "Se puede partir de un fotograma, o de un fotograma inicial y uno final.",
    "Veo no combina referencias extra con esos fotogramas. La identidad viaja en la imagen y en el texto.",
    "El minutado del secuenciador se escribe en el prompt. El modelo no lo ejecuta como un control exacto.",
    "No hay extensión de un vídeo ya generado. El segmento siguiente no hereda el último fotograma del archivo.",
    "Esta ruta no genera audio.",
    "Seedance existe en el nodo de vídeo del lienzo. El motor de Cine no lo usa.",
  ],
};

export type CineVideoSegmentPlan = {
  index: number;
  editorialStart: number;
  editorialEnd: number;
  generatedDuration: number;
  inPoint: number;
  outPoint: number;
};

export type CineVideoJob = {
  sceneId: string;
  title: string;
  order: number;
  segmentIndex: number;
  segmentCount: number;
  editorialDuration: number;
  editorialStart: number;
  editorialEnd: number;
  generatedDuration: number;
  inPoint: number;
  outPoint: number;
  resolution: CineVideoResolution;
  prompt: string;
  warning?: string;
};

export type CineVideoIncident = { sceneId: string; title: string; message: string };

export type CineVideoReview = {
  resolution: CineVideoResolution;
  shots: number;
  editorialSeconds: number;
  segments: number;
  generativeSeconds: number;
  estimatedUsd: number;
  incidents: CineVideoIncident[];
  jobs: CineVideoJob[];
  adaptations: string[];
};

const POST_LINE = /acredit|cr[eé]dito|logo|r[oó]tulo|lower third|subt[ií]tul/i;

export function coverWithProviderDurations(editorialSeconds: number, allowed: number[]): number[] {
  const min = Math.min(...allowed);
  const max = Math.max(...allowed);
  const target = Math.max(min, editorialSeconds);
  const limit = target + max;
  const best: Array<number[] | null> = Array.from({ length: limit + 1 }, () => null);
  best[0] = [];
  for (let sum = 0; sum <= target; sum += 1) {
    const parts = best[sum];
    if (!parts) continue;
    allowed.forEach((option) => {
      const next = sum + option;
      if (next > limit) return;
      const candidate = [...parts, option];
      const current = best[next];
      if (!current || candidate.length < current.length) best[next] = candidate;
    });
  }
  let chosen: number[] | null = null;
  for (let sum = Math.ceil(target); sum <= limit; sum += 1) {
    const parts = best[sum];
    if (!parts) continue;
    const excess = sum - editorialSeconds;
    const chosenExcess = chosen ? chosen.reduce((total, item) => total + item, 0) - editorialSeconds : Number.POSITIVE_INFINITY;
    if (!chosen || excess < chosenExcess || (excess === chosenExcess && parts.length < chosen.length)) chosen = parts;
  }
  return chosen ?? [min];
}

export function planGenerativeSegments(editorialSeconds: number, resolution: CineVideoResolution = "720p"): CineVideoSegmentPlan[] {
  const duration = Math.max(1, editorialSeconds);
  const parts = coverWithProviderDurations(duration, CINE_VIDEO_PROVIDER.resolutions[resolution]);
  let cursor = 0;
  return parts.map((generated, index) => {
    const useful = Math.min(generated, Math.max(0, duration - cursor));
    const segment = {
      index,
      editorialStart: Math.round(cursor * 10) / 10,
      editorialEnd: Math.round((cursor + useful) * 10) / 10,
      generatedDuration: generated,
      inPoint: 0,
      outPoint: Math.round(useful * 10) / 10,
    };
    cursor += useful;
    return segment;
  });
}

function frameAsset(frame?: CineFrame): string | undefined {
  return frame?.approvedImageAssetId || frame?.editedImageAssetId || frame?.imageAssetId;
}

function usableFrame(scene: CineScene): boolean {
  return Boolean(frameAsset(scene.frames.single) || frameAsset(scene.frames.start));
}

function withoutPost(text: string): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter((line) => line.trim() && !POST_LINE.test(line))
    .join(" ");
}

export function segmentDirection(scene: CineScene, segment: CineVideoSegmentPlan, count = 1): string {
  const beats = (scene.motion?.beats ?? []).filter((beat) => beat.at < segment.editorialEnd && beat.at + beat.duration > segment.editorialStart);
  const action = withoutPost(beats.length ? beats.map((beat) => beat.action).join(" ") : scene.shot.action || scene.title);
  const camera = scene.motion?.cameraType || scene.shot.cameraMovementType;
  return [
    `Segment ${segment.index + 1} of ${count}. Editorial window ${segment.editorialStart}s–${segment.editorialEnd}s.`,
    action ? `Action in this window: ${action}` : "",
    camera ? `Camera intention: ${camera}. This is language for the model, not a deterministic move.` : "",
    scene.motion?.instruction ? `Direction: ${withoutPost(scene.motion.instruction)}` : "",
    "Match the approved storyboard frame, the character identity and the established art direction.",
    "Do not render credits, logos, subtitles or lower thirds.",
    "Do not generate audio.",
  ].filter(Boolean).join("\n");
}

function jobFor(scene: CineScene, segment: CineVideoSegmentPlan, count: number, resolution: CineVideoResolution): CineVideoJob {
  const adapted = segment.generatedDuration !== segment.outPoint - segment.inPoint;
  return {
    sceneId: scene.id,
    title: scene.title,
    order: scene.order,
    segmentIndex: segment.index,
    segmentCount: count,
    editorialDuration: scene.durationSeconds ?? scene.shot.durationSeconds ?? segment.editorialEnd,
    editorialStart: segment.editorialStart,
    editorialEnd: segment.editorialEnd,
    generatedDuration: segment.generatedDuration,
    inPoint: segment.inPoint,
    outPoint: segment.outPoint,
    resolution,
    prompt: segmentDirection(scene, segment, count),
    ...(adapted || count > 1
      ? { warning: count > 1
        ? "Veo no prolonga el vídeo anterior. Puede haber un salto entre segmentos."
        : `El archivo durará ${segment.generatedDuration} s. El plano sigue en ${segment.outPoint} s, sin recortar el archivo.` }
      : {}),
  };
}

export function reviewScenesForVideo(scenes: CineScene[], resolution: CineVideoResolution = "720p"): CineVideoReview {
  const visible = scenes.filter((scene) => !scene.archived);
  const incidents: CineVideoIncident[] = [];
  const jobs: CineVideoJob[] = [];
  const adaptations: string[] = [];
  visible.forEach((scene) => {
    const editorial = scene.durationSeconds ?? scene.shot.durationSeconds ?? 0;
    if (scene.video?.approvedVideoAssetId) return;
    if (!usableFrame(scene)) {
      incidents.push({ sceneId: scene.id, title: scene.title, message: "Falta un fotograma de partida." });
      return;
    }
    const motion = motionStatus(scene);
    if (motion !== "confirmed") {
      incidents.push({ sceneId: scene.id, title: scene.title, message: "La dirección de movimiento no está confirmada." });
      return;
    }
    const segments = planGenerativeSegments(editorial, resolution);
    if (segments.some((segment) => segment.generatedDuration !== segment.outPoint || segments.length > 1)) {
      adaptations.push(`${scene.title}: ${editorial} s editoriales en ${segments.map((segment) => `${segment.generatedDuration} s`).join(" + ")}.`);
    }
    segments.forEach((segment) => jobs.push(jobFor(scene, segment, segments.length, resolution)));
  });
  const generativeSeconds = jobs.reduce((sum, job) => sum + job.generatedDuration, 0);
  const rate = veoResolutionMultiplier(resolution);
  return {
    resolution,
    shots: visible.length,
    editorialSeconds: visible.reduce((sum, scene) => sum + (scene.durationSeconds ?? scene.shot.durationSeconds ?? 0), 0),
    segments: jobs.length,
    generativeSeconds,
    estimatedUsd: Math.round(jobs.reduce((sum, job) => sum + estimateGeminiVeoVideoUsd(job.generatedDuration) * rate, 0) * 100) / 100,
    incidents,
    jobs,
    adaptations,
  };
}

export function jobsForScene(scene: CineScene, resolution: CineVideoResolution = "720p"): CineVideoJob[] {
  if (scene.video?.approvedVideoAssetId || !usableFrame(scene)) return [];
  const editorial = scene.durationSeconds ?? scene.shot.durationSeconds ?? 1;
  const segments = planGenerativeSegments(editorial, resolution);
  return segments.map((segment) => jobFor(scene, segment, segments.length, resolution));
}

export type CineVideoQueueResult = {
  completed: string[];
  stopped?: string;
};

export async function runCineVideoQueue(
  jobs: CineVideoJob[],
  options: {
    generate: (job: CineVideoJob) => Promise<{ output?: string; key?: string; error?: string }>;
    paused?: () => boolean;
    stopped?: () => boolean;
  },
): Promise<CineVideoQueueResult> {
  const completed: string[] = [];
  for (const job of jobs) {
    if (options.stopped?.() || options.paused?.()) {
      return { completed, stopped: "Cola detenida. Lo ya generado se conserva." };
    }
    let result: { output?: string; key?: string; error?: string };
    try {
      result = await options.generate(job);
    } catch (error) {
      return { completed, stopped: error instanceof Error ? error.message : "La generación se ha detenido." };
    }
    if (!result.output) return { completed, stopped: result.error || "La generación se ha detenido. No se reintenta." };
    completed.push(`${job.sceneId}:${job.segmentIndex}`);
  }
  return { completed };
}

export function chapterVideoInventory(scenes: CineScene[]) {
  return scenes.filter((scene) => !scene.archived).flatMap((scene) => {
    const clips = scene.videoSegments?.length ? scene.videoSegments : scene.video ? [scene.video] : [];
    return clips.map((clip, index) => ({
      order: scene.order,
      title: scene.title,
      sceneId: scene.id,
      segmentIndex: clip.segmentIndex ?? index,
      editorialDuration: scene.durationSeconds ?? scene.shot.durationSeconds ?? clip.durationSeconds,
      fileDuration: clip.generatedDurationSeconds ?? clip.durationSeconds,
      inPoint: clip.inPointSeconds ?? 0,
      outPoint: clip.outPointSeconds ?? clip.generatedDurationSeconds ?? clip.durationSeconds,
      assetId: clip.approvedVideoAssetId || clip.videoAssetId,
      approved: Boolean(clip.approvedVideoAssetId),
      post: scene.document?.postNotes || scene.onScreenText?.join(" ") || "",
    }));
  });
}

export function segmentPlanPatch(scene: CineScene, job: CineVideoJob, previous?: CineVideoPlan): Pick<CineVideoPlan, "durationSeconds" | "generatedDurationSeconds" | "inPointSeconds" | "outPointSeconds" | "segmentIndex" | "segmentCount" | "warnings"> {
  return {
    durationSeconds: job.editorialDuration,
    generatedDurationSeconds: job.generatedDuration,
    inPointSeconds: job.inPoint,
    outPointSeconds: job.outPoint,
    segmentIndex: job.segmentIndex,
    segmentCount: job.segmentCount,
    warnings: [...(previous?.warnings ?? []), ...(job.warning ? [job.warning] : []), "El minutado se interpreta en el prompt. No es un control exacto."],
  };
}
