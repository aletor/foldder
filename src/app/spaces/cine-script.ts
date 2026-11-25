import { proposalPages, readProductionDocument } from "./cine-script-structure";
import { attachCompositionPanels } from "./cine-composition";
import { resolveScenePlace } from "./cine-frame-request";
import { analyzeCineScript } from "./cine-engine";
import { applyChapterAnalysis, createCineChapter, updateCineChapter } from "./cine-chapters";
import { createLibraryEntity, importLibraryImages } from "./cine-library";
import {
  makeCineId,
  type CineAssociation,
  type CineCameraMovementType,
  type CineNodeData,
  type CineScene,
  type CineScriptDocument,
  type CineShot,
  type CineShotDocument,
  type CineTimingIssue,
  type CineUnresolvedMention,
} from "./cine-types";

const STOP = new Set(["de", "del", "la", "el", "los", "las", "en", "con", "una", "uno", "da", "do", "das", "dos", "un", "os", "as"]);
const INSTITUTIONS = ["constitucion", "universidade", "universidad", "real academia galega", "academia galega"];

type Column = "number" | "duration" | "framing" | "camera" | "action" | "voice" | "dialogue" | "characters" | "location" | "zone" | "props" | "lens" | "tcIn" | "tcOut" | "onScreen" | "music" | "sfx" | "transition" | "post" | "note";

function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function tokens(value: string): string[] {
  return fold(value)
    .replace(/\bposto\b/g, "puesto")
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !STOP.has(token));
}

function columnOf(header: string): Column {
  const name = fold(header);
  if (/plano|numero|nº|n°/.test(name) && !/encuadre|tipo/.test(name)) return "number";
  if (/^tiempo\b|duraci/.test(name)) return "duration";
  if (/encuadre|tipo de plano/.test(name)) return "framing";
  if (/camara|cámara|movement|movemento/.test(name)) return "camera";
  if (/qu[eé] se ve|descripci|acci[oó]n|accion/.test(name)) return "action";
  if (/locuci|voz/.test(name)) return "voice";
  if (/dialog/.test(name)) return "dialogue";
  if (/person/.test(name)) return "characters";
  if (/localiza/.test(name)) return "location";
  if (/zona|posto|puesto/.test(name)) return "zone";
  if (/atrez|obxect|objet|prop/.test(name)) return "props";
  if (/optic|óptic|lente/.test(name)) return "lens";
  if (/tc fin|timecode fin|fin/.test(name) && /tc|time|fin/.test(name)) return "tcOut";
  if (/timecode|tc /.test(name) || name === "tc") return "tcIn";
  if (/pantalla|cartel/.test(name)) return "onScreen";
  if (/music/.test(name)) return "music";
  if (/efecto|sfx/.test(name)) return "sfx";
  if (/transici/.test(name)) return "transition";
  if (/posproduc|nota/.test(name)) return "post";
  return "note";
}

export function parseDurationSeconds(raw: string): number | undefined {
  const text = raw.trim();
  if (!text || /pendiente|ilegible|\?/.test(fold(text))) return undefined;
  const clock = text.match(/(\d+):(\d{2})(?::(\d{2}))?/);
  if (clock) {
    const parts = clock;
    if (parts[3]) return Number(parts[1]) * 3600 + Number(parts[2]) * 60 + Number(parts[3]);
    if (text.includes(":")) return Number(parts[1]) * 60 + Number(parts[2]);
  }
  const range = text.match(/(\d+(?:[.,]\d+)?)\s*[–—-]\s*(\d+(?:[.,]\d+)?)/);
  if (range) {
    const start = Number(range[1]!.replace(",", "."));
    const end = Number(range[2]!.replace(",", "."));
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) return Math.round((end - start) * 1000) / 1000;
  }
  const number = text.match(/(\d+(?:[.,]\d+)?)/);
  if (!number) return undefined;
  return Number(number[1]!.replace(",", "."));
}

function shotTypeOf(framing: string): { shotType: CineShot["shotType"]; known: boolean } {
  const text = fold(framing);
  if (!text) return { shotType: "medium", known: false };
  if (text.includes("detalle")) return { shotType: "detail", known: true };
  if (text.includes("primer") || text.includes("primeiro")) return { shotType: "closeup", known: true };
  if (text.includes("entero") || text.includes("general") || text.includes("abierto")) return { shotType: "wide", known: true };
  if (text.includes("medio")) return { shotType: "medium", known: true };
  if (text.includes("cenital")) return { shotType: "top_shot", known: true };
  if (text.includes("contrapicado")) return { shotType: "low_angle", known: true };
  if (text.includes("picado")) return { shotType: "high_angle", known: true };
  if (text.includes("hombro")) return { shotType: "over_shoulder", known: true };
  return { shotType: "medium", known: false };
}

function cameraOf(raw: string): CineCameraMovementType | undefined {
  const text = fold(raw);
  if (!text) return undefined;
  if (text.includes("estatic") || text.includes("fija") || text.includes("fijo") || text.includes("fix")) return "static_subtle";
  if (text.includes("travell") || text.includes("travel")) return "tracking_forward";
  if (text.includes("pan")) return "pan";
  if (text.includes("tilt") || text.includes("bascul")) return "tilt";
  if (text.includes("pull")) return "pull_out";
  if (text.includes("push") || text.includes("acerc")) return "push_in";
  if (text.includes("travel") || text.includes("travell")) return "tracking_forward";
  if (text.includes("camara en mano") || text.includes("handheld")) return "handheld";
  return undefined;
}

type DraftShot = {
  key: string;
  page?: number;
  cells: Partial<Record<Column, string>>;
  notes: string[];
};

function draftsFromTable(table: string[][], page?: number): DraftShot[] {
  if (!table.length) return [];
  const headers = table[0]!.map(columnOf);
  const body = headers.includes("number") ? table.slice(1) : table;
  return body.flatMap((row) => {
    if (row.every((cell) => !cell.trim())) return [];
    if (row.map(columnOf).join() === headers.join() && headers.includes("number")) return [];
    const cells: DraftShot["cells"] = {};
    const notes: string[] = [];
    row.forEach((cell, index) => {
      const column = headers[index] ?? "note";
      if (column === "note") {
        if (cell.trim()) notes.push(cell.trim());
        return;
      }
      cells[column] = cell.trim();
    });
    const key = cells.number?.match(/\d+/)?.[0] || "";
    if (!key && !cells.action && !cells.voice && !cells.duration) return [];
    return [{ key, page, cells, notes }];
  });
}

function draftsFromBlocks(text: string, page?: number): DraftShot[] {
  const chunks = text.split(/\n(?=\s*plano\s+\d+\b)/i).map((chunk) => chunk.trim()).filter(Boolean);
  return chunks.flatMap((chunk) => {
    const number = chunk.match(/plano\s+(\d+)/i)?.[1] || "";
    if (!number) return [];
    const cells: DraftShot["cells"] = { number };
    const notes: string[] = [];
    for (const line of chunk.split("\n").slice(1)) {
      const match = line.match(/^\s*([^:]{2,40}):\s*(.*)$/);
      if (!match) {
        if (line.trim()) notes.push(line.trim());
        continue;
      }
      const column = columnOf(match[1] || "");
      if (column === "note") notes.push(`${match[1]}: ${match[2]}`.trim());
      else cells[column] = (match[2] || "").trim();
    }
    return [{ key: number, page, cells, notes }];
  });
}

function tableFromPipes(text: string): string[][] | undefined {
  const lines = text.split("\n").map((line) => line.trim()).filter((line) => line.includes("|"));
  const rows = lines
    .map((line) => line.replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim()))
    .filter((row) => row.some((cell) => cell && !/^:?-+:?$/.test(cell)));
  return rows.length >= 2 ? rows : undefined;
}

export function parseTechnicalDocument(document: Pick<CineScriptDocument, "pages" | "extractedText">): { shots: DraftShot[]; declaredSeconds?: number } {
  const declared = document.extractedText.match(/duraci[oó]n total\s*:?\s*(\d+(?:[.,]\d+)?)/i);
  const fromTables = document.pages.flatMap((page) => draftsFromTable(page.table ?? tableFromPipes(page.text) ?? [], page.index));
  const shots = fromTables.length ? fromTables : document.pages.flatMap((page) => draftsFromBlocks(page.text || document.extractedText, page.index));
  return { shots, declaredSeconds: declared ? Number(declared[1]!.replace(",", ".")) : undefined };
}

function listNames(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw.split(/,| y | e /i).map((item) => item.trim()).filter((item) => item.length > 1);
}

function isInstitution(name: string): boolean {
  const text = fold(name);
  return INSTITUTIONS.some((item) => text.includes(item));
}

function shortActionTitle(action: string | undefined): string {
  const sentence = action?.split(/(?<=\.)\s/)[0]?.trim() || "";
  if (!sentence) return "";
  return sentence.length > 52 ? `${sentence.slice(0, 49).trim()}…` : sentence;
}

function sceneFromDraft(draft: DraftShot, index: number): CineScene {
  const cells = draft.cells;
  const duration = parseDurationSeconds(cells.duration || "");
  const framing = shotTypeOf(cells.framing || "");
  const incomplete: string[] = [];
  if (!cells.duration || duration === undefined) incomplete.push("duración");
  if (!cells.framing) incomplete.push("encuadre");
  else if (!framing.known) incomplete.push("encuadre");
  if (!cells.action) incomplete.push("acción");
  const camera = cameraOf(cells.camera || "");
  if (cells.camera && !camera) incomplete.push("cámara");
  const range = (cells.duration || "").match(/(\d+(?:[.,]\d+)?)\s*[–—-]\s*(\d+(?:[.,]\d+)?)/);
  const documentFields: CineShotDocument = {
    originalShotNumber: draft.key || undefined,
    page: draft.page,
    timecodeIn: range ? `${range[1]}s` : cells.tcIn || undefined,
    timecodeOut: range ? `${range[2]}s` : cells.tcOut || undefined,
    framing: cells.framing || undefined,
    lens: cells.lens || undefined,
    locationZone: cells.zone || undefined,
    dialogue: cells.dialogue || undefined,
    music: cells.music || undefined,
    soundEffects: cells.sfx || undefined,
    transition: cells.transition || undefined,
    postNotes: [cells.post, ...draft.notes].filter(Boolean).join("\n") || undefined,
    incompleteFields: incomplete,
    provenance: {
      duration: duration !== undefined ? "original" : undefined,
      framing: cells.framing ? "original" : undefined,
      action: cells.action ? "original" : undefined,
      voice: cells.voice ? "original" : undefined,
      dialogue: cells.dialogue ? "original" : undefined,
    },
  };
  const source = [cells.action, cells.voice, cells.dialogue, cells.location, cells.characters].filter(Boolean).join("\n");
  return {
    id: makeCineId("cine_scene"),
    order: index + 1,
    title: shortActionTitle(cells.action) || (draft.key ? `Plano ${draft.key}` : `Plano ${index + 1}`),
    sourceText: source,
    visualSummary: cells.action || "",
    voiceOver: cells.voice || undefined,
    onScreenText: cells.onScreen ? [cells.onScreen] : undefined,
    visualNotes: documentFields.postNotes,
    durationSeconds: duration,
    characters: [],
    shot: {
      shotType: framing.shotType,
      cameraMovement: cells.camera || "",
      cameraMovementType: camera,
      lensSuggestion: cells.lens,
      action: cells.action || "",
      durationSeconds: duration,
    },
    framesMode: "single",
    frames: {},
    scriptShotKey: draft.key || undefined,
    document: documentFields,
    status: "draft",
  };
}

type Candidate = { id: string; kind: CineAssociation["kind"]; label: string; tokens: string[]; zone?: string };

function universeCandidates(data: CineNodeData): Candidate[] {
  const universe = data.universe;
  if (!universe) return [];
  const list: Candidate[] = [];
  for (const character of universe.characters) {
    list.push({ id: character.id, kind: "character", label: character.name, tokens: tokens([character.name, ...(character.aliases ?? [])].join(" ")) });
  }
  for (const location of universe.locations) {
    list.push({ id: location.id, kind: "location", label: location.name, tokens: tokens([location.name, ...(location.aliases ?? [])].join(" ")) });
    for (const zone of location.zones ?? []) {
      list.push({ id: location.id, kind: "zone", label: zone.name, tokens: tokens(zone.name), zone: zone.name });
    }
  }
  for (const prop of universe.props) {
    list.push({ id: prop.id, kind: "prop", label: prop.name, tokens: tokens([prop.name, ...(prop.aliases ?? [])].join(" ")) });
  }
  for (const voice of universe.voices) {
    list.push({ id: voice.id, kind: "voice", label: voice.name, tokens: tokens(voice.name) });
  }
  for (const look of universe.lookRefs) {
    list.push({ id: look.id, kind: "reference", label: look.name, tokens: tokens(look.name) });
  }
  return list;
}

function bestMatches(mention: string, pool: Candidate[]): Candidate[] {
  const wanted = tokens(mention);
  if (!wanted.length) return [];
  const scored = pool.map((candidate) => {
    const hit = wanted.filter((token) => candidate.tokens.includes(token)).length;
    return { candidate, score: hit / wanted.length };
  }).filter((item) => item.score >= 0.5).sort((a, b) => b.score - a.score);
  if (!scored.length) return [];
  const top = scored[0]!.score;
  return scored.filter((item) => item.score === top).map((item) => item.candidate);
}

function propNeedsOwnReference(name: string): boolean {
  return /pantalla|tableta|tablet|telefono|carpeta|monitor/.test(fold(name));
}

function associateMentions(data: CineNodeData, scenes: CineScene[], drafts: DraftShot[]): { scenes: CineScene[]; associations: CineAssociation[]; mentions: CineUnresolvedMention[] } {
  const pool = universeCandidates(data);
  const found = new Map<string, CineAssociation>();
  const nextScenes = scenes.map((scene, index) => {
    const draft = drafts[index];
    const fields: Array<{ kind: CineAssociation["kind"]; names: string[]; indispensable: boolean }> = [
      { kind: "character", names: listNames(draft?.cells.characters).filter((name) => !isInstitution(name)), indispensable: true },
      { kind: "location", names: (draft?.cells.location || "").split("/").map((item) => item.trim()).filter(Boolean).slice(0, 1), indispensable: true },
      { kind: "zone", names: [draft?.cells.zone, ...(draft?.cells.location || "").split("/").slice(1)].map((item) => item?.trim() || "").filter(Boolean), indispensable: false },
      { kind: "prop", names: listNames(draft?.cells.props).filter((name) => !isInstitution(name)), indispensable: false },
    ];
    let characters = [...scene.characters];
    let backgroundId = scene.backgroundId;
    let propIds = [...(scene.propIds ?? [])];
    let zone = scene.document?.locationZone;
    for (const field of fields) {
      for (const name of field.names) {
        const scoped = pool.filter((item) => field.kind === "zone" ? item.kind === "zone" : item.kind === field.kind);
        const matches = bestMatches(name, scoped);
        const key = `${field.kind}:${fold(name)}`;
        const indispensable = field.kind === "prop" ? propNeedsOwnReference(name) : field.indispensable;
        const current = found.get(key) ?? {
          id: makeCineId("cine_assoc"),
          mention: name,
          kind: field.kind,
          status: "absent" as const,
          sceneIds: [],
          indispensable,
        };
        current.indispensable = current.indispensable || indispensable;
        current.sceneIds = [...new Set([...current.sceneIds, scene.id])];
        if (matches.length === 1) {
          current.status = "resolved";
          current.entityId = matches[0]!.id;
          current.note = matches[0]!.zone;
          if (field.kind === "character" && !characters.includes(matches[0]!.id)) characters.push(matches[0]!.id);
          if (field.kind === "location" || field.kind === "zone") backgroundId = matches[0]!.id;
          if (field.kind === "zone") zone = matches[0]!.zone || name;
          if (field.kind === "prop" && !propIds.includes(matches[0]!.id)) propIds.push(matches[0]!.id);
        } else if (matches.length > 1) {
          current.status = "doubtful";
          current.entityId = undefined;
          current.note = matches.map((item) => item.label).join(" · ");
        }
        found.set(key, current);
      }
    }
    const draftScene = {
      ...scene,
      characters,
      backgroundId,
      propIds,
      document: { ...scene.document, locationZone: zone || scene.document?.locationZone },
    };
    const place = draftScene.backgroundId ? null : resolveScenePlace(data, draftScene);
    return place
      ? { ...draftScene, backgroundId: place.locationId, document: { ...draftScene.document, locationZone: place.zone ?? draftScene.document?.locationZone } }
      : draftScene;
  });
  const associations = [...found.values()];
  const mentions: CineUnresolvedMention[] = associations
    .filter((item) => item.indispensable && item.status !== "resolved" && item.kind !== "voice" && item.kind !== "reference")
    .map((item) => ({
      id: item.id,
      kind: item.kind === "prop" ? "prop" as const : item.kind === "character" ? "character" as const : "location" as const,
      name: item.mention,
      sceneIds: item.sceneIds,
    }));
  return { scenes: nextScenes, associations, mentions };
}

function formatTimecode(total: number): string {
  const seconds = Math.max(0, Math.round(total));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `00:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function timecodeToSeconds(value: string | undefined): number | undefined {
  if (!value) return undefined;
  return parseDurationSeconds(value);
}

export function reviewTechnicalTiming(scenes: CineScene[], declaredSeconds?: number): { scenes: CineScene[]; issues: CineTimingIssue[] } {
  const issues: CineTimingIssue[] = [];
  const keys = scenes.map((scene) => scene.scriptShotKey).filter(Boolean);
  for (const key of keys) {
    if (keys.filter((item) => item === key).length > 1) issues.push({ kind: "duplicate", shot: key, message: `El plano ${key} está repetido.` });
  }
  let cursor = 0;
  const next = scenes.map((scene) => {
    const duration = scene.durationSeconds;
    const incomplete = scene.document?.incompleteFields ?? [];
    if (incomplete.length) issues.push({ kind: "incomplete", shot: scene.scriptShotKey || scene.title, message: `${scene.title}: falta ${incomplete.join(", ")}.` });
    const start = timecodeToSeconds(scene.document?.timecodeIn);
    const end = timecodeToSeconds(scene.document?.timecodeOut);
    if (start !== undefined && end !== undefined && duration !== undefined && Math.abs(end - start - duration) > 0.2) {
      issues.push({ kind: "duration_mismatch", shot: scene.scriptShotKey, message: `${scene.title}: el timecode dura ${end - start}s y la duración dice ${duration}s. No se ha corregido.` });
    }
    let document = scene.document;
    if (duration !== undefined && !document?.timecodeIn && !document?.timecodeOut) {
      const timecodeIn = formatTimecode(cursor);
      const timecodeOut = formatTimecode(cursor + duration);
      document = { ...document, timecodeIn, timecodeOut, provenance: { ...document?.provenance, timecodeIn: "derived", timecodeOut: "derived" } };
    }
    if (duration !== undefined) cursor += duration;
    const spoken = [scene.voiceOver, scene.document?.dialogue].filter(Boolean).join(" ");
    if (spoken && duration) {
      const estimate = spoken.length / 14;
      const tone = estimate > duration * 1.15 ? "larga" : estimate > duration * 0.9 ? "justa" : "holgada";
      if (tone !== "holgada") {
        issues.push({ kind: "speech", shot: scene.scriptShotKey, message: `${scene.title}: la locución parece ${tone} para ${duration}s. Es orientativo, sin audio real.` });
      }
    }
    return { ...scene, document };
  });
  for (let index = 0; index < next.length - 1; index += 1) {
    const end = timecodeToSeconds(next[index]?.document?.timecodeOut);
    const start = timecodeToSeconds(next[index + 1]?.document?.timecodeIn);
    if (end === undefined || start === undefined) continue;
    if (start < end - 0.2) issues.push({ kind: "overlap", shot: next[index + 1]?.scriptShotKey, message: `${next[index + 1]?.title} solapa el plano anterior.` });
    if (start > end + 0.2) issues.push({ kind: "gap", shot: next[index + 1]?.scriptShotKey, message: `Hay un hueco antes de ${next[index + 1]?.title}.` });
  }
  const total = next.reduce((sum, scene) => sum + (scene.durationSeconds ?? 0), 0);
  if (declaredSeconds !== undefined && Math.abs(total - declaredSeconds) > 0.2) {
    issues.push({ kind: "declared_total", message: `La suma es ${total}s y el documento declara ${declaredSeconds}s. No se ha corregido.` });
  }
  return { scenes: next, issues };
}

function planSignature(scene: CineScene): string {
  return [scene.sourceText, scene.voiceOver || "", scene.document?.dialogue || "", String(scene.durationSeconds ?? ""), scene.shot.action || ""].join("\u0001");
}

function correspondenceIsReliable(previous: CineScene[], next: CineScene[]): boolean {
  if (!previous.length) return true;
  const nextKeys = next.map((scene) => scene.scriptShotKey).filter(Boolean) as string[];
  if (new Set(nextKeys).size !== nextKeys.length) return false;
  const prevKeys = previous.map((scene) => scene.scriptShotKey).filter(Boolean) as string[];
  if (!prevKeys.length) return previous.length === next.length;
  const prevSet = new Set(prevKeys);
  const found = nextKeys.filter((key) => prevSet.has(key)).length;
  if (!found) return false;
  if (found < prevKeys.length / 2 && previous.length !== next.length) return false;
  return true;
}

function mergeRevision(previous: CineScene[], next: CineScene[]): CineScene[] {
  const byKey = new Map(previous.filter((scene) => scene.scriptShotKey).map((scene) => [scene.scriptShotKey!, scene]));
  return next.map((scene, index) => {
    const prior = (scene.scriptShotKey && byKey.get(scene.scriptShotKey)) || (!scene.scriptShotKey ? previous[index] : undefined);
    if (!prior) return scene;
    if (planSignature(prior) === planSignature(scene)) return { ...prior, order: index + 1 };
    return {
      ...prior,
      order: index + 1,
      title: scene.title,
      sourceText: scene.sourceText,
      visualSummary: scene.visualSummary,
      voiceOver: scene.voiceOver,
      onScreenText: scene.onScreenText,
      visualNotes: scene.visualNotes,
      durationSeconds: scene.durationSeconds,
      characters: scene.characters,
      backgroundId: scene.backgroundId,
      propIds: scene.propIds,
      shot: scene.shot,
      document: scene.document,
      scriptShotKey: scene.scriptShotKey,
      videoOutdated: Boolean(prior.video?.videoAssetId) || prior.videoOutdated,
      approvals: { ...prior.approvals, planning: "pending", video: prior.video?.videoAssetId ? "pending" : prior.approvals?.video },
    };
  });
}

function replaceChapter(data: CineNodeData, chapterId: string, patch: (chapter: NonNullable<CineNodeData["chapters"]>[number]) => NonNullable<CineNodeData["chapters"]>[number]): CineNodeData {
  return {
    ...data,
    chapters: (data.chapters ?? []).map((chapter) => chapter.id === chapterId ? patch(chapter) : chapter),
  };
}

export function setChapterScriptText(data: CineNodeData, chapterId: string, text: string): CineNodeData {
  return replaceChapter(data, chapterId, (chapter) => ({
    ...chapter,
    script: { ...chapter.script, text },
    status: text.trim() ? "script_received" : chapter.status,
    planningStale: chapter.scenes.length > 0,
  }));
}

export function setChapterScriptMode(data: CineNodeData, chapterId: string, mode: "literary" | "technical"): CineNodeData {
  return replaceChapter(data, chapterId, (chapter) => ({ ...chapter, script: { ...chapter.script, scriptMode: mode } }));
}

export function importChapterDocument(data: CineNodeData, chapterId: string, document: CineScriptDocument): CineNodeData {
  return replaceChapter(data, chapterId, (chapter) => {
    const documents = [...(chapter.documents ?? []), document];
    if (chapter.approvals.planning === "approved") {
      return { ...chapter, documents, pendingDocumentId: document.id, activeDocumentId: chapter.activeDocumentId ?? document.id };
    }
    const text = document.extractedText || chapter.script.text;
    return {
      ...chapter,
      documents,
      activeDocumentId: document.id,
      pendingDocumentId: undefined,
      script: { ...chapter.script, text, sourceName: document.name, sourceKind: document.sourceKind },
      planningStale: chapter.scenes.length > 0,
      approvals: chapter.scenes.length ? { ...chapter.approvals, planning: "pending" } : chapter.approvals,
      status: text.trim() ? "script_received" : chapter.status,
    };
  });
}

export function acceptPendingDocument(data: CineNodeData, chapterId: string): CineNodeData {
  return replaceChapter(data, chapterId, (chapter) => {
    const document = chapter.documents?.find((item) => item.id === chapter.pendingDocumentId);
    if (!document) return chapter;
    return {
      ...chapter,
      pendingDocumentId: undefined,
      activeDocumentId: document.id,
      script: { ...chapter.script, text: document.extractedText, sourceName: document.name, sourceKind: document.sourceKind },
      planningStale: true,
      approvals: { ...chapter.approvals, planning: "pending" },
    };
  });
}

export function acceptProposedPlan(data: CineNodeData, chapterId: string): CineNodeData {
  return replaceChapter(data, chapterId, (chapter) => {
    if (!chapter.proposedScenes) return chapter;
    return {
      ...chapter,
      planArchive: chapter.scenes,
      scenes: chapter.proposedScenes,
      proposedScenes: undefined,
      planningReview: "ready",
      planningStale: false,
      approvals: { ...chapter.approvals, planning: "pending" },
      status: "script_received",
    };
  });
}

export function confirmChapterAssociation(data: CineNodeData, chapterId: string, associationId: string, entityId: string): CineNodeData {
  return replaceChapter(data, chapterId, (chapter) => {
    const association = chapter.associations?.find((item) => item.id === associationId);
    if (!association) return chapter;
    return {
      ...chapter,
      associations: chapter.associations?.map((item) => item.id === associationId ? { ...item, status: "resolved" as const, entityId } : item),
      unresolvedMentions: chapter.unresolvedMentions.filter((item) => item.id !== associationId),
      scenes: chapter.scenes.map((scene) => {
        if (!association.sceneIds.includes(scene.id)) return scene;
        if (association.kind === "character") return scene.characters.includes(entityId) ? scene : { ...scene, characters: [...scene.characters, entityId] };
        if (association.kind === "prop") return scene.propIds?.includes(entityId) ? scene : { ...scene, propIds: [...(scene.propIds ?? []), entityId] };
        return { ...scene, backgroundId: entityId };
      }),
    };
  });
}

export function assignAssociationAlias(data: CineNodeData, chapterId: string, associationId: string, entityId: string): CineNodeData {
  const chapter = data.chapters?.find((item) => item.id === chapterId);
  const association = chapter?.associations?.find((item) => item.id === associationId);
  const universe = data.universe;
  if (!association || !universe) return data;
  const alias = association.mention;
  const withAlias = {
    ...data,
    universe: {
      ...universe,
      characters: universe.characters.map((item) => item.id === entityId ? { ...item, aliases: [...new Set([...(item.aliases ?? []), alias])] } : item),
      locations: universe.locations.map((item) => item.id === entityId ? { ...item, aliases: [...new Set([...(item.aliases ?? []), alias])] } : item),
      props: universe.props.map((item) => item.id === entityId ? { ...item, aliases: [...new Set([...(item.aliases ?? []), alias])] } : item),
    },
  };
  return confirmChapterAssociation(withAlias, chapterId, associationId, entityId);
}

export function deferChapterAssociation(data: CineNodeData, chapterId: string, associationId: string): CineNodeData {
  return replaceChapter(data, chapterId, (chapter) => ({
    ...chapter,
    associations: chapter.associations?.map((item) => item.id === associationId ? { ...item, note: "Pendiente. No se ha creado un recurso." } : item),
  }));
}

function libraryKind(kind: CineAssociation["kind"]): "character" | "location" | "prop" {
  if (kind === "prop") return "prop";
  if (kind === "location" || kind === "zone") return "location";
  return "character";
}

function existingLibraryId(data: CineNodeData, kind: "character" | "location" | "prop", name: string): string | undefined {
  const wanted = fold(name);
  const list = kind === "prop" ? data.universe?.props : kind === "location" ? data.universe?.locations : data.universe?.characters;
  return list?.find((item) => fold(item.name) === wanted || item.aliases?.some((alias) => fold(alias) === wanted))?.id;
}

export function importAssociationImage(data: CineNodeData, chapterId: string, associationId: string, assetId: string): CineNodeData {
  const association = data.chapters?.find((item) => item.id === chapterId)?.associations?.find((item) => item.id === associationId);
  if (!association || !assetId || association.status === "resolved") return data;
  const kind = libraryKind(association.kind);
  const existing = existingLibraryId(data, kind, association.mention);
  const created = existing ? { data, id: existing } : createLibraryEntity(data, kind, association.mention);
  const withImage = importLibraryImages(created.data, kind, created.id, [{ assetId }]);
  return confirmChapterAssociation(withImage, chapterId, associationId, created.id);
}

export function reassignShotComposition(data: CineNodeData, chapterId: string, sceneId: string, targetId: string): CineNodeData {
  return replaceChapter(data, chapterId, (chapter) => ({
    ...chapter,
    scenes: moveComposition(chapter.scenes, sceneId, targetId),
  }));
}

function moveComposition(scenes: CineScene[], sceneId: string, targetId: string): CineScene[] {
  const source = scenes.find((scene) => scene.id === sceneId);
  const target = scenes.find((scene) => scene.id === targetId);
  if (!source || !target || source.id === target.id) return scenes;
  return scenes.map((scene) => {
    if (scene.id === source.id) return { ...scene, compositionPanel: target.compositionPanel };
    if (scene.id === target.id) return { ...scene, compositionPanel: source.compositionPanel };
    return scene;
  });
}

export function createResourceForAssociation(data: CineNodeData, chapterId: string, associationId: string): CineNodeData {
  const association = data.chapters?.find((item) => item.id === chapterId)?.associations?.find((item) => item.id === associationId);
  if (!association || association.status === "resolved") return data;
  const kind = libraryKind(association.kind);
  const existing = existingLibraryId(data, kind, association.mention);
  if (existing) return confirmChapterAssociation(data, chapterId, associationId, existing);
  const created = createLibraryEntity(data, kind, association.mention);
  return confirmChapterAssociation(created.data, chapterId, associationId, created.id);
}

function applyTechnical(data: CineNodeData, chapterId: string): CineNodeData {
  const chapter = data.chapters?.find((item) => item.id === chapterId);
  if (!chapter) return data;
  const active = chapter.documents?.find((item) => item.id === chapter.activeDocumentId) ?? chapter.documents?.at(-1);
  if (active?.needsVisualAnalysis && !active.extractedText.trim()) return data;
  const source: Pick<CineScriptDocument, "pages" | "extractedText"> = active?.extractedText
    ? active
    : { extractedText: chapter.script.text, pages: [{ index: 1, text: chapter.script.text }] };
  const parsed = parseTechnicalDocument(source);
  const drafted = parsed.shots.map(sceneFromDraft);
  const usable = drafted.some((scene) => (scene.durationSeconds ?? 0) > 0 && Boolean(scene.shot.action || scene.visualSummary || scene.voiceOver));
  if (!usable) {
    return replaceChapter(data, chapterId, (current) => current.scenes.length ? ({
      ...current,
      proposedScenes: [],
      planningReview: "needs_user_match",
      timing: [{ kind: "incomplete", message: "La lectura nueva no contiene planos utilizables. La planificación anterior sigue vigente." }],
    }) : ({
      ...current,
      scenes: [],
      proposedScenes: undefined,
      planningReview: undefined,
      timing: [{ kind: "incomplete", message: "La lectura no contiene planos utilizables. No se ha creado una escena de relleno." }],
      status: current.script.text.trim() ? "script_received" : current.status,
      approvals: { ...current.approvals, planning: "pending" },
    }));
  }
  const linked = associateMentions(data, drafted, parsed.shots);
  const timed = reviewTechnicalTiming(linked.scenes, parsed.declaredSeconds);
  if (!correspondenceIsReliable(chapter.scenes, timed.scenes)) {
    return replaceChapter(data, chapterId, (current) => ({
      ...current,
      proposedScenes: timed.scenes,
      planningReview: "needs_user_match",
      associations: linked.associations,
      unresolvedMentions: linked.mentions,
      timing: timed.issues,
      declaredDurationSeconds: parsed.declaredSeconds,
    }));
  }
  const scenes = attachCompositionPanels(mergeRevision(chapter.scenes, timed.scenes), active?.compositionPanels ?? []);
  const changed = scenes.some((scene, index) => chapter.scenes[index]?.id !== scene.id || planSignature(chapter.scenes.find((item) => item.id === scene.id) || scene) !== planSignature(scene));
  return replaceChapter(data, chapterId, (current) => ({
    ...current,
    scenes,
    planArchive: changed && current.scenes.length ? current.scenes : current.planArchive,
    associations: linked.associations,
    unresolvedMentions: linked.mentions,
    timing: timed.issues,
    declaredDurationSeconds: parsed.declaredSeconds,
    planningReview: "ready",
    proposedScenes: undefined,
    planningStale: false,
    approvals: { ...current.approvals, planning: "pending" },
    status: "script_received",
  }));
}

/** La modalidad mixta queda modelada. Su interpretación no está implementada: no finge un resultado. */
export function mixedInterpretationAvailable(): false {
  return false;
}

export function installSelectedProposals(data: CineNodeData, document: CineScriptDocument, keys: string[], updateChapterId?: string): CineNodeData {
  const chosen = readProductionDocument(document).proposals.filter((proposal) => keys.includes(proposal.key));
  let next = data;
  let host = updateChapterId;
  for (const proposal of chosen) {
    const sourceName = `${document.name || "Guion"} · ${proposal.title}`;
    const duplicate = next.chapters?.find((chapter) => chapter.script.sourceName === sourceName);
    let chapterId = "";
    if (duplicate?.approvals.planning === "approved") {
      const panels = (document.compositionPanels ?? []).filter((panel) => panel.page === proposal.storyboardPage);
      if (panels.length) {
        next = replaceChapter(next, duplicate.id, (chapter) => ({
          ...chapter,
          scenes: attachCompositionPanels(chapter.scenes, panels),
        }));
      }
      continue;
    }
    if (duplicate) chapterId = duplicate.id;
    else if (host && next.chapters?.some((chapter) => chapter.id === host && chapter.approvals.planning !== "approved")) {
      chapterId = host;
      host = undefined;
    } else {
      next = createCineChapter(next, proposal.title);
      chapterId = next.activeChapterId || "";
    }
    if (!chapterId) continue;
    const pages = proposalPages(document, proposal);
    const panels = (document.compositionPanels ?? []).filter((panel) => panel.page === proposal.storyboardPage);
    const slice: CineScriptDocument = {
      ...document,
      id: makeCineId("cine_script_doc"),
      name: sourceName,
      pages,
      compositionPanels: panels,
      extractedText: [readProductionDocument(document).sharedNotes, ...pages.map((page) => page.text)].filter(Boolean).join("\n\n"),
    };
    next = updateCineChapter(next, chapterId, {
      title: proposal.title,
      description: `${proposal.chapterTitle}. Páginas ${proposal.pages.join(", ")}.`,
    });
    next = importChapterDocument(next, chapterId, slice);
    next = setChapterScriptMode(next, chapterId, "technical");
    next = interpretChapter(next, chapterId);
  }
  return next;
}

export function interpretChapter(data: CineNodeData, chapterId: string): CineNodeData {
  const chapter = data.chapters?.find((item) => item.id === chapterId);
  if (!chapter) return data;
  const active = chapter.documents?.find((item) => item.id === chapter.activeDocumentId) ?? chapter.documents?.at(-1);
  if (active && readProductionDocument(active).proposals.length > 1) return data;
  if (chapter.script.scriptMode === "mixed") return data;
  if (chapter.script.scriptMode === "technical") return applyTechnical(data, chapterId);
  const analysis = analyzeCineScript(chapter.script.text, { mode: data.visualDirection.mode, visualDirection: data.universe?.visualDirection ?? data.visualDirection });
  return applyChapterAnalysis(data, chapterId, analysis);
}
