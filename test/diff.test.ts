import { test, expect, describe } from "bun:test";
import { parse } from "../src/parser.ts";
import { diff } from "../src/diff.ts";
import { format } from "../src/formatter.ts";

describe("diff", () => {
  test("identical → no changes", () => {
    const a = parse("문단 1.\n\n문단 2.\n");
    const b = parse("문단 1.\n\n문단 2.\n");
    expect(diff(a, b)).toEqual([]);
  });

  test("paragraph added", () => {
    const a = parse("문단 1.\n\n문단 2.\n");
    const b = parse("문단 1.\n\n문단 2.\n\n문단 3.\n");
    const changes = diff(a, b);
    expect(changes.length).toBe(1);
    expect(changes[0]!.kind).toBe("added");
    expect(changes[0]!.nodeType).toBe("paragraph");
  });

  test("paragraph removed", () => {
    const a = parse("문단 1.\n\n문단 2.\n\n문단 3.\n");
    const b = parse("문단 1.\n\n문단 3.\n");
    const changes = diff(a, b);
    expect(changes.length).toBe(1);
    expect(changes[0]!.kind).toBe("removed");
    expect(changes[0]!.nodeType).toBe("paragraph");
  });

  test("narration modified", () => {
    const a = parse("안녕하세요.\n");
    const b = parse("안녕하십니까.\n");
    const changes = diff(a, b);
    expect(changes.length).toBe(1);
    const c = changes[0]!;
    expect(c.kind).toBe("modified");
    expect(c.nodeType).toBe("narration");
    if (c.kind === "modified") {
      expect(c.before).toBe("안녕하세요.");
      expect(c.after).toBe("안녕하십니까.");
    }
  });

  test("conversation modified", () => {
    const a = parse("그가 「가자」 라고 말했다.\n");
    const b = parse("그가 「멈춰」 라고 말했다.\n");
    const changes = diff(a, b);
    expect(changes.length).toBe(1);
    const c = changes[0]!;
    expect(c.nodeType).toBe("conversation");
    if (c.kind === "modified") {
      expect(c.before).toBe("「가자」");
      expect(c.after).toBe("「멈춰」");
    }
  });

  test("chapter heading modified", () => {
    const a = parse("# 제1장: 시작\n\n본문.\n");
    const b = parse("# 제1장: 다른 제목\n\n본문.\n");
    const changes = diff(a, b);
    expect(changes.length).toBe(1);
    expect(changes[0]!.nodeType).toBe("heading");
    expect(changes[0]!.path).toContain("heading");
  });

  test("path includes nested indices", () => {
    const a = parse("# 제1장\n\n첫.\n\n둘.\n");
    const b = parse("# 제1장\n\n첫.\n\n수정된 둘.\n");
    const changes = diff(a, b);
    expect(changes.length).toBe(1);
    const c = changes[0]!;
    expect(c.path[0]).toBe("chapter[0]");
    expect(c.path[1]).toBe("paragraph[1]");
    expect(c.path[2]).toBe("narration[0]");
  });

  test("multiple changes", () => {
    const a = parse("문단 A.\n\n문단 B.\n\n문단 C.\n");
    const b = parse("문단 A.\n\n변경된 B.\n\n문단 D.\n");
    const changes = diff(a, b);
    // B modified (narration), C removed and D added (or both are modifications).
    // With LCS by content: A matches. B and C both removed, 변경된 B and 문단 D both added.
    // Pairing: B↔변경된 B (paragraph type), C↔문단 D (paragraph type).
    // So 2 modifications.
    expect(changes.length).toBe(2);
    for (const c of changes) {
      expect(c.kind).toBe("modified");
    }
  });
});

describe("formatter", () => {
  test("no changes shows summary", () => {
    const a = parse("문단.\n");
    const b = parse("문단.\n");
    const out = format(diff(a, b));
    expect(out).toContain("no changes");
  });

  test("modified narration formatted with - and +", () => {
    const a = parse("이전.\n");
    const b = parse("이후.\n");
    const out = format(diff(a, b));
    expect(out).toContain("- 이전.");
    expect(out).toContain("+ 이후.");
    expect(out).toContain("@@");
    expect(out).toContain("---");
    expect(out).toContain("narration:");
  });

  test("added paragraph shows + prefix", () => {
    const a = parse("문단 A.\n");
    const b = parse("문단 A.\n\n문단 B.\n");
    const out = format(diff(a, b));
    expect(out).toContain("(added)");
    expect(out).toContain("+ 문단 B.");
  });

  test("removed paragraph shows - prefix", () => {
    const a = parse("문단 A.\n\n문단 B.\n");
    const b = parse("문단 A.\n");
    const out = format(diff(a, b));
    expect(out).toContain("(removed)");
    expect(out).toContain("- 문단 B.");
  });

  test("summary tallies modifications", () => {
    const a = parse("문단 A.\n\n문단 B.\n");
    const b = parse("수정 A.\n\n수정 B.\n");
    const out = format(diff(a, b));
    expect(out).toContain("narration:");
    expect(out).toContain("~2");
    expect(out).toContain("total: 2");
  });
});
