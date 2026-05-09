export type QuoteStyle = "corner" | "double";

export type DocumentNode = {
  type: "document";
  hash: string;
  children: BlockNode[];
  separators: string[];
};

export type ChapterNode = {
  type: "chapter";
  hash: string;
  heading: { raw: string; title: string; hash: string };
  children: ChapterChildNode[];
  separators: string[];
};

export type SceneNode = {
  type: "scene";
  hash: string;
  marker: { raw: string; hash: string };
  children: ParagraphNode[];
  separators: string[];
};

export type ParagraphNode = {
  type: "paragraph";
  hash: string;
  children: InlineNode[];
  separators: string[];
};

export type ConversationNode = {
  type: "conversation";
  hash: string;
  raw: string;
  value: string;
  quote: QuoteStyle;
};

export type NarrationNode = {
  type: "narration";
  hash: string;
  raw: string;
};

export type BlockNode = ChapterNode | SceneNode | ParagraphNode;
export type ChapterChildNode = SceneNode | ParagraphNode;
export type InlineNode = ConversationNode | NarrationNode;
export type Node =
  | DocumentNode
  | ChapterNode
  | SceneNode
  | ParagraphNode
  | ConversationNode
  | NarrationNode;

export const QUOTE_PAIRS: Record<QuoteStyle, { open: string; close: string }> = {
  corner: { open: "「", close: "」" },
  double: { open: '"', close: '"' },
};

export const TAG_NAMES = {
  document: "book",
  chapter: "ch",
  scene: "sc",
  paragraph: "p",
  narration: "n",
  conversation: "d",
  heading: "h",
  marker: "m",
  separator: "s",
} as const;

export const HASH_ATTR = "x";
