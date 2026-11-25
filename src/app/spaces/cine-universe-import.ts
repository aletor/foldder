import { classifyLibraryReference, createLibraryEntity, importDirectionReferences, importLibraryImages, updateLibraryEntity, updateUniverseVisualDirection } from "./cine-library";
import {
  makeCineId,
  type CineLookKind,
  type CineNodeData,
  type CineUniverseImportDisposition,
  type CineUniverseImportItem,
  type CineUniverseImportKind,
  type CineUniverseImportProposal,
} from "./cine-types";

export type UniverseExtractLabel = { text: string; x: number; y: number };
export type UniverseExtractImage = {
  page: number;
  index: number;
  width: number;
  height: number;
  x: number;
  y: number;
  w: number;
  h: number;
  assetId: string;
  parentIndex?: number;
  /** El storyboard entra en los últimos lotes. */
  deferred?: boolean;
};

const SECTION = new Set([
  "personaxes", "personajes", "localizacion", "localización", "localizacions", "localizacións", "localizaciones",
  "interiores", "interior", "exteriores", "exterior", "capitulo", "capítulo", "avance", "storyboard",
  "moitas", "grazas", "gracias",
]);

function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function titleName(value: string): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (fold(clean) === "xose") return "Xosé";
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

function clusterLabels(labels: UniverseExtractLabel[]): UniverseExtractLabel[] {
  const sorted = [...labels].filter((label) => label.text.trim()).sort((a, b) => {
    if (Math.abs(a.y - b.y) > 8) return a.y - b.y;
    if (Math.abs(a.x - b.x) <= 2) return 0;
    return a.x - b.x;
  });
  const words: UniverseExtractLabel[] = [];
  for (const label of sorted) {
    const previous = words[words.length - 1];
    const gap = previous ? label.x - (previous.x + previous.text.length * 8) : 99;
    if (previous && Math.abs(label.y - previous.y) < 8 && gap < 18 && label.text.length < 4 && previous.text.length < 24) {
      previous.text += label.text;
      continue;
    }
    words.push({ ...label });
  }
  return words;
}

function pageRole(labels: UniverseExtractLabel[]): "storyboard" | "location" | "character" | "style" {
  const text = labels.map((label) => label.text).join(" ");
  if (labels.some((label) => label.text.trim().length > 48) || /["“”]/.test(text) || /cap[ií]tulo|avance|storyboard/i.test(text)) return "storyboard";
  const names = labels.filter((label) => isProperName(label.text));
  if (names.length) return "character";
  const folded = fold(text);
  const people = /personax|personaj/.test(folded);
  const places = /localizaci|interior|exterior/.test(folded);
  if (places && !people) return "location";
  return "style";
}

function isProperName(text: string): boolean {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length < 3 || clean.length > 28) return false;
  if (/[0-9"“”]/.test(clean)) return false;
  if (SECTION.has(fold(clean))) return false;
  if (/personax|personaj|localizaci|interior|exterior|capitulo|avance|storyboard|moitas|grazas|gracias/.test(fold(clean))) return false;
  return /^[\p{L}][\p{L}\s'-]+$/u.test(clean);
}

function covers(image: UniverseExtractImage, label: UniverseExtractLabel): boolean {
  const below = label.y >= image.y - 20 && label.y <= image.y + image.h + 120;
  const insideX = label.x >= image.x - 30 && label.x <= image.x + image.w + 30;
  return below && insideX;
}

function existingCards(data: CineNodeData) {
  const universe = data.universe;
  return {
    characters: universe?.characters ?? [],
    locations: universe?.locations ?? [],
    props: universe?.props ?? [],
  };
}

export function contentBands(content: boolean[], minBand = 8, minGap = 4): Array<[number, number]> {
  const bands: Array<[number, number]> = [];
  let start = -1;
  let lastOn = -1;
  const close = () => {
    if (start >= 0 && lastOn + 1 - start >= minBand) bands.push([start, lastOn + 1]);
    start = -1;
  };
  for (let index = 0; index < content.length; index += 1) {
    if (content[index]) {
      if (start < 0) start = index;
      lastOn = index;
      continue;
    }
    if (start >= 0 && index - lastOn >= minGap) close();
  }
  if (start >= 0) close();
  return bands;
}

/** Separa una hoja en celdas cuando hay franjas de fondo. No interpreta quién es cada celda. */
export function splitGridCells(
  width: number,
  height: number,
  isBackground: (x: number, y: number) => boolean,
): Array<{ x: number; y: number; w: number; h: number }> {
  if (width < 32 || height < 32) return [];
  const rowContent = Array.from({ length: height }, (_, y) => {
    let ink = 0;
    const step = Math.max(1, Math.floor(width / 80));
    for (let x = 0; x < width; x += step) if (!isBackground(x, y)) ink += 1;
    return ink > 2;
  });
  const rows = contentBands(rowContent, Math.max(8, Math.floor(height * 0.04)), Math.max(3, Math.floor(height * 0.012)));
  if (rows.length < 2) return [];
  const cells: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (const [y0, y1] of rows) {
    const colContent = Array.from({ length: width }, (_, x) => {
      let ink = 0;
      const step = Math.max(1, Math.floor((y1 - y0) / 40));
      for (let y = y0; y < y1; y += step) if (!isBackground(x, y)) ink += 1;
      return ink > 1;
    });
    const cols = contentBands(colContent, Math.max(8, Math.floor(width * 0.04)), Math.max(3, Math.floor(width * 0.012)));
    const bands = cols.length >= 2 ? cols : [[0, width] as [number, number]];
    for (const [x0, x1] of bands) {
      if (x1 - x0 < width * 0.08 || y1 - y0 < height * 0.08) continue;
      cells.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
  }
  return cells.length >= 2 && cells.length <= 24 ? cells : [];
}

export function proposeUniverseImport(
  data: CineNodeData,
  input: {
    sourceName: string;
    sourceKind: CineUniverseImportProposal["sourceKind"];
    pages: Array<{ page: number; labels: UniverseExtractLabel[] }>;
    images: UniverseExtractImage[];
  },
  id = makeCineId("cine_import"),
): CineNodeData {
  const cards = existingCards(data);
  const labelsByPage = new Map(input.pages.map((page) => [page.page, clusterLabels(page.labels)]));
  const large = input.images.some((image) => Math.min(image.width, image.height) >= 700);
  const images = input.images.filter((image) => image.parentIndex != null || !large || Math.min(image.width, image.height) >= 400);
  const childParents = new Set(images.flatMap((image) => image.parentIndex != null ? [image.parentIndex] : []));
  const items: CineUniverseImportItem[] = [];
  const groups = new Map<string, string>();

  for (const image of images) {
    const labels = labelsByPage.get(image.page) ?? [];
    const role = pageRole(labels);
    const nameLabel = labels.find((label) => isProperName(label.text) && covers(image, label));
    const caption = [...labels].filter((label) => label.text.trim().length > 8 && covers(image, label)).sort((a, b) => b.text.length - a.text.length)[0];
    const isChild = image.parentIndex != null;
    const isSplitParent = childParents.has(image.index);
    let kind: CineUniverseImportKind = role === "character" ? "character" : role === "location" ? "location" : role === "storyboard" ? "storyboard" : "style";
    let name = nameLabel ? titleName(nameLabel.text) : "";
    let disposition: CineUniverseImportDisposition = "new";
    let matchId: string | undefined;
    let accepted: boolean | null = true;
    let confidence: CineUniverseImportItem["confidence"] = nameLabel ? "explicit" : "visual";
    let quote = "";
    if (!name && role === "storyboard" && caption && !isChild) {
      quote = caption.text.replace(/\s+/g, " ").trim();
      name = quote.slice(0, 42);
      confidence = "explicit";
    }

    if (isSplitParent) {
      disposition = "discard";
      accepted = false;
      name = name || "Hoja completa";
      confidence = "proposal";
    } else if (isChild && !name) {
      kind = role === "storyboard" ? "storyboard" : "character";
      disposition = "discard";
      accepted = false;
      name = "Vista por asignar";
      confidence = "proposal";
    } else if (!name && role === "character" && image.w >= image.h * 0.85 && !isChild) {
      kind = "style";
      name = "Hoja de modelos";
      disposition = "discard";
      accepted = false;
      confidence = "proposal";
    } else if (!name) {
      const count = items.filter((item) => item.kind === kind && item.page === image.page).length + 1;
      const near = fold(labels.filter((label) => covers(image, label)).map((label) => label.text).join(" "));
      name = kind === "location"
        ? (/\bexterior/.test(near) ? `Exterior ${count}` : /\binterior/.test(near) ? `Interior ${count}` : `Localización pendiente de identificar${count > 1 ? ` ${count}` : ""}`)
        : kind === "storyboard" ? `Referencia ${count}` : kind === "character" ? `Personaje ${count}` : "Referencia visual";
    }
    const nearText = fold(labels.filter((label) => covers(image, label)).map((label) => label.text).join(" "));
    const setting: CineUniverseImportItem["setting"] | undefined = kind === "location"
      ? (/\bexterior/.test(nearText) && !/\binterior/.test(nearText) ? "exterior" : /\binterior/.test(nearText) && !/\bexterior/.test(nearText) ? "interior" : undefined)
      : undefined;

    if (kind === "character" || kind === "location") {
      const pool = kind === "character" ? cards.characters : cards.locations;
      const found = pool.find((card) => fold(card.name) === fold(name) || card.aliases?.some((alias) => fold(alias) === fold(name)));
      if (found) {
        matchId = found.id;
        disposition = found.isLocked ? "discard" : "complement";
        accepted = found.isLocked ? false : true;
        confidence = "explicit";
      } else if (disposition === "new" && name) {
        const key = `${kind}:${fold(name)}`;
        const group = groups.get(key);
        if (group) {
          disposition = "complement";
          matchId = group;
        } else if (!isChild) {
          const groupId = makeCineId("cine_import_group");
          groups.set(key, groupId);
          matchId = groupId;
        }
      }
    }

    items.push({
      id: makeCineId("cine_import_item"),
      kind,
      name,
      disposition,
      matchId,
      accepted,
      confidence,
      assetId: image.assetId,
      page: image.page,
      parentId: image.parentIndex != null ? `parent-${image.page}-${image.parentIndex}` : undefined,
      groupId: disposition === "complement" ? matchId : matchId,
      description: foundNote(disposition, cards, matchId) || (quote ? quote.slice(0, 240) : undefined),
      ...(setting ? { setting } : {}),
      provenance: { document: input.sourceName, page: image.page, image: image.index, x: image.x, y: image.y, w: image.w, h: image.h },
    });
  }

  const proposal: CineUniverseImportProposal = {
    id,
    sourceName: input.sourceName,
    sourceKind: input.sourceKind,
    status: "pending_review",
    items,
    createdAt: new Date().toISOString(),
    directionNote: "La lectura local no cambia la dirección. Solo entra si la aceptas y la dirección aún no tiene notas.",
    directionAccepted: false,
    analysis: "basic",
    pageNotes: input.pages.map((page) => ({
      page: page.page,
      text: clusterLabels(page.labels).map((label) => label.text).join(" ").slice(0, 1500),
    })).filter((page) => page.text),
  };
  const universe = data.universe ?? {
    characters: [],
    locations: [],
    props: [],
    voices: [],
    lookRefs: [],
    reusableReferences: [],
  };
  return {
    ...data,
    universe: {
      ...universe,
      importProposals: [...(universe.importProposals ?? []).filter((item) => item.status === "pending_review" && item.id !== id), proposal],
    },
  };
}

function foundNote(disposition: CineUniverseImportDisposition, cards: ReturnType<typeof existingCards>, matchId?: string): string | undefined {
  if (disposition !== "discard") return undefined;
  const locked = [...cards.characters, ...cards.locations, ...cards.props].find((card) => card.id === matchId && card.isLocked);
  return locked ? "La identidad está bloqueada. No se modifica." : undefined;
}

export function updateUniverseImportItem(
  data: CineNodeData,
  proposalId: string,
  itemId: string,
  patch: Partial<Pick<CineUniverseImportItem, "name" | "kind" | "accepted" | "disposition" | "matchId" | "description">>,
): CineNodeData {
  return mapProposal(data, proposalId, (proposal) => ({
    ...proposal,
    items: proposal.items.map((item) => item.id === itemId ? { ...item, ...patch } : item),
  }));
}

export function acceptUniverseDirection(data: CineNodeData, proposalId: string, accepted: boolean): CineNodeData {
  return mapProposal(data, proposalId, (proposal) => ({ ...proposal, directionAccepted: accepted }));
}

export function applyUniverseImport(data: CineNodeData, proposalId: string): CineNodeData {
  const proposal = data.universe?.importProposals?.find((item) => item.id === proposalId);
  if (!proposal || proposal.status !== "pending_review") return data;
  let next = data;
  const created = new Map<string, { kind: CineUniverseImportKind; id: string }>();

  const ordered = [...proposal.items].sort((a, b) => Number(a.disposition !== "new") - Number(b.disposition !== "new"));
  for (const item of ordered) {
    if (item.accepted === false || item.disposition === "discard" || !item.assetId) continue;
    if (item.kind === "style" || item.kind === "lighting" || item.kind === "composition" || item.kind === "storyboard") {
      const look = lookKind(item.kind);
      next = importDirectionReferences(next, [{ assetId: item.assetId, s3Key: item.s3Key, name: provenanceName(item) }], look);
      continue;
    }
    const libraryKind = item.kind === "location" ? "location" : item.kind === "prop" ? "prop" : "character";
    const target = resolveTarget(next, item, created);
    if (target?.locked && item.disposition !== "complement") continue;
    let entityId = target?.id;
    if (!entityId) {
      if (item.disposition === "complement") continue;
      const made = createLibraryEntity(next, libraryKind, item.name);
      next = made.data;
      entityId = made.id;
      if (item.groupId) created.set(item.groupId, { kind: item.kind, id: entityId });
      created.set(item.id, { kind: item.kind, id: entityId });
    } else if (item.groupId) {
      created.set(item.groupId, { kind: item.kind, id: entityId });
    }
    const classification = item.disposition === "complement"
      ? (libraryKind === "location" && item.zones?.length === 1 ? item.zones[0] : viewClassification(item))
      : undefined;
    next = importLibraryImages(next, libraryKind, entityId, [{ assetId: item.assetId, s3Key: item.s3Key, name: provenanceName(item) }], classification);
    if (item.view && item.disposition !== "complement") next = classifyMasterView(next, libraryKind, entityId, viewClassification(item));
    if (libraryKind === "location") next = rememberLocation(next, entityId, item, item.disposition === "complement" || Boolean(target?.locked));
    else if (item.disposition !== "complement" && !target?.locked) next = writeObservedCard(next, libraryKind, entityId, item);
  }

  if (proposal.directionAccepted && proposal.directionPrompt && !next.universe?.visualDirection?.globalStylePrompt && !next.visualDirection.globalStylePrompt) {
    next = updateUniverseVisualDirection(next, { globalStylePrompt: proposal.directionPrompt });
  }

  return mapProposal(next, proposalId, (current) => ({ ...current, status: "applied" }));
}

function viewClassification(item: CineUniverseImportItem): string {
  if (item.view === "face" || item.view === "expression") return "rostro";
  if (item.view === "profile") return "perfil";
  if (item.view === "back") return "espalda";
  if (item.view === "wardrobe" || item.relation === "wardrobe") return "vestuario";
  if (item.view === "texture") return "textura";
  if (item.view) return "cuerpo entero";
  return "extra";
}

function classifyMasterView(data: CineNodeData, kind: "character" | "location" | "prop", id: string, classification: string): CineNodeData {
  const pool = kind === "location" ? data.universe?.locations : kind === "prop" ? data.universe?.props : data.universe?.characters;
  const master = pool?.find((card) => card.id === id)?.references?.find((reference) => reference.role === "master" && !reference.classification);
  if (!master) return data;
  return classifyLibraryReference(data, kind, id, master.id, classification);
}

function writeObservedCard(data: CineNodeData, kind: "character" | "location" | "prop", id: string, item: CineUniverseImportItem): CineNodeData {
  const pool = kind === "location" ? data.universe?.locations : kind === "prop" ? data.universe?.props : data.universe?.characters;
  const card = pool?.find((entry) => entry.id === id);
  if (!card) return data;
  const patch: Record<string, unknown> = {};
  if (item.description && !card.description) patch.description = item.description;
  if (item.appearance && !("appearance" in card && card.appearance)) patch.appearance = item.appearance;
  if (item.wardrobe && !("wardrobe" in card && card.wardrobe)) patch.wardrobe = item.wardrobe;
  if (!Object.keys(patch).length) return data;
  return updateLibraryEntity(data, kind, id, patch);
}

function rememberLocation(data: CineNodeData, id: string, item: CineUniverseImportItem, keepIdentity: boolean): CineNodeData {
  const location = data.universe?.locations.find((entry) => entry.id === id);
  if (!location) return data;
  const patch: Record<string, unknown> = {};
  const untouched = !location.description && !location.visualPrompt;
  if (!keepIdentity && item.description && !location.description) patch.description = item.description;
  if (!keepIdentity && untouched && item.setting) patch.type = item.setting;
  if (!keepIdentity && item.textures?.length && !location.textures?.length) patch.textures = item.textures;
  if (item.zones?.length) {
    const known = new Set((location.zones ?? []).map((zone) => zone.name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()));
    const extra = item.zones.filter((name) => name && !known.has(name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()));
    if (extra.length) {
      patch.zones = [...(location.zones ?? []), ...extra.map((name) => ({ id: `zone_${name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "_")}`, name }))];
    }
  }
  if (!Object.keys(patch).length) return data;
  return updateLibraryEntity(data, "location", id, patch);
}

function lookKind(kind: CineUniverseImportKind): CineLookKind {
  if (kind === "lighting") return "lighting";
  if (kind === "storyboard" || kind === "composition") return "composition";
  return "style";
}

function provenanceName(item: CineUniverseImportItem): string {
  const source = item.provenance?.document || "documento";
  const page = item.provenance?.page ? ` · p${item.provenance.page}` : "";
  return `${item.name} · ${source}${page}`;
}

function resolveTarget(
  data: CineNodeData,
  item: CineUniverseImportItem,
  created: Map<string, { kind: CineUniverseImportKind; id: string }>,
): { id: string; locked: boolean } | null {
  const hinted = item.matchId ? created.get(item.matchId) : undefined;
  const id = hinted?.id || item.matchId;
  if (!id || id.startsWith("cine_import_group")) {
    const group = item.groupId ? created.get(item.groupId) : undefined;
    if (!group) return null;
    return { id: group.id, locked: false };
  }
  const pool = item.kind === "location" ? data.universe?.locations : item.kind === "prop" ? data.universe?.props : data.universe?.characters;
  const card = pool?.find((entry) => entry.id === id);
  if (!card) return null;
  return { id, locked: Boolean(card.isLocked) };
}

export function isGenericUniverseName(name: string): boolean {
  const folded = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  return /^(interior|exterior|localizacion pendiente|personaje(?: \d+)?|referencia visual|vista por asignar|hoja de modelos)\b/.test(folded);
}

/** Escribe en las fichas ya guardadas solo lo que la visión acaba de leer. No pisa un nombre que el director haya cambiado. */
export function absorbAnalyzedUniverse(data: CineNodeData, proposalId: string): CineNodeData {
  const proposal = data.universe?.importProposals?.find((item) => item.id === proposalId);
  if (!proposal || !data.universe) return data;
  let next = data;
  for (const item of proposal.items) {
    if (!item.analyzed || !item.assetId) continue;
    if (item.kind !== "character" && item.kind !== "location" && item.kind !== "prop") continue;
    const libraryKind = item.kind === "location" ? "location" : item.kind === "prop" ? "prop" : "character";
    const pool = libraryKind === "location" ? next.universe?.locations : libraryKind === "prop" ? next.universe?.props : next.universe?.characters;
    const card = pool?.find((entry) => entry.referenceImageAssetId === item.assetId || entry.references?.some((reference) => reference.assetId === item.assetId));
    if (!card) continue;
    const generic = isGenericUniverseName(card.name);
    const patch: Record<string, unknown> = {};
    if (generic && item.name && !isGenericUniverseName(item.name)) patch.name = item.name;
    if (item.description && !card.description) patch.description = item.description;
    if (libraryKind === "character" && item.appearance && "appearance" in card && !card.appearance) patch.appearance = item.appearance;
    if (libraryKind === "character" && item.wardrobe && "wardrobe" in card && !card.wardrobe) patch.wardrobe = item.wardrobe;
    if (libraryKind === "location" && item.setting && generic) patch.type = item.setting;
    if (Object.keys(patch).length) next = updateLibraryEntity(next, libraryKind, card.id, patch);
  }
  return next;
}

function mapProposal(data: CineNodeData, proposalId: string, update: (proposal: CineUniverseImportProposal) => CineUniverseImportProposal): CineNodeData {
  if (!data.universe) return data;
  return {
    ...data,
    universe: {
      ...data.universe,
      importProposals: (data.universe.importProposals ?? []).map((proposal) => proposal.id === proposalId ? update(proposal) : proposal),
    },
  };
}
