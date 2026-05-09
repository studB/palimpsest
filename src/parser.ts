import {
  type DocumentNode,
  type ChapterNode,
  type SceneNode,
  type ParagraphNode,
  type ConversationNode,
  type NarrationNode,
  type InlineNode,
  type ChapterChildNode,
  type BlockNode,
  type QuoteStyle,
  QUOTE_PAIRS,
} from "./types.ts";
import {
  fnv1a,
  paragraphHash,
  sceneHash,
  chapterHash,
  documentHash,
} from "./hash.ts";

type LineKind = "text" | "blank" | "chapter" | "scene";

type Line = {
  content: string;
  newline: string;
  full: string;
  kind: LineKind;
};

const CHAPTER_RE = /^#\s+\S/;
const SCENE_RE = /^[*\-=]{3,}\s*$/;
const BLANK_RE = /^\s*$/;
const CHAPTER_TITLE_RE = /^#\s+(.*)$/;

function classifyLine(content: string): LineKind {
  if (BLANK_RE.test(content)) return "blank";
  if (CHAPTER_RE.test(content)) return "chapter";
  if (SCENE_RE.test(content)) return "scene";
  return "text";
}

function tokenizeLines(text: string): Line[] {
  const lines: Line[] = [];
  if (text.length === 0) return lines;
  let i = 0;
  while (i < text.length) {
    const nl = text.indexOf("\n", i);
    if (nl === -1) {
      const content = text.slice(i);
      lines.push({ content, newline: "", full: content, kind: classifyLine(content) });
      break;
    }
    const content = text.slice(i, nl);
    const newline = "\n";
    lines.push({ content, newline, full: content + newline, kind: classifyLine(content) });
    i = nl + 1;
  }
  return lines;
}

function extractChapterTitle(content: string): string {
  const m = content.match(CHAPTER_TITLE_RE);
  return m ? m[1]!.trim() : content;
}

function matchQuoteOpen(text: string, i: number): QuoteStyle | null {
  const ch = text[i];
  if (ch === QUOTE_PAIRS.corner.open) return "corner";
  if (ch === QUOTE_PAIRS.double.open) return "double";
  return null;
}

function findQuoteClose(text: string, start: number, style: QuoteStyle): number {
  const close = QUOTE_PAIRS[style].close;
  for (let i = start; i < text.length; i++) {
    if (text[i] === close) return i;
  }
  return -1;
}

function makeNarration(raw: string): NarrationNode {
  return { type: "narration", raw, hash: fnv1a(raw) };
}

function makeConversation(raw: string, quote: QuoteStyle): ConversationNode {
  const value = raw.length >= 2 ? raw.slice(1, -1) : "";
  return { type: "conversation", raw, value, quote, hash: fnv1a(raw) };
}

export function parseParagraph(raw: string): ParagraphNode {
  const children: InlineNode[] = [];
  const separators: string[] = [];
  if (raw.length === 0) {
    separators.push("");
    return { type: "paragraph", children, separators, hash: paragraphHash(separators, children) };
  }
  type Region =
    | { kind: "narration"; start: number; end: number }
    | { kind: "conversation"; start: number; end: number; quote: QuoteStyle };
  const regions: Region[] = [];
  let narrStart = 0;
  let i = 0;
  while (i < raw.length) {
    const style = matchQuoteOpen(raw, i);
    if (style) {
      const closeIdx = findQuoteClose(raw, i + 1, style);
      if (closeIdx !== -1) {
        if (i > narrStart) regions.push({ kind: "narration", start: narrStart, end: i });
        regions.push({ kind: "conversation", start: i, end: closeIdx + 1, quote: style });
        narrStart = closeIdx + 1;
        i = closeIdx + 1;
        continue;
      }
    }
    i++;
  }
  if (raw.length > narrStart) regions.push({ kind: "narration", start: narrStart, end: raw.length });

  let pendingSep = "";
  for (const r of regions) {
    if (r.kind === "narration") {
      const text = raw.slice(r.start, r.end);
      const trimStart = text.search(/\S/);
      if (trimStart === -1) {
        pendingSep += text;
      } else {
        const tail = text.slice(trimStart);
        const tailTrimEnd = tail.search(/\s+$/);
        const content = tailTrimEnd === -1 ? tail : tail.slice(0, tailTrimEnd);
        const trailing = tailTrimEnd === -1 ? "" : tail.slice(tailTrimEnd);
        const leading = text.slice(0, trimStart);
        separators.push(pendingSep + leading);
        children.push(makeNarration(content));
        pendingSep = trailing;
      }
    } else {
      const text = raw.slice(r.start, r.end);
      separators.push(pendingSep);
      children.push(makeConversation(text, r.quote));
      pendingSep = "";
    }
  }
  separators.push(pendingSep);
  return { type: "paragraph", children, separators, hash: paragraphHash(separators, children) };
}

function parseParagraphsRegion(
  lines: Line[],
  startIdx: number,
  endIdx: number,
): { children: ParagraphNode[]; separators: string[] } {
  const children: ParagraphNode[] = [];
  const separators: string[] = [];
  let pendingSep = "";
  let i = startIdx;
  while (i < endIdx) {
    const line = lines[i]!;
    if (line.kind !== "text") {
      pendingSep += line.full;
      i++;
      continue;
    }
    const paraStart = i;
    while (i < endIdx && lines[i]!.kind === "text") i++;
    const paraEnd = i;
    let paraRaw = "";
    for (let j = paraStart; j < paraEnd - 1; j++) paraRaw += lines[j]!.full;
    paraRaw += lines[paraEnd - 1]!.content;
    children.push(parseParagraph(paraRaw));
    separators.push(pendingSep);
    pendingSep = lines[paraEnd - 1]!.newline;
  }
  separators.push(pendingSep);
  return { children, separators };
}

function parseBlockRegion(
  lines: Line[],
  startIdx: number,
  endIdx: number,
): { children: ChapterChildNode[]; separators: string[] } {
  const sceneIndices: number[] = [];
  for (let i = startIdx; i < endIdx; i++) {
    if (lines[i]!.kind === "scene") sceneIndices.push(i);
  }
  if (sceneIndices.length === 0) {
    return parseParagraphsRegion(lines, startIdx, endIdx);
  }
  const children: ChapterChildNode[] = [];
  const separators: string[] = [];
  const firstScene = sceneIndices[0]!;
  if (firstScene > startIdx) {
    const sub = parseParagraphsRegion(lines, startIdx, firstScene);
    separators.push(sub.separators[0]!);
    for (let k = 0; k < sub.children.length; k++) {
      children.push(sub.children[k]!);
      separators.push(sub.separators[k + 1]!);
    }
  } else {
    separators.push("");
  }
  for (let s = 0; s < sceneIndices.length; s++) {
    const markerIdx = sceneIndices[s]!;
    const nextIdx = s + 1 < sceneIndices.length ? sceneIndices[s + 1]! : endIdx;
    const marker = lines[markerIdx]!;
    const sub = parseParagraphsRegion(lines, markerIdx + 1, nextIdx);
    const markerData = { raw: marker.full, hash: fnv1a(marker.full) };
    const scene: SceneNode = {
      type: "scene",
      marker: markerData,
      children: sub.children,
      separators: sub.separators,
      hash: sceneHash(markerData, sub.separators, sub.children),
    };
    children.push(scene);
    separators.push("");
  }
  return { children, separators };
}

export function parse(text: string): DocumentNode {
  const lines = tokenizeLines(text);
  const chapterIndices: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]!.kind === "chapter") chapterIndices.push(i);
  }
  if (chapterIndices.length === 0) {
    const sub = parseBlockRegion(lines, 0, lines.length);
    return {
      type: "document",
      children: sub.children,
      separators: sub.separators,
      hash: documentHash(sub.separators, sub.children),
    };
  }
  const docChildren: BlockNode[] = [];
  const docSeparators: string[] = [];
  const firstChapter = chapterIndices[0]!;
  if (firstChapter > 0) {
    const sub = parseBlockRegion(lines, 0, firstChapter);
    docSeparators.push(sub.separators[0]!);
    for (let k = 0; k < sub.children.length; k++) {
      docChildren.push(sub.children[k]!);
      docSeparators.push(sub.separators[k + 1]!);
    }
  } else {
    docSeparators.push("");
  }
  for (let c = 0; c < chapterIndices.length; c++) {
    const headingIdx = chapterIndices[c]!;
    const nextIdx = c + 1 < chapterIndices.length ? chapterIndices[c + 1]! : lines.length;
    const heading = lines[headingIdx]!;
    const sub = parseBlockRegion(lines, headingIdx + 1, nextIdx);
    const headingData = {
      raw: heading.full,
      title: extractChapterTitle(heading.content),
      hash: fnv1a(heading.full),
    };
    const chapter: ChapterNode = {
      type: "chapter",
      heading: headingData,
      children: sub.children,
      separators: sub.separators,
      hash: chapterHash(headingData, sub.separators, sub.children),
    };
    docChildren.push(chapter);
    docSeparators.push("");
  }
  return {
    type: "document",
    children: docChildren,
    separators: docSeparators,
    hash: documentHash(docSeparators, docChildren),
  };
}
