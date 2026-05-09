import {
  type ParagraphNode,
  type SceneNode,
  type ChapterNode,
  type ChapterChildNode,
  type BlockNode,
  type InlineNode,
  TAG_NAMES,
} from "./types.ts";

export function fnv1a(input: string): string {
  let h = 0x811c9dc5;
  const bytes = new TextEncoder().encode(input);
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i]!;
    h = Math.imul(h, 0x01000193);
    h >>>= 0;
  }
  return h.toString(16).padStart(8, "0");
}

export function structuralHash(parts: ReadonlyArray<string>): string {
  return fnv1a(parts.join("\x00"));
}

export function paragraphHash(
  separators: ReadonlyArray<string>,
  children: ReadonlyArray<InlineNode>,
): string {
  const parts: string[] = [TAG_NAMES.paragraph];
  for (let i = 0; i < children.length; i++) {
    parts.push(separators[i]!, children[i]!.hash);
  }
  parts.push(separators[children.length]!);
  return structuralHash(parts);
}

export function sceneHash(
  marker: { hash: string },
  separators: ReadonlyArray<string>,
  children: ReadonlyArray<ParagraphNode>,
): string {
  const parts: string[] = [TAG_NAMES.scene, marker.hash];
  for (let i = 0; i < children.length; i++) {
    parts.push(separators[i]!, children[i]!.hash);
  }
  parts.push(separators[children.length]!);
  return structuralHash(parts);
}

export function chapterHash(
  heading: { hash: string },
  separators: ReadonlyArray<string>,
  children: ReadonlyArray<ChapterChildNode>,
): string {
  const parts: string[] = [TAG_NAMES.chapter, heading.hash];
  for (let i = 0; i < children.length; i++) {
    parts.push(separators[i]!, children[i]!.hash);
  }
  parts.push(separators[children.length]!);
  return structuralHash(parts);
}

export function documentHash(
  separators: ReadonlyArray<string>,
  children: ReadonlyArray<BlockNode>,
): string {
  const parts: string[] = [TAG_NAMES.document];
  for (let i = 0; i < children.length; i++) {
    parts.push(separators[i]!, children[i]!.hash);
  }
  parts.push(separators[children.length]!);
  return structuralHash(parts);
}
