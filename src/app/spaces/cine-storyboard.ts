import { estimateWalletCostForRoute } from "@/lib/wallet-cost-estimates";
import { libraryMaster } from "./cine-library";
import { charactersOnCamera, referenceIsDirectFile, referenceStorageKey, resolveScenePlace, wardrobeForFrame } from "./cine-shot-resolve";
import type {
  CineCharacter,
  CineContinuityLink,
  CineContinuityMoment,
  CineFrame,
  CineNodeData,
  CineProp,
  CineReferencePick,
  CineScene,
  CineShot,
} from "./cine-types";
import { buildCineFrameNegativePrompt, buildCineFramePrompt } from "./cine-engine";

export const STORYBOARD_REFERENCE_CAP = 4;

const NUMBERS: Record<string, number> = {
  un: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
};

export type StoryboardFrameSlot = {
  role: "single" | "start" | "end";
  controlIndex?: number;
};

export type StoryboardShotPlan = {
  sceneId: string;
  order: number;
  slots: StoryboardFrameSlot[];
  link: CineContinuityLink;
  doubts: string[];
  checks: string[];
  references: CineReferencePick[];
  overflow: string[];
  proposal?: string;
};

export type StoryboardPlan = {
  shots: StoryboardShotPlan[];
  frameCount: number;
  doubts: string[];
  missingReferences: string[];
};

export type StoryboardJob = {
  sceneId: string;
  role: "single" | "start" | "end";
  controlIndex?: number;
};

type Library = {
  characters: CineCharacter[];
  locations: CineNodeData["backgrounds"];
  props: CineProp[];
  reusable: NonNullable<CineNodeData["universe"]>["reusableReferences"];
  looks: NonNullable<CineNodeData["universe"]>["lookRefs"];
};

function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function libraryOf(data: CineNodeData): Library {
  return {
    characters: data.universe?.characters?.length ? data.universe.characters : data.characters,
    locations: data.universe?.locations?.length ? data.universe.locations : data.backgrounds,
    props: data.universe?.props ?? [],
    reusable: data.universe?.reusableReferences ?? [],
    looks: data.universe?.lookRefs ?? [],
  };
}

function textOf(scene: CineScene): string {
  return [scene.shot.action, scene.visualSummary, scene.sourceText, scene.document?.locationZone, scene.document?.framing].filter(Boolean).join(" ");
}

function countIn(text: string, noun: string): number | null {
  const match = fold(text).match(new RegExp(`(\\d+|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\\s+${noun}`));
  if (!match?.[1]) return null;
  const raw = match[1];
  return NUMBERS[raw] ?? Number(raw);
}

function changesVisually(scene: CineScene): boolean {
  const text = fold(textOf(scene));
  return /aparece|desaparece|desvanece|se gira|gira la|mira a camara|hacia camara|levanta el pulgar|abre |cierra /.test(text);
}

function cameraMoves(scene: CineScene): boolean {
  if (scene.shot.cameraMovementType && scene.shot.cameraMovementType !== "none") return true;
  return /acercamiento|travelling|se desplaza|paneo|empuje/.test(fold(`${scene.shot.cameraMovement || ""} ${scene.shot.cameraDescription || ""} ${textOf(scene)}`));
}

export function proposeFrameSlots(scene: CineScene): StoryboardFrameSlot[] {
  const duration = scene.durationSeconds ?? scene.shot.durationSeconds ?? 0;
  const change = changesVisually(scene) || cameraMoves(scene);
  if (duration >= 12 && change) return [{ role: "start" }, { role: "single", controlIndex: 0 }, { role: "end" }];
  if (change) return [{ role: "start" }, { role: "end" }];
  return [{ role: "single" }];
}

function linkBetween(previous: CineScene | undefined, scene: CineScene): CineContinuityLink {
  if (!previous) return "new_action";
  if (scene.sceneKind === "flashback" || scene.sceneKind === "memory") return "time_jump";
  if (previous.backgroundId && scene.backgroundId && previous.backgroundId !== scene.backgroundId) return "scene_change";
  const previousText = fold(textOf(previous));
  const text = fold(textOf(scene));
  const sharedObject = ["interrogant", "taza"].some((word) => previousText.includes(word) && text.includes(word));
  if (sharedObject || /siguen|todavia|ya sin|ultimo interrogante|se desvanece/.test(text)) return "direct";
  return "new_action";
}

function momentFrom(scene: CineScene, library: Library, when: "start" | "end"): CineContinuityMoment | undefined {
  const text = textOf(scene);
  const folded = fold(text);
  const people = scene.characters.map((id) => {
    const card = library.characters.find((item) => item.id === id);
    const name = card?.name;
    if (!name || !folded.includes(fold(name))) return null;
    const placement: NonNullable<CineContinuityMoment["characterPlacements"]>[number] = { characterId: id };
    if (/sentad/.test(folded)) placement.position = "sentada o sentado";
    if (/de pie|ventanal/.test(folded)) placement.position = /ventanal/.test(folded) ? "de pie junto al ventanal" : "de pie";
    if (/hacia camara|mira a camara/.test(folded) && when === "end") placement.gaze = "a cámara";
    if (/fuera de cuadro|hacia la izquierda/.test(folded) && when === "start") placement.gaze = "fuera de cuadro";
    if (/aliviad/.test(folded)) placement.expression = "aliviado";
    else if (/sonri/.test(folded)) placement.expression = "sonríe";
    const clothes = wardrobeForFrame(card?.wardrobe);
    if (clothes) placement.wardrobe = clothes;
    return placement.position || placement.gaze || placement.expression || placement.wardrobe ? placement : { characterId: id };
  }).filter((item): item is NonNullable<typeof item> => Boolean(item));
  const props = library.props.flatMap((prop) => {
    if (!folded.includes(fold(prop.name))) return [];
    let state: string | undefined;
    if (/interrogant/.test(fold(prop.name)) || /interrogant/.test(folded)) {
      if (/aparecen/.test(folded) && when === "end") state = "visibles sobre el personaje";
      if (/siguen/.test(folded)) state = "siguen flotando";
      if (/desvanece|desaparece/.test(folded) && when === "end") state = "se desvanecen según el plano";
      if (/ya sin/.test(folded)) state = "ya no están";
      if (/ultimo interrogante/.test(folded)) state = when === "start" ? "aparece un último" : "desaparece";
    }
    if (/taza/.test(folded) && /con su taza|en la mano/.test(folded)) state = "en la mano";
    return [{ propId: prop.id, state }];
  });
  const lighting = /luz calida/.test(folded) ? "luz cálida" : undefined;
  const zone = scene.document?.locationZone;
  if (!people.length && !props.length && !lighting && !zone) return undefined;
  return {
    ...(people.length ? { characterPlacements: people } : {}),
    ...(props.length ? { propPlacements: props } : {}),
    ...(lighting ? { lighting } : {}),
    ...(zone ? { spatialOrientation: zone } : {}),
    actionState: when === "end" ? "fin del plano" : "inicio del plano",
  };
}

function questionDoubt(scenes: CineScene[]): Map<string, string[]> {
  const doubts = new Map<string, string[]>();
  const appeared = scenes.map((scene) => ({ scene, count: countIn(textOf(scene), "interrogantes") })).find((item) => item.count && /aparecen/.test(fold(textOf(item.scene))));
  const faded = scenes.find((scene) => /desvanece|desaparece/.test(fold(textOf(scene))) && /interrogant/.test(fold(textOf(scene))) && countIn(textOf(scene), "normas"));
  const fadeCount = faded ? countIn(textOf(faded), "normas") : null;
  if (appeared?.count && fadeCount && fadeCount !== appeared.count && faded) {
    const line = `El plano ${appeared.scene.order} hace aparecer ${appeared.count} interrogantes y el plano ${faded.order} desvanece uno por cada una de ${fadeCount} normas. El guion no dice cómo se reconcilian.`;
    doubts.set(faded.id, [line]);
  }
  return doubts;
}

function cupDoubt(previous: CineScene | undefined, scene: CineScene, link: CineContinuityLink): string | null {
  if (link !== "direct" || !previous) return null;
  const before = fold(textOf(previous));
  const now = fold(textOf(scene));
  if (/taza/.test(before) && !/taza/.test(now)) {
    return `La taza está en el plano ${previous.order} y el plano ${scene.order} no dice qué ocurre con ella.`;
  }
  return null;
}

function versionFor(assetId: string | undefined, versions?: Array<{ id: string; assetId?: string }>): string | undefined {
  if (!assetId || !versions?.length) return undefined;
  return versions.find((item) => item.assetId === assetId)?.id;
}

function referenceText(item: { classification?: string; note?: string }): string {
  return fold(`${item.classification || ""} ${item.note || ""}`);
}

function isCollectiveReference(item: { classification?: string; note?: string }): boolean {
  return /colectiv|varios personajes|hoja conjunta|grupo de personajes/.test(referenceText(item));
}

function characterAsset(character: CineCharacter, shot: CineShot): { assetId?: string; reason: string; versionId?: string } {
  const refs = (character.references ?? []).filter((item) => item.assetId && !isCollectiveReference(item));
  const action = fold(`${shot.action || ""} ${shot.cameraDescription || ""}`);
  const face = refs.find((item) => /rostro|cara|expres|facial/.test(referenceText(item)));
  const body = refs.find((item) => /cuerpo|proporc|entero|figura|frontal/.test(referenceText(item)) && !/perfil|espalda|textura/.test(referenceText(item)));
  const profile = refs.find((item) => /perfil/.test(referenceText(item)));
  const back = refs.find((item) => /espalda/.test(referenceText(item)));
  const master = libraryMaster(character);
  const masterIsCollective = (character.references ?? []).some((item) => item.assetId === master.assetId && isCollectiveReference(item));
  const close = shot.shotType === "closeup" || shot.shotType === "extreme_closeup" || shot.shotType === "detail";
  const wide = shot.shotType === "wide" || shot.shotType === "extreme_wide";
  if (/perfil/.test(action) && profile?.assetId) return { assetId: profile.assetId, reason: "El plano pide el perfil", versionId: profile.versionId };
  if (/espalda|de espaldas/.test(action) && back?.assetId) return { assetId: back.assetId, reason: "El plano pide la espalda", versionId: back.versionId };
  if (close && face?.assetId) return { assetId: face.assetId, reason: "Primer plano: referencia del rostro", versionId: face.versionId };
  if (wide && body?.assetId) return { assetId: body.assetId, reason: "Plano entero: proporciones y vestuario", versionId: body.versionId };
  if (masterIsCollective && refs[0]?.assetId) return { assetId: refs[0].assetId, reason: "Referencia individual. La hoja colectiva no sustituye la identidad.", versionId: refs[0].versionId };
  return { assetId: master.assetId, reason: "Identidad maestra", versionId: versionFor(master.assetId, character.versions) };
}

function locationAsset(scene: CineScene, library: Library): { assetId?: string; reason: string; versionId?: string; missingZone?: string } {
  const location = library.locations.find((item) => item.id === scene.backgroundId);
  if (!location) return { reason: "Sin localización asociada" };
  const zone = scene.document?.locationZone;
  const zoneRef = zone ? location.references?.find((item) => item.assetId && fold(`${item.classification || ""} ${item.note || ""}`).includes(fold(zone))) : undefined;
  const reverse = scene.shot.shotType === "over_shoulder"
    ? location.references?.find((item) => item.assetId && /contraplano|reverso|perspectiva/.test(fold(`${item.classification || ""} ${item.note || ""}`)))
    : undefined;
  const chosen = zoneRef || reverse;
  const master = libraryMaster(location);
  if (chosen?.assetId) return { assetId: chosen.assetId, reason: zoneRef ? `Perspectiva de ${zone}` : "Perspectiva del contraplano", versionId: chosen.versionId };
  return {
    assetId: master.assetId,
    reason: "Vista general de la localización",
    versionId: versionFor(master.assetId, location.versions),
    missingZone: zone && !zoneRef ? zone : undefined,
  };
}

function selectReferences(scene: CineScene, previous: CineScene | undefined, link: CineContinuityLink, library: Library): { picks: CineReferencePick[]; checks: string[]; overflow: string[] } {
  const checks: string[] = [];
  const required: CineReferencePick[] = scene.characters.map((id) => {
    const character = library.characters.find((item) => item.id === id);
    const chosen = character ? characterAsset(character, scene.shot) : { reason: "Personaje sin ficha" };
    if (!chosen.assetId) checks.push(`Falta la imagen de ${character?.name || "un personaje"}. No se genera el plano sin esa identidad.`);
    return {
      entityId: id,
      entityKind: "character" as const,
      assetId: chosen.assetId,
      versionId: chosen.versionId,
      label: character?.name || "Personaje",
      reason: chosen.reason,
      required: true,
      included: true,
    };
  });
  const optional: CineReferencePick[] = [];
  if (scene.backgroundId && scene.shot.shotType !== "extreme_closeup") {
    const place = locationAsset(scene, library);
    const location = library.locations.find((item) => item.id === scene.backgroundId);
    if (place.missingZone) checks.push(`Falta una perspectiva de ${place.missingZone}. Con una sola vista no se reconstruye el espacio.`);
    if (place.assetId) {
      optional.push({
        entityId: scene.backgroundId,
        entityKind: "location",
        assetId: place.assetId,
        versionId: place.versionId,
        label: location?.name || "Localización",
        reason: place.reason,
        required: false,
        included: true,
      });
    }
  }
  if (scene.compositionPanel?.assetId) {
    optional.push({
      entityId: `composition:${scene.id}`,
      entityKind: "look",
      assetId: scene.compositionPanel.assetId,
      label: "Esquema original",
      reason: "Composición del storyboard importado. No sustituye la identidad ni la estética.",
      required: false,
      included: true,
    });
  }
  const style = library.looks.find((item) => libraryMaster(item).assetId);
  const styleAsset = style ? libraryMaster(style) : undefined;
  const styleText = fold(`${style?.name || ""} ${style?.description || ""}`);
  const foreignIdentity = library.characters.some((person) => !scene.characters.includes(person.id) && fold(person.name).length > 2 && styleText.includes(fold(person.name)));
  if (style && styleAsset?.assetId && !foreignIdentity && !required.some((pick) => pick.assetId === styleAsset.assetId)) {
    optional.splice(Math.min(1, optional.length), 0, {
      entityId: style.id,
      entityKind: "look",
      assetId: styleAsset.assetId,
      versionId: versionFor(styleAsset.assetId, style.versions),
      label: style.name || "Estilo",
      reason: "Dirección visual del universo",
      required: false,
      included: true,
    });
  }
  for (const prop of library.props) {
    if (!fold(textOf(scene)).includes(fold(prop.name))) continue;
    const asset = libraryMaster(prop);
    if (!asset.assetId) continue;
    optional.push({
      entityId: prop.id,
      entityKind: "prop",
      assetId: asset.assetId,
      versionId: versionFor(asset.assetId, prop.versions),
      label: prop.name,
      reason: "El plano usa este objeto",
      required: false,
      included: true,
    });
  }
  if (link === "direct" && previous) {
    const previousFrame = previous.frames.end || previous.frames.single || previous.frames.start;
    const assetId = previousFrame?.status === "approved" ? previousFrame.approvedImageAssetId || previousFrame.imageAssetId : undefined;
    if (previousFrame && assetId) {
      optional.push({
        entityId: previousFrame.id,
        entityKind: "frame",
        assetId,
        label: `Plano ${previous.order}`,
        reason: "Continuidad directa del fotograma aprobado",
        required: false,
        included: true,
      });
    }
  }
  const reusable = library.reusable.find((item) => item.assetId && item.origin?.locationId && item.origin.locationId === scene.backgroundId && !required.some((pick) => pick.assetId === item.assetId));
  if (reusable?.assetId) {
    optional.push({
      entityId: reusable.id,
      entityKind: "reusable",
      assetId: reusable.assetId,
      versionId: reusable.versionId,
      label: "Referencia de otro capítulo",
      reason: "Composición o luz ya aprobada. No sustituye la identidad maestra.",
      required: false,
      included: true,
    });
  }
  const room = Math.max(0, STORYBOARD_REFERENCE_CAP - required.length);
  const kept = optional.slice(0, room).map((item) => ({ ...item, included: true }));
  const dropped = optional.slice(room);
  if (dropped.length) checks.push(`No caben ${dropped.map((item) => item.label).join(", ")} en las ${STORYBOARD_REFERENCE_CAP} referencias. Las identidades se conservan.`);
  if (dropped.some((item) => item.entityId.startsWith("composition:"))) {
    checks.push("El esquema original no cabe como imagen. La composición queda descrita en el texto.");
  }
  return { picks: [...required, ...kept], checks, overflow: dropped.map((item) => item.label) };
}

function proposalFor(scene: CineScene, library: Library): string | undefined {
  const text = fold(textOf(scene));
  const named = scene.characters
    .map((id) => library.characters.find((item) => item.id === id))
    .filter((item): item is CineCharacter => Boolean(item?.wardrobe) && !text.includes("blazer") && !text.includes("vestuario"));
  const wearable = named.flatMap((item) => {
    const clothes = wardrobeForFrame(item.wardrobe);
    return clothes ? [`${item.name}, ${clothes}`] : [];
  });
  if (!wearable.length) return undefined;
  return `El vestuario no está descrito en este plano. Se propone el de la ficha: ${wearable.join("; ")}.`;
}

export function planChapterStoryboard(data: CineNodeData, scenes = data.scenes): StoryboardPlan {
  const library = libraryOf(data);
  const ordered = [...scenes].sort((a, b) => a.order - b.order);
  const markDoubt = questionDoubt(ordered);
  const shots = ordered.map((scene, index) => {
    const previous = ordered[index - 1];
    const link = linkBetween(previous, scene);
    const slots = proposeFrameSlots(scene);
    const { picks, checks, overflow } = selectReferences(scene, previous, link, library);
    const doubts = [...(markDoubt.get(scene.id) ?? [])];
    const cup = cupDoubt(previous, scene, link);
    if (cup) doubts.push(cup);
    if (scene.onScreenText?.length || scene.document?.postNotes) {
      checks.push("Los rótulos, logotipos y textos de pantalla quedan en posproducción. No se dibujan en el fotograma.");
    }
    return {
      sceneId: scene.id,
      order: scene.order,
      slots,
      link,
      doubts,
      checks,
      references: picks,
      overflow: overflow,
      proposal: proposalFor(scene, library),
    };
  });
  return {
    shots,
    frameCount: shots.reduce((count, shot) => count + shot.slots.length, 0),
    doubts: shots.flatMap((shot) => shot.doubts),
    missingReferences: shots.flatMap((shot) => shot.checks.filter((item) => item.startsWith("Falta"))),
  };
}

export function storyboardCostLabel(frameCount: number): string {
  const one = estimateWalletCostForRoute("/api/gemini/generate-stream", { model: "flash31", resolution: "2k", prompt: "storyboard" });
  const each = one ? one.estimatedCostMicros / 1_000_000 : 0;
  const total = each * frameCount;
  const price = each ? ` · estimación ${total.toFixed(2)} USD` : "";
  return `${frameCount} fotogramas${price}. Cada imagen confirma créditos. Si una falla, la cola se detiene y no se reintenta.`;
}

function draftFrame(data: CineNodeData, scene: CineScene, role: CineFrame["role"]): CineFrame {
  const prompt = buildCineFramePrompt({ data, sceneId: scene.id, frameRole: role, cineNodeId: "cine" }) || scene.shot.action || scene.title || "Fotograma";
  return {
    id: `cine_frame_${scene.id}_${role}`,
    role,
    prompt,
    negativePrompt: buildCineFrameNegativePrompt(),
    status: "draft",
  };
}

function sceneHasImage(scene: CineScene): boolean {
  return [scene.frames.single, scene.frames.start, scene.frames.end, ...(scene.frames.controls ?? [])].some((frame) => frame?.imageAssetId || frame?.approvedImageAssetId);
}

function alignScenes(scenes: CineScene[], root: CineNodeData): CineScene[] {
  const library = libraryOf(root);
  let carry: string | undefined;
  return scenes.map((scene) => {
    const characters = scene.document?.castLocked ? scene.characters : charactersOnCamera(scene, library.characters, { strict: true });
    const draft = { ...scene, characters };
    const locked = library.locations.find((item) => item.id === scene.backgroundId);
    const interior = /puesto|oficina|mesa|sentad|pantalla|ventanal/.test(`${draft.shot.action} ${draft.document?.locationZone || ""}`.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase());
    if (scene.document?.placeLocked && locked && !(interior && (locked.type === "exterior" || locked.type === "natural"))) {
      if (locked.id) carry = locked.id;
      return draft;
    }
    let place = resolveScenePlace(root, draft);
    if (!place && carry) {
      const carried = library.locations.find((item) => item.id === carry);
      const exterior = carried?.type === "exterior" || carried?.type === "natural";
      if (carried && interior && !exterior) place = { locationId: carry, zone: draft.document?.locationZone };
    }
    if (place?.locationId) carry = place.locationId;
    return {
      ...draft,
      backgroundId: place?.locationId,
      document: { ...draft.document, locationZone: place?.zone ?? draft.document?.locationZone },
    };
  });
}

export type StoryboardDecision = {
  id: string;
  label: string;
  sceneIds: string[];
};

export function storyboardDecisions(data: CineNodeData, scenes: CineScene[]): StoryboardDecision[] {
  const library = libraryOf(data);
  const decisions: StoryboardDecision[] = [];
  const missingPlace = scenes.filter((scene) => {
    if (!/puesto|oficina|mesa|sentad|pantalla|ventanal/.test(`${scene.shot.action || ""} ${scene.document?.locationZone || ""}`.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase())) return false;
    const place = library.locations.find((item) => item.id === scene.backgroundId);
    if (!place) return true;
    return place.type === "exterior" || place.type === "natural";
  });
  if (missingPlace.length) {
    decisions.push({
      id: "place",
      label: missingPlace.length > 1
        ? `${missingPlace.length} planos ocurren dentro y comparten la misma decisión de decorado.`
        : `El plano ${missingPlace[0]?.order} necesita un decorado.`,
      sceneIds: missingPlace.map((scene) => scene.id),
    });
  }
  const missingIdentity = new Map<string, string[]>();
  for (const scene of scenes) {
    for (const id of scene.characters) {
      const person = library.characters.find((item) => item.id === id);
      const master = libraryMaster(person);
      const sendable = referenceIsDirectFile(master.assetId) || Boolean(referenceStorageKey(master.assetId, master.s3Key));
      if (person && !sendable) {
        missingIdentity.set(person.name, [...(missingIdentity.get(person.name) ?? []), scene.id]);
      }
    }
  }
  for (const [name, sceneIds] of missingIdentity) {
    decisions.push({ id: `identity:${name}`, label: `${name} no tiene una imagen que se pueda enviar.`, sceneIds: [...new Set(sceneIds)] });
  }
  return decisions;
}

export function applyStoryboardDirection(data: CineNodeData, chapterId?: string): CineNodeData {
  const apply = (scenes: CineScene[], root: CineNodeData): CineScene[] => {
    const aligned = alignScenes(scenes, root);
    const plan = planChapterStoryboard(root, aligned);
    return aligned.map((scene) => {
      const shot = plan.shots.find((item) => item.sceneId === scene.id);
      if (!shot) return scene;
      const next: CineScene = {
        ...scene,
        continuity: {
          link: shot.link,
          ...(shot.doubts.length ? { doubts: shot.doubts } : {}),
          ...(shot.proposal ? { proposal: shot.proposal } : {}),
          start: momentFrom(scene, libraryOf(root), "start"),
          end: momentFrom(scene, libraryOf(root), "end"),
        },
        referencePlan: shot.references,
        pinnedReferences: [
          ...(scene.pinnedReferences ?? []),
          ...shot.references.flatMap((pick) => pick.versionId && pick.included && !scene.pinnedReferences?.some((pin) => pin.entityId === pick.entityId)
            ? [{ entityId: pick.entityId, entityKind: pick.entityKind === "reusable" ? "reusable" as const : pick.entityKind, versionId: pick.versionId }]
            : []),
        ],
      };
      if (sceneHasImage(scene)) return next;
      const withMode: CineScene = { ...next, framesMode: shot.slots.some((slot) => slot.role === "start") ? "start_end" : "single" };
      const hosted: CineNodeData = { ...root, scenes: aligned.map((item) => item.id === scene.id ? withMode : item) };
      const frames = { ...scene.frames };
      if (withMode.framesMode === "single" && !frames.single) frames.single = draftFrame(hosted, withMode, "single");
      if (withMode.framesMode === "start_end") {
        if (!frames.start) frames.start = draftFrame({ ...hosted, scenes: hosted.scenes }, withMode, "start");
        if (!frames.end) frames.end = draftFrame(hosted, withMode, "end");
        if (shot.slots.some((slot) => slot.controlIndex != null) && !frames.controls?.length) {
          frames.controls = [draftFrame(hosted, withMode, "single")];
        }
      }
      return { ...withMode, frames };
    });
  };
  const id = chapterId ?? data.activeChapterId;
  const chapter = id ? data.chapters?.find((item) => item.id === id) : undefined;
  if (chapter) {
    return {
      ...data,
      chapters: data.chapters?.map((item) => item.id === chapter.id ? { ...item, scenes: apply(item.scenes, data) } : item),
    };
  }
  return { ...data, scenes: apply(data.scenes, data) };
}

export function toggleStoryboardReference(data: CineNodeData, sceneId: string, entityId: string): CineNodeData {
  const mapScene = (scene: CineScene): CineScene => {
    if (scene.id !== sceneId || !scene.referencePlan) return scene;
    return {
      ...scene,
      referencePlan: scene.referencePlan.map((pick) => pick.entityId === entityId && !pick.required ? { ...pick, included: !pick.included } : pick),
    };
  };
  if (data.chapters?.length) {
    return { ...data, chapters: data.chapters.map((chapter) => ({ ...chapter, scenes: chapter.scenes.map(mapScene) })) };
  }
  return { ...data, scenes: data.scenes.map(mapScene) };
}

export function storyboardJobs(scenes: CineScene[], scope: { kind: "frame"; sceneId: string; role: CineFrame["role"]; controlIndex?: number } | { kind: "shot"; sceneId: string } | { kind: "selection"; sceneIds: string[] } | { kind: "pending" }): StoryboardJob[] {
  const ordered = [...scenes].sort((a, b) => a.order - b.order);
  const chosen = scope.kind === "pending"
    ? ordered
    : scope.kind === "selection"
      ? ordered.filter((scene) => scope.sceneIds.includes(scene.id))
      : ordered.filter((scene) => scene.id === scope.sceneId);
  const jobs: StoryboardJob[] = [];
  for (const scene of chosen) {
    const slots: StoryboardFrameSlot[] = scene.framesMode === "start_end"
      ? [{ role: "start" }, ...(scene.frames.controls ?? []).map((_, index) => ({ role: "single" as const, controlIndex: index })), { role: "end" }]
      : [{ role: "single" }];
    for (const slot of slots) {
      if (scope.kind === "frame" && (slot.role !== scope.role || slot.controlIndex !== scope.controlIndex)) continue;
      const frame = slot.controlIndex != null ? scene.frames.controls?.[slot.controlIndex] : scene.frames[slot.role];
      if (frame?.status === "approved") continue;
      jobs.push({ sceneId: scene.id, role: slot.role, ...(slot.controlIndex != null ? { controlIndex: slot.controlIndex } : {}) });
    }
  }
  return jobs;
}

export function storyboardJobBlocked(scenes: CineScene[], job: StoryboardJob): string | null {
  const ordered = [...scenes].sort((a, b) => a.order - b.order);
  const scene = ordered.find((item) => item.id === job.sceneId);
  if (!scene) return "El plano ya no está.";
  const missingIdentity = scene.referencePlan?.find((pick) => pick.required && pick.included && !pick.assetId);
  if (missingIdentity) return `Falta la referencia de ${missingIdentity.label}.`;
  if (job.role === "end" || job.controlIndex != null) {
    const start = scene.frames.start;
    if (!start?.imageAssetId && !start?.approvedImageAssetId) return "El fotograma final espera al inicial.";
  }
  return null;
}

export function shotReadyForVideo(scene: CineScene): boolean {
  const frames = scene.framesMode === "start_end"
    ? [scene.frames.start, ...(scene.frames.controls ?? []), scene.frames.end]
    : [scene.frames.single];
  return frames.length > 0 && frames.every((frame) => frame?.status === "approved");
}

export function markStoryboardStale(data: CineNodeData, chapterId: string | undefined, sceneId: string, origin?: { role: "single" | "start" | "end"; controlIndex?: number }): CineNodeData {
  const mark = (scenes: CineScene[]): CineScene[] => {
    const ordered = [...scenes].sort((a, b) => a.order - b.order);
    const index = ordered.findIndex((scene) => scene.id === sceneId);
    if (index < 0) return scenes;
    const current = ordered[index]!;
    const next = ordered[index + 1];
    const staleIds = new Set<string>();
    if (next?.continuity?.link === "direct") staleIds.add(next.id);
    const touchesLater = origin?.role === "start" || origin?.controlIndex != null;
    return scenes.map((scene) => {
      if (scene.id === current.id && touchesLater) {
        return {
          ...scene,
          frames: {
            ...scene.frames,
            end: scene.frames.end ? { ...scene.frames.end, outdated: true } : scene.frames.end,
            controls: scene.frames.controls?.map((frame, controlIndex) => origin?.controlIndex === controlIndex ? frame : { ...frame, outdated: true }),
          },
        };
      }
      if (!staleIds.has(scene.id)) return scene;
      const stamp = (frame?: CineFrame) => frame ? { ...frame, outdated: true } : frame;
      return {
        ...scene,
        frames: {
          single: stamp(scene.frames.single),
          start: stamp(scene.frames.start),
          end: stamp(scene.frames.end),
          controls: scene.frames.controls?.map((frame) => ({ ...frame, outdated: true })),
        },
        approvals: { ...scene.approvals, frames: "pending" },
      };
    });
  };
  if (chapterId && data.chapters?.some((chapter) => chapter.id === chapterId)) {
    return { ...data, chapters: data.chapters.map((chapter) => chapter.id === chapterId ? { ...chapter, scenes: mark(chapter.scenes) } : chapter) };
  }
  return { ...data, scenes: mark(data.scenes) };
}

export type StoryboardExportShot = {
  order: number;
  timecode: string;
  duration: number;
  title: string;
  action: string;
  framing: string;
  camera: string;
  voiceOver: string;
  postNotes: string;
  images: Array<{ label: string; src?: string }>;
};

function timecode(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const hh = String(Math.floor(whole / 3600)).padStart(2, "0");
  const mm = String(Math.floor((whole % 3600) / 60)).padStart(2, "0");
  const ss = String(whole % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function storyboardExportShots(scenes: CineScene[], labels: { framing: Record<string, string>; camera: Record<string, string> }): StoryboardExportShot[] {
  let cursor = 0;
  return [...scenes].sort((a, b) => a.order - b.order).map((scene) => {
    const duration = scene.durationSeconds ?? scene.shot.durationSeconds ?? 0;
    const code = scene.document?.timecodeIn || timecode(cursor);
    cursor += duration;
    const frames: Array<{ label: string; src?: string }> = [];
    if (scene.frames.start) frames.push({ label: "Inicio", src: scene.frames.start.approvedImageAssetId || scene.frames.start.imageAssetId });
    for (const [index, frame] of (scene.frames.controls ?? []).entries()) frames.push({ label: `Control ${index + 1}`, src: frame.approvedImageAssetId || frame.imageAssetId });
    if (scene.frames.end) frames.push({ label: "Final", src: scene.frames.end.approvedImageAssetId || scene.frames.end.imageAssetId });
    if (scene.frames.single) frames.push({ label: "Fotograma", src: scene.frames.single.approvedImageAssetId || scene.frames.single.imageAssetId });
    return {
      order: scene.order,
      timecode: code,
      duration,
      title: scene.title,
      action: scene.shot.action || scene.visualSummary || "",
      framing: scene.document?.framing || labels.framing[scene.shot.shotType] || scene.shot.shotType,
      camera: scene.shot.cameraDescription || labels.camera[scene.shot.cameraMovementType || "none"] || "",
      voiceOver: scene.voiceOver || "",
      postNotes: scene.document?.postNotes || scene.onScreenText?.join(" · ") || "",
      images: frames,
    };
  });
}
