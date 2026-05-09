import { type Change } from "./diff.ts";

export function format(changes: ReadonlyArray<Change>): string {
  if (changes.length === 0) {
    return "no changes\n---\n0 changes\n";
  }
  let out = "";
  for (const c of changes) {
    const pathStr = c.path.join("/");
    if (c.kind === "added") {
      out += `@@ ${pathStr} (added) @@\n`;
      out += renderLines("+", c.raw);
    } else if (c.kind === "removed") {
      out += `@@ ${pathStr} (removed) @@\n`;
      out += renderLines("-", c.raw);
    } else {
      out += `@@ ${pathStr} @@\n`;
      out += renderLines("-", c.before);
      out += renderLines("+", c.after);
    }
    out += "\n";
  }
  out += "---\n";
  out += summary(changes);
  return out;
}

function renderLines(prefix: string, raw: string): string {
  if (raw === "") return `${prefix} \n`;
  const lines = raw.split("\n");
  let out = "";
  for (let i = 0; i < lines.length; i++) {
    const isLast = i === lines.length - 1;
    if (isLast && lines[i] === "") continue;
    out += `${prefix} ${lines[i]}\n`;
  }
  return out;
}

function summary(changes: ReadonlyArray<Change>): string {
  const stats = new Map<string, { added: number; removed: number; modified: number }>();
  for (const c of changes) {
    const k = c.nodeType;
    let s = stats.get(k);
    if (!s) {
      s = { added: 0, removed: 0, modified: 0 };
      stats.set(k, s);
    }
    s[c.kind]++;
  }
  const order = ["chapter", "scene", "paragraph", "narration", "conversation", "heading", "marker"];
  const lines: string[] = [];
  const remaining = new Set(stats.keys());
  for (const t of order) {
    if (!stats.has(t)) continue;
    remaining.delete(t);
    lines.push(formatStatLine(t, stats.get(t)!));
  }
  for (const t of remaining) {
    lines.push(formatStatLine(t, stats.get(t)!));
  }
  const total = changes.length;
  lines.push(`total: ${total} change${total === 1 ? "" : "s"}`);
  return lines.join("\n") + "\n";
}

function formatStatLine(
  type: string,
  s: { added: number; removed: number; modified: number },
): string {
  const parts: string[] = [];
  if (s.added) parts.push(`+${s.added}`);
  if (s.removed) parts.push(`-${s.removed}`);
  if (s.modified) parts.push(`~${s.modified}`);
  return `${type}: ${parts.join(" ")}`;
}
