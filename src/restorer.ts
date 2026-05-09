import {
  type DocumentNode,
  type ChapterNode,
  type SceneNode,
  type ParagraphNode,
  type BlockNode,
  type InlineNode,
} from "./types.ts";

export function restore(doc: DocumentNode): string {
  return restoreContainer(doc.separators, doc.children.map(restoreBlock));
}

export function nodeRaw(node: BlockNode | InlineNode): string {
  switch (node.type) {
    case "chapter":
      return restoreChapter(node);
    case "scene":
      return restoreScene(node);
    case "paragraph":
      return restoreParagraph(node);
    case "narration":
    case "conversation":
      return node.raw;
  }
}

function restoreBlock(b: BlockNode): string {
  switch (b.type) {
    case "chapter":
      return restoreChapter(b);
    case "scene":
      return restoreScene(b);
    case "paragraph":
      return restoreParagraph(b);
  }
}

function restoreChapter(c: ChapterNode): string {
  return c.heading.raw + restoreContainer(c.separators, c.children.map(restoreBlock));
}

function restoreScene(s: SceneNode): string {
  return s.marker.raw + restoreContainer(s.separators, s.children.map(restoreBlock));
}

function restoreParagraph(p: ParagraphNode): string {
  let out = p.separators[0]!;
  for (let i = 0; i < p.children.length; i++) {
    out += p.children[i]!.raw + p.separators[i + 1]!;
  }
  return out;
}

function restoreContainer(separators: string[], childTexts: string[]): string {
  let out = separators[0]!;
  for (let i = 0; i < childTexts.length; i++) {
    out += childTexts[i]! + separators[i + 1]!;
  }
  return out;
}
