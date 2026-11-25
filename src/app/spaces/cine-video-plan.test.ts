import { describe, expect, it } from "vitest";
import { confirmMotion, proposeMotion } from "./cine-motion";
import { chapterVideoInventory, CINE_VIDEO_PROVIDER, jobsForScene, planGenerativeSegments, reviewScenesForVideo, runCineVideoQueue, segmentDirection } from "./cine-video-plan";
import type { CineScene } from "./cine-types";

function scene(partial: { id: string; order: number; seconds: number; action: string; frame?: boolean; confirmed?: boolean; approved?: boolean; post?: string }): CineScene {
  const base: CineScene = {
    id: partial.id,
    order: partial.order,
    title: `Plano ${partial.order}`,
    sourceText: partial.action,
    visualSummary: partial.action,
    durationSeconds: partial.seconds,
    characters: [],
    shot: { shotType: "medium", action: partial.action, durationSeconds: partial.seconds },
    framesMode: "single",
    frames: partial.frame === false ? {} : { single: { id: `f-${partial.id}`, role: "single", prompt: partial.action, status: "approved", imageAssetId: `asset://frame-${partial.id}` } },
    status: "draft",
    document: partial.post ? { postNotes: partial.post } : undefined,
  };
  if (partial.approved) {
    base.video = { sceneId: base.id, mode: "image_to_video", status: "generated", durationSeconds: partial.seconds, aspectRatio: "16:9", prompt: partial.action, characters: [], referenceAssetIds: [], videoAssetId: "asset://video", approvedVideoAssetId: "asset://video" };
  }
  if (partial.confirmed !== false && partial.frame !== false) {
    base.motion = confirmMotion({ ...base, motion: proposeMotion(base) });
  }
  return base;
}

describe("video generation plan", () => {
  it("describes the provider that Cine actually calls", () => {
    expect(CINE_VIDEO_PROVIDER.resolutions["720p"]).toEqual([4, 6, 8]);
    expect(CINE_VIDEO_PROVIDER.resolutions["1080p"]).toEqual([8]);
    expect(CINE_VIDEO_PROVIDER.extraReferencesWithFrames).toBe(false);
    expect(CINE_VIDEO_PROVIDER.generativeAudio).toBe(false);
    expect(CINE_VIDEO_PROVIDER.extendVideo).toBe(false);
  });

  it("keeps the eight Brais editorial durations and adapts the generative ones", () => {
    const durations = [6, 6, 6, 12, 10, 8, 5, 7];
    const scenes = durations.map((seconds, index) => scene({
      id: `s${index + 1}`,
      order: index + 1,
      seconds,
      action: index === 1
        ? "Brais abre la carpeta. Aparecen tres interrogantes."
        : "Lara consulta su tableta. Acreditación: nombre del personaje.",
    }));
    const review = reviewScenesForVideo(scenes, "720p");
    expect(review.editorialSeconds).toBe(60);
    expect(review.shots).toBe(8);
    expect(scenes.map((item) => item.durationSeconds)).toEqual(durations);
    expect(planGenerativeSegments(12, "720p").reduce((sum, item) => sum + item.generatedDuration, 0)).toBe(12);
    expect(planGenerativeSegments(10, "720p").map((item) => item.generatedDuration).sort()).toEqual([4, 6]);
    expect(planGenerativeSegments(5, "720p")).toMatchObject([{ generatedDuration: 6, outPoint: 5 }]);
    expect(planGenerativeSegments(7, "720p")).toMatchObject([{ generatedDuration: 8, outPoint: 7 }]);
    expect(planGenerativeSegments(6, "1080p")).toMatchObject([{ generatedDuration: 8, outPoint: 6 }]);
    expect(review.incidents).toEqual([]);
    expect(review.segments).toBe(10);
    expect(review.estimatedUsd).toBeCloseTo(3.1, 1);
    expect(segmentDirection(scenes[0]!, planGenerativeSegments(6, "720p")[0]!, 1)).not.toMatch(/Acreditación/);
  });

  it("lists only the shots that need a person and skips an approved take", () => {
    const scenes = [
      scene({ id: "a", order: 1, seconds: 6, action: "Lara mira.", frame: false }),
      scene({ id: "b", order: 2, seconds: 6, action: "Brais espera.", confirmed: false }),
      scene({ id: "c", order: 3, seconds: 6, action: "Cierre.", approved: true }),
    ];
    const review = reviewScenesForVideo(scenes);
    expect(review.jobs).toHaveLength(0);
    expect(review.incidents.map((item) => item.message).join(" ")).toMatch(/fotograma/);
    expect(review.incidents.map((item) => item.message).join(" ")).toMatch(/movimiento/);
    expect(jobsForScene(scenes[2]!)).toEqual([]);
  });

  it("stops the queue on the first failed clip and does not retry it", async () => {
    const jobs = jobsForScene(scene({ id: "long", order: 4, seconds: 12, action: "00:00–00:08 La cámara se acerca. 00:08–00:12 Los interrogantes siguen." }));
    expect(jobs).toHaveLength(2);
    const calls: string[] = [];
    const result = await runCineVideoQueue(jobs, {
      generate: async (job) => {
        calls.push(`${job.segmentIndex}`);
        if (job.segmentIndex === 1) return { error: "provider failed" };
        return { output: `asset://seg-${job.segmentIndex}` };
      },
    });
    expect(calls).toEqual(["0", "1"]);
    expect(result.completed).toEqual(["long:0"]);
    expect(result.stopped).toMatch(/provider failed|detenido/);
    const paused = await runCineVideoQueue(jobs, {
      generate: async () => ({ output: "asset://x" }),
      paused: () => true,
    });
    expect(paused.completed).toEqual([]);
  });

  it("keeps an inventory of approved clips without changing the editorial duration", () => {
    const take = scene({ id: "s1", order: 1, seconds: 5, action: "Brais sonríe.", approved: true, post: "Logo de la Diputación." });
    take.video = {
      ...take.video!,
      generatedDurationSeconds: 6,
      inPointSeconds: 0,
      outPointSeconds: 5,
      segmentIndex: 0,
      segmentCount: 1,
    };
    const inventory = chapterVideoInventory([take]);
    expect(inventory[0]).toMatchObject({ editorialDuration: 5, fileDuration: 6, outPoint: 5, approved: true, post: "Logo de la Diputación." });
  });
});
