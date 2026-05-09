import {
  type DocumentNode,
  type ChapterNode,
  type SceneNode,
  type ParagraphNode,
  type BlockNode,
  type ChapterChildNode,
  type InlineNode,
  type QuoteStyle,
  QUOTE_PAIRS,
  TAG_NAMES,
  HASH_ATTR,
} from "./types.ts";
import {
  fnv1a,
  paragraphHash,
  sceneHash,
  chapterHash,
  documentHash,
} from "./hash.ts";

export type SerializeOptions = {
  pretty?: boolean;
  indent?: string;
};

type ResolvedOpts = { pretty: boolean; indent: string };

function escape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function unescape(s: string): string {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

export function serialize(doc: DocumentNode, opts?: SerializeOptions): string {
  const o: ResolvedOpts = {
    pretty: opts?.pretty ?? false,
    indent: opts?.indent ?? "  ",
  };
  return emitBook(doc, 0, o);
}

function emitBook(doc: DocumentNode, depth: number, o: ResolvedOpts): string {
  return emitContainer(
    TAG_NAMES.document,
    doc.hash,
    [],
    doc.separators,
    doc.children.map((c) => emitBlock(c, depth + 1, o)),
    depth,
    o,
  );
}

function emitBlock(b: BlockNode, depth: number, o: ResolvedOpts): string {
  switch (b.type) {
    case "chapter":
      return emitContainer(
        TAG_NAMES.chapter,
        b.hash,
        [emitHeading(b.heading)],
        b.separators,
        b.children.map((c) => emitBlock(c, depth + 1, o)),
        depth,
        o,
      );
    case "scene":
      return emitContainer(
        TAG_NAMES.scene,
        b.hash,
        [emitMarker(b.marker)],
        b.separators,
        b.children.map((c) => emitBlock(c, depth + 1, o)),
        depth,
        o,
      );
    case "paragraph":
      return emitContainer(
        TAG_NAMES.paragraph,
        b.hash,
        [],
        b.separators,
        b.children.map(emitInline),
        depth,
        o,
      );
  }
}

function emitInline(n: InlineNode): string {
  const tag = n.type === "narration" ? TAG_NAMES.narration : TAG_NAMES.conversation;
  return `<${tag} ${HASH_ATTR}="${n.hash}">${escape(n.raw)}</${tag}>`;
}

function emitHeading(h: { raw: string; hash: string }): string {
  return `<${TAG_NAMES.heading} ${HASH_ATTR}="${h.hash}">${escape(h.raw)}</${TAG_NAMES.heading}>`;
}

function emitMarker(m: { raw: string; hash: string }): string {
  return `<${TAG_NAMES.marker} ${HASH_ATTR}="${m.hash}">${escape(m.raw)}</${TAG_NAMES.marker}>`;
}

function emitSepTag(content: string): string {
  return `<${TAG_NAMES.separator}>${escape(content)}</${TAG_NAMES.separator}>`;
}

function emitContainer(
  tag: string,
  hash: string,
  prefixItems: string[],
  separators: ReadonlyArray<string>,
  bodyItems: ReadonlyArray<string>,
  depth: number,
  o: ResolvedOpts,
): string {
  const items: string[] = [...prefixItems];
  for (let i = 0; i < bodyItems.length; i++) {
    items.push(emitSepTag(separators[i]!));
    items.push(bodyItems[i]!);
  }
  items.push(emitSepTag(separators[bodyItems.length]!));
  let out = `<${tag} ${HASH_ATTR}="${hash}">`;
  if (o.pretty && items.length > 0) {
    const childIndent = o.indent.repeat(depth + 1);
    const closeIndent = o.indent.repeat(depth);
    for (const item of items) out += "\n" + childIndent + item;
    out += "\n" + closeIndent;
  } else {
    for (const item of items) out += item;
  }
  out += `</${tag}>`;
  return out;
}

type Token =
  | { kind: "open"; name: string; attrs: Record<string, string> }
  | { kind: "close"; name: string }
  | { kind: "text"; value: string };

const ATTR_RE = /(\w+)="([^"]*)"/g;

function parseOpenInner(inner: string): { name: string; attrs: Record<string, string> } {
  const trimmed = inner.trim();
  const sp = trimmed.search(/\s/);
  if (sp === -1) return { name: trimmed, attrs: {} };
  const name = trimmed.slice(0, sp);
  const rest = trimmed.slice(sp + 1);
  const attrs: Record<string, string> = {};
  ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR_RE.exec(rest)) !== null) {
    attrs[m[1]!] = m[2]!;
  }
  return { name, attrs };
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    if (input[i] === "<") {
      const end = input.indexOf(">", i);
      if (end === -1) throw new Error("palimpsest: unterminated tag");
      const inner = input.slice(i + 1, end);
      if (inner.startsWith("/")) {
        tokens.push({ kind: "close", name: inner.slice(1).trim() });
      } else {
        const parsed = parseOpenInner(inner);
        tokens.push({ kind: "open", name: parsed.name, attrs: parsed.attrs });
      }
      i = end + 1;
    } else {
      const next = input.indexOf("<", i);
      const j = next === -1 ? input.length : next;
      tokens.push({ kind: "text", value: unescape(input.slice(i, j)) });
      i = j;
    }
  }
  return tokens;
}

const WHITESPACE_ONLY_RE = /^\s*$/;

class Parser {
  private pos = 0;
  constructor(private tokens: Token[]) {}

  private peek(): Token | null {
    return this.tokens[this.pos] ?? null;
  }

  private skipStructuralWhitespace(): void {
    while (this.pos < this.tokens.length) {
      const t = this.tokens[this.pos]!;
      if (t.kind !== "text") return;
      if (!WHITESPACE_ONLY_RE.test(t.value)) return;
      this.pos++;
    }
  }

  private expectOpen(name: string): Record<string, string> {
    this.skipStructuralWhitespace();
    const t = this.peek();
    if (!t || t.kind !== "open" || t.name !== name) {
      throw new Error(`palimpsest: expected <${name}>`);
    }
    this.pos++;
    return t.attrs;
  }

  private expectClose(name: string): void {
    this.skipStructuralWhitespace();
    const t = this.peek();
    if (!t || t.kind !== "close" || t.name !== name) {
      throw new Error(`palimpsest: expected </${name}>`);
    }
    this.pos++;
  }

  private readText(): string {
    const t = this.peek();
    if (t && t.kind === "text") {
      this.pos++;
      return t.value;
    }
    return "";
  }

  private peekStructural(): Token | null {
    this.skipStructuralWhitespace();
    return this.peek();
  }

  parseDocument(): DocumentNode {
    this.expectOpen(TAG_NAMES.document);
    const sep0 = this.parseSep();
    const children: BlockNode[] = [];
    const separators: string[] = [sep0];
    while (true) {
      const t = this.peekStructural();
      if (!t || (t.kind === "close" && t.name === TAG_NAMES.document)) break;
      children.push(this.parseBlock());
      separators.push(this.parseSep());
    }
    this.expectClose(TAG_NAMES.document);
    return {
      type: "document",
      children,
      separators,
      hash: documentHash(separators, children),
    };
  }

  private parseSep(): string {
    this.expectOpen(TAG_NAMES.separator);
    const text = this.readText();
    this.expectClose(TAG_NAMES.separator);
    return text;
  }

  private parseBlock(): BlockNode {
    const t = this.peekStructural();
    if (!t || t.kind !== "open") {
      throw new Error("palimpsest: expected block element");
    }
    switch (t.name) {
      case TAG_NAMES.chapter:
        return this.parseChapter();
      case TAG_NAMES.scene:
        return this.parseScene();
      case TAG_NAMES.paragraph:
        return this.parseParagraph();
      default:
        throw new Error(`palimpsest: unknown element <${t.name}>`);
    }
  }

  private parseChapter(): ChapterNode {
    this.expectOpen(TAG_NAMES.chapter);
    this.expectOpen(TAG_NAMES.heading);
    const headingRaw = this.readText();
    this.expectClose(TAG_NAMES.heading);
    const m = headingRaw.match(/^#\s+([\s\S]*?)\s*$/);
    const title = m ? m[1]! : headingRaw.trim();
    const heading = { raw: headingRaw, title, hash: fnv1a(headingRaw) };
    const sep0 = this.parseSep();
    const children: ChapterChildNode[] = [];
    const separators: string[] = [sep0];
    while (true) {
      const t = this.peekStructural();
      if (t && t.kind === "close" && t.name === TAG_NAMES.chapter) break;
      const block = this.parseBlock();
      if (block.type === "chapter") {
        throw new Error("palimpsest: chapter cannot contain chapter");
      }
      children.push(block);
      separators.push(this.parseSep());
    }
    this.expectClose(TAG_NAMES.chapter);
    return {
      type: "chapter",
      heading,
      children,
      separators,
      hash: chapterHash(heading, separators, children),
    };
  }

  private parseScene(): SceneNode {
    this.expectOpen(TAG_NAMES.scene);
    this.expectOpen(TAG_NAMES.marker);
    const markerRaw = this.readText();
    this.expectClose(TAG_NAMES.marker);
    const marker = { raw: markerRaw, hash: fnv1a(markerRaw) };
    const sep0 = this.parseSep();
    const children: ParagraphNode[] = [];
    const separators: string[] = [sep0];
    while (true) {
      const t = this.peekStructural();
      if (t && t.kind === "close" && t.name === TAG_NAMES.scene) break;
      children.push(this.parseParagraph());
      separators.push(this.parseSep());
    }
    this.expectClose(TAG_NAMES.scene);
    return {
      type: "scene",
      marker,
      children,
      separators,
      hash: sceneHash(marker, separators, children),
    };
  }

  private parseParagraph(): ParagraphNode {
    this.expectOpen(TAG_NAMES.paragraph);
    const sep0 = this.parseSep();
    const children: InlineNode[] = [];
    const separators: string[] = [sep0];
    while (true) {
      const t = this.peekStructural();
      if (t && t.kind === "close" && t.name === TAG_NAMES.paragraph) break;
      children.push(this.parseInline());
      separators.push(this.parseSep());
    }
    this.expectClose(TAG_NAMES.paragraph);
    return {
      type: "paragraph",
      children,
      separators,
      hash: paragraphHash(separators, children),
    };
  }

  private parseInline(): InlineNode {
    const t = this.peekStructural();
    if (!t || t.kind !== "open") {
      throw new Error("palimpsest: expected inline element");
    }
    if (t.name === TAG_NAMES.narration) {
      this.expectOpen(TAG_NAMES.narration);
      const raw = this.readText();
      this.expectClose(TAG_NAMES.narration);
      return { type: "narration", raw, hash: fnv1a(raw) };
    }
    if (t.name === TAG_NAMES.conversation) {
      this.expectOpen(TAG_NAMES.conversation);
      const raw = this.readText();
      this.expectClose(TAG_NAMES.conversation);
      const quote: QuoteStyle =
        raw.length > 0 && raw[0] === QUOTE_PAIRS.corner.open ? "corner" : "double";
      const value = raw.length >= 2 ? raw.slice(1, -1) : "";
      return { type: "conversation", raw, value, quote, hash: fnv1a(raw) };
    }
    throw new Error(`palimpsest: unknown inline <${t.name}>`);
  }
}

export function deserialize(html: string): DocumentNode {
  const tokens = tokenize(html);
  return new Parser(tokens).parseDocument();
}
