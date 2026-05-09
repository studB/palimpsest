import {
  type DocumentNode,
  type ChapterNode,
  type SceneNode,
  type ParagraphNode,
  type BlockNode,
  type InlineNode,
} from "./types.ts";
import { nodeRaw } from "./restorer.ts";

export type DiffPath = string[];

export type ChangeKind = "added" | "removed" | "modified";

export type Change =
  | { kind: "added"; path: DiffPath; nodeType: string; raw: string }
  | { kind: "removed"; path: DiffPath; nodeType: string; raw: string }
  | {
      kind: "modified";
      path: DiffPath;
      nodeType: string;
      before: string;
      after: string;
    };

export function diff(oldDoc: DocumentNode, newDoc: DocumentNode): Change[] {
  const out: Change[] = [];
  if (oldDoc.hash === newDoc.hash) return out;
  diffChildren([], oldDoc.children, newDoc.children, out);
  return out;
}

type AnyChild = BlockNode | InlineNode;

type Op =
  | { kind: "match"; oldIdx: number; newIdx: number }
  | { kind: "old"; oldIdx: number }
  | { kind: "new"; newIdx: number };

function lcsAlign(oldHash: string[], newHash: string[]): Op[] {
  const m = oldHash.length;
  const n = newHash.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (oldHash[i - 1] === newHash[j - 1]) {
        dp[i]![j] = dp[i - 1]![j - 1]! + 1;
      } else {
        dp[i]![j] = Math.max(dp[i - 1]![j]!, dp[i]![j - 1]!);
      }
    }
  }
  const ops: Op[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldHash[i - 1] === newHash[j - 1]) {
      ops.unshift({ kind: "match", oldIdx: i - 1, newIdx: j - 1 });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i]![j - 1]! >= dp[i - 1]![j]!)) {
      ops.unshift({ kind: "new", newIdx: j - 1 });
      j--;
    } else {
      ops.unshift({ kind: "old", oldIdx: i - 1 });
      i--;
    }
  }
  return ops;
}

function diffChildren(
  parentPath: DiffPath,
  oldChildren: ReadonlyArray<AnyChild>,
  newChildren: ReadonlyArray<AnyChild>,
  out: Change[],
): void {
  const oldHash = oldChildren.map((c) => c.hash);
  const newHash = newChildren.map((c) => c.hash);
  const ops = lcsAlign(oldHash, newHash);
  let p = 0;
  while (p < ops.length) {
    const op = ops[p]!;
    if (op.kind === "match") {
      p++;
      continue;
    }
    const oldGroup: number[] = [];
    const newGroup: number[] = [];
    while (p < ops.length && ops[p]!.kind !== "match") {
      const o = ops[p]!;
      if (o.kind === "old") oldGroup.push(o.oldIdx);
      else if (o.kind === "new") newGroup.push(o.newIdx);
      p++;
    }
    const matchedNew = new Set<number>();
    const matchedOld = new Set<number>();
    for (const oldIdx of oldGroup) {
      for (const newIdx of newGroup) {
        if (matchedNew.has(newIdx)) continue;
        if (oldChildren[oldIdx]!.type === newChildren[newIdx]!.type) {
          matchedOld.add(oldIdx);
          matchedNew.add(newIdx);
          emitModified(
            parentPath,
            oldChildren[oldIdx]!,
            newChildren[newIdx]!,
            newIdx,
            out,
          );
          break;
        }
      }
    }
    for (const oldIdx of oldGroup) {
      if (matchedOld.has(oldIdx)) continue;
      const node = oldChildren[oldIdx]!;
      out.push({
        kind: "removed",
        path: [...parentPath, segment(node.type, oldIdx)],
        nodeType: node.type,
        raw: nodeRaw(node),
      });
    }
    for (const newIdx of newGroup) {
      if (matchedNew.has(newIdx)) continue;
      const node = newChildren[newIdx]!;
      out.push({
        kind: "added",
        path: [...parentPath, segment(node.type, newIdx)],
        nodeType: node.type,
        raw: nodeRaw(node),
      });
    }
  }
}

function emitModified(
  parentPath: DiffPath,
  oldNode: AnyChild,
  newNode: AnyChild,
  pairIdx: number,
  out: Change[],
): void {
  if (oldNode.hash === newNode.hash) return;
  const childPath = [...parentPath, segment(oldNode.type, pairIdx)];
  const before = out.length;
  switch (oldNode.type) {
    case "chapter": {
      const newC = newNode as ChapterNode;
      if (oldNode.heading.hash !== newC.heading.hash) {
        out.push({
          kind: "modified",
          path: [...childPath, "heading"],
          nodeType: "heading",
          before: oldNode.heading.raw,
          after: newC.heading.raw,
        });
      }
      diffChildren(childPath, oldNode.children, newC.children, out);
      break;
    }
    case "scene": {
      const newS = newNode as SceneNode;
      if (oldNode.marker.hash !== newS.marker.hash) {
        out.push({
          kind: "modified",
          path: [...childPath, "marker"],
          nodeType: "marker",
          before: oldNode.marker.raw,
          after: newS.marker.raw,
        });
      }
      diffChildren(childPath, oldNode.children, newS.children, out);
      break;
    }
    case "paragraph": {
      const newP = newNode as ParagraphNode;
      diffChildren(childPath, oldNode.children, newP.children, out);
      break;
    }
    case "narration":
    case "conversation": {
      const newL = newNode as InlineNode;
      out.push({
        kind: "modified",
        path: childPath,
        nodeType: oldNode.type,
        before: oldNode.raw,
        after: newL.raw,
      });
      return;
    }
  }
  if (out.length === before) {
    out.push({
      kind: "modified",
      path: childPath,
      nodeType: oldNode.type,
      before: nodeRaw(oldNode),
      after: nodeRaw(newNode),
    });
  }
}

function segment(type: string, idx: number): string {
  return `${type}[${idx}]`;
}
