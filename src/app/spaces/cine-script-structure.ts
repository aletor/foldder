import type { CineScriptDocument, CineScriptPage } from "./cine-types";

export type PositionedGlyph = { text: string; x: number; y: number; width: number };
export type PositionedPage = { index: number; width: number; height: number; items: PositionedGlyph[] };

type Line = { y: number; items: PositionedGlyph[] };

const COLUMNS = ["Plano", "Tiempo", "Encuadre y cámara", "Qué se ve", "Voz", "Posproducción"] as const;

function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function linesOf(items: PositionedGlyph[]): Line[] {
  const sorted = [...items].filter((item) => item.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: Line[] = [];
  for (const item of sorted) {
    const last = lines.at(-1);
    if (last && Math.abs(last.y - item.y) <= 3) last.items.push(item);
    else lines.push({ y: item.y, items: [item] });
  }
  for (const line of lines) line.items.sort((a, b) => a.x - b.x);
  return lines;
}

function lineText(line: Line): string {
  return line.items.map((item) => item.text.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

function isRunningFooter(line: Line, page: PositionedPage): boolean {
  if (line.y < page.height * 0.88) return false;
  const text = lineText(line);
  return text.length < 90 && new RegExp(`(?:^|\\s)${page.index}\\s*$`).test(text);
}

function isShotHeader(line: Line): boolean {
  const text = fold(lineText(line));
  return /\bplano\b/.test(text) && (/\btiempo\b/.test(text) || /\bduraci/.test(text));
}

function columnAt(x: number, starts: number[]): number {
  let chosen = 0;
  starts.forEach((start, index) => {
    if (start <= x + 10) chosen = index;
  });
  return chosen;
}

function tableFromLines(lines: Line[]): string[][] | undefined {
  const headerIndex = lines.findIndex(isShotHeader);
  if (headerIndex < 0) return undefined;
  const header = lines[headerIndex]!;
  const starts = header.items.map((item) => item.x);
  if (starts.length < 3) return undefined;
  const rows: string[][] = [COLUMNS.slice()];
  let current: string[] | null = null;
  const push = () => {
    if (current && current.some((cell) => cell.trim())) rows.push(current.map((cell) => cell.replace(/\s+/g, " ").trim()));
  };
  for (const line of lines.slice(headerIndex + 1)) {
    const cells = COLUMNS.map(() => "");
    for (const item of line.items) {
      const index = Math.min(columnAt(item.x, starts), COLUMNS.length - 1);
      cells[index] = `${cells[index]} ${item.text}`.trim();
    }
    if (/^\d{1,2}$/.test(cells[0] || "")) {
      push();
      current = cells;
    } else if (current) {
      current = current.map((cell, index) => [cell, cells[index]].filter(Boolean).join(" ").trim());
    }
  }
  push();
  return rows.length > 1 ? rows : undefined;
}

/** Reconstruye páginas en orden de lectura y, cuando hay una tabla de planos, sus columnas. */
export function buildScriptPages(pages: PositionedPage[]): CineScriptPage[] {
  return pages.map((page) => {
    const lines = linesOf(page.items).filter((line) => !isRunningFooter(line, page));
    const table = tableFromLines(lines);
    const text = lines.map(lineText).filter(Boolean).join("\n");
    return {
      index: page.index,
      text,
      ...(table ? { table } : {}),
      ...(!text.trim() ? { illegible: true } : {}),
    };
  });
}

export type ProductionProposal = {
  key: string;
  title: string;
  chapterTitle: string;
  pages: number[];
  storyboardPage?: number;
  characters: string[];
  locations: string[];
  concept: string;
  shotCount: number;
  durationSeconds: number;
};

export type ProductionRead = {
  valid: boolean;
  reason?: string;
  chapters: Array<{ title: string; proposals: ProductionProposal[] }>;
  proposals: ProductionProposal[];
  sharedNotes: string;
  postNotes: string;
  storyboardCount: number;
  issues: string[];
};

function cleanList(raw: string): string[] {
  return raw
    .replace(/\([^)]*\)/g, " ")
    .split(/,|\s+y\s+|\s+e\s+/i)
    .map((item) => item.replace(/\s*[.(].*$/, "").replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim())
    .filter((item) => item.length > 1);
}

function field(text: string, label: string): string {
  const match = text.match(new RegExp(`${label}:\\s*([^\\n]+)`, "i"));
  return match?.[1]?.trim() || "";
}

function proposalTitle(line: string): string {
  const quoted = line.match(/[«"]([^»"]+)[»"]/);
  if (quoted?.[1]) return quoted[1].trim();
  return line.replace(/^propuesta\s+\d+\s*[·•\-:.]?\s*/i, "").trim() || line.trim();
}

function durationOf(cell: string): number {
  const range = cell.match(/(\d+(?:[.,]\d+)?)\s*[–—-]\s*(\d+(?:[.,]\d+)?)/);
  if (range) return Number(range[2]) - Number(range[1]!.replace(",", "."));
  const single = cell.match(/(\d+(?:[.,]\d+)?)/);
  return single ? Number(single[1]!.replace(",", ".")) : 0;
}

function shotsOf(table: string[][] | undefined): { count: number; seconds: number } {
  if (!table || table.length < 2) return { count: 0, seconds: 0 };
  const body = table.slice(1).filter((row) => /^\d{1,2}$/.test(row[0] || ""));
  return {
    count: body.length,
    seconds: body.reduce((sum, row) => sum + durationOf(row[1] || ""), 0),
  };
}

function pageKind(page: CineScriptPage): "chapter" | "proposal" | "storyboard" | "post" | "body" {
  const lines = page.text.split("\n").map((line) => line.trim()).filter(Boolean);
  if (/^cap[ií]tulo\s+\d+\b/i.test(lines[0] || "") && !page.table) return "chapter";
  if (lines.some((line) => /^propuesta\s+\d+\b/i.test(line))) return "proposal";
  if (/^storyboard\b/i.test(lines[0] || "")) return "storyboard";
  if (/^posproducci[oó]n\b/i.test(lines[0] || "") && !page.table) return "post";
  return "body";
}

/** Lee la jerarquía de un documento de producción. No crea capítulos ni planos. */
export function readProductionDocument(document: Pick<CineScriptDocument, "pages" | "extractedText">): ProductionRead {
  const issues: string[] = [];
  const chapters: ProductionRead["chapters"] = [];
  const shared: string[] = [];
  const post: string[] = [];
  let chapterTitle = "";
  const cursor: { proposal: ProductionProposal | null } = { proposal: null };
  let storyboards = 0;

  const openChapter = (title: string) => {
    chapterTitle = title;
    chapters.push({ title, proposals: [] });
    cursor.proposal = null;
  };
  const openProposal = (page: CineScriptPage) => {
    if (!chapterTitle) openChapter("Sin capítulo");
    const line = page.text.split("\n").find((item) => /^propuesta\s+\d+\b/i.test(item.trim())) || "";
    const bucket = chapters.at(-1)!;
    const proposal: ProductionProposal = {
      key: `${chapters.length}-${bucket.proposals.length + 1}-${fold(proposalTitle(line)).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
      title: proposalTitle(line),
      chapterTitle,
      pages: [page.index],
      characters: cleanList(field(page.text, "Personajes")),
      locations: cleanList(field(page.text, "Espacios")),
      concept: field(page.text, "Concepto"),
      shotCount: 0,
      durationSeconds: 0,
    };
    bucket.proposals.push(proposal);
    cursor.proposal = proposal;
    absorb(page);
  };
  const absorb = (page: CineScriptPage) => {
    const current = cursor.proposal;
    if (!current) return;
    if (!current.pages.includes(page.index)) current.pages.push(page.index);
    const shots = shotsOf(page.table);
    current.shotCount += shots.count;
    current.durationSeconds += shots.seconds;
    if (!current.characters.length) current.characters = cleanList(field(page.text, "Personajes"));
    if (!current.locations.length) current.locations = cleanList(field(page.text, "Espacios"));
    if (!current.concept) current.concept = field(page.text, "Concepto");
  };

  for (const page of document.pages) {
    const kind = pageKind(page);
    if (kind === "chapter") {
      const lines = page.text.split("\n").map((line) => line.trim()).filter(Boolean);
      openChapter(lines.slice(0, 2).join(" — "));
      continue;
    }
    if (kind === "proposal") {
      openProposal(page);
      continue;
    }
    if (kind === "storyboard") {
      storyboards += 1;
      if (cursor.proposal) cursor.proposal.storyboardPage = page.index;
      else issues.push(`La página ${page.index} tiene un storyboard sin propuesta.`);
      continue;
    }
    if (kind === "post") {
      post.push(page.text);
      cursor.proposal = null;
      continue;
    }
    if (cursor.proposal) absorb(page);
    else if (!chapterTitle) shared.push(page.text);
    else issues.push(`La página ${page.index} no encaja en una propuesta.`);
  }

  const proposals = chapters.flatMap((chapter) => chapter.proposals);
  const readable = document.pages.some((page) => page.text.trim() && !page.illegible);
  const withShots = proposals.filter((proposal) => proposal.shotCount > 0);
  if (readable && !withShots.length && proposals.length) issues.push("Hay propuestas, pero ninguna tiene una tabla de planos legible.");
  for (const proposal of proposals) {
    if (!proposal.storyboardPage) issues.push(`«${proposal.title}» no tiene storyboard asociado.`);
  }
  const valid = withShots.length > 0;
  return {
    valid,
    reason: valid ? undefined : readable
      ? "No he encontrado planos numerados con tiempos. Puedes pegar el guion o elegir otra lectura. No he creado una escena de relleno."
      : "No he podido leer el texto de este archivo. Puedes pegarlo. No he creado una escena de relleno.",
    chapters,
    proposals,
    sharedNotes: shared.filter((item) => item.trim()).join("\n\n"),
    postNotes: post.join("\n\n"),
    storyboardCount: storyboards,
    issues,
  };
}

export function presentNames(value: string): string {
  return value
    .replace(/desde la posici[oó]n de [^.,]{0,32}/gi, " ")
    .replace(/vist[oa]s? desde[^.]{0,48}/gi, " ")
    .replace(/desde (?:la |el )?(?:mesa|puesto) de [^.,]{0,32}/gi, " ");
}

export function proposalPages(document: CineScriptDocument, proposal: ProductionProposal): CineScriptPage[] {
  const wanted = new Set(proposal.pages);
  return document.pages.filter((page) => wanted.has(page.index)).map((page) => {
    if (!page.table) return page;
    const header = page.table[0] ?? [];
    const actionAt = 3;
    const framingAt = 2;
    const voiceAt = 4;
    const rows = page.table.slice(1).map((row) => {
      const haystack = fold(presentNames([row[actionAt], row[framingAt], row[voiceAt]].filter(Boolean).join(" ")));
      const names = proposal.characters.filter((name) => haystack.includes(fold(name)));
      return [...row, names.join(", ")];
    });
    return { ...page, table: [[...header, "Personajes"], ...rows] };
  });
}
