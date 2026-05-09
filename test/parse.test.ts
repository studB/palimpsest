import { test, expect, describe } from "bun:test";
import { parse } from "../src/parser.ts";

describe("paragraph parsing", () => {
  test("single narration", () => {
    const ast = parse("안녕하세요.");
    expect(ast.children.length).toBe(1);
    const p = ast.children[0]!;
    expect(p.type).toBe("paragraph");
    if (p.type !== "paragraph") return;
    expect(p.children.length).toBe(1);
    expect(p.children[0]!.type).toBe("narration");
    expect(p.children[0]!.raw).toBe("안녕하세요.");
  });

  test("conversation (corner quote)", () => {
    const ast = parse("앞「대화」뒤");
    const p = ast.children[0];
    if (!p || p.type !== "paragraph") throw new Error("expected paragraph");
    expect(p.children.length).toBe(3);
    expect(p.children[0]!.type).toBe("narration");
    expect(p.children[1]!.type).toBe("conversation");
    if (p.children[1]!.type === "conversation") {
      expect(p.children[1]!.value).toBe("대화");
      expect(p.children[1]!.quote).toBe("corner");
      expect(p.children[1]!.raw).toBe("「대화」");
    }
    expect(p.children[2]!.type).toBe("narration");
  });

  test("conversation (double quote)", () => {
    const ast = parse('앞 "대화" 뒤');
    const p = ast.children[0];
    if (!p || p.type !== "paragraph") throw new Error();
    const c = p.children[1];
    if (!c || c.type !== "conversation") throw new Error();
    expect(c.value).toBe("대화");
    expect(c.quote).toBe("double");
  });

  test("starts with conversation", () => {
    const ast = parse("「안녕」 그가 말했다.");
    const p = ast.children[0];
    if (!p || p.type !== "paragraph") throw new Error();
    expect(p.children[0]!.type).toBe("conversation");
    expect(p.children[1]!.type).toBe("narration");
  });

  test("unmatched quote becomes narration", () => {
    const ast = parse("말이 끝나지 않은 「예시");
    const p = ast.children[0];
    if (!p || p.type !== "paragraph") throw new Error();
    expect(p.children.length).toBe(1);
    expect(p.children[0]!.type).toBe("narration");
  });
});

describe("structure parsing", () => {
  test("blank lines split paragraphs", () => {
    const ast = parse("문단 1.\n\n문단 2.\n");
    expect(ast.children.length).toBe(2);
    expect(ast.children[0]!.type).toBe("paragraph");
    expect(ast.children[1]!.type).toBe("paragraph");
  });

  test("chapter heading creates chapter", () => {
    const ast = parse("# 제1장\n\n본문.\n");
    expect(ast.children.length).toBe(1);
    const ch = ast.children[0];
    if (!ch || ch.type !== "chapter") throw new Error();
    expect(ch.heading.title).toBe("제1장");
    expect(ch.children.length).toBe(1);
    expect(ch.children[0]!.type).toBe("paragraph");
  });

  test("scene break creates scene", () => {
    const ast = parse("문단 1.\n\n***\n\n문단 2.\n");
    expect(ast.children.length).toBe(2);
    expect(ast.children[0]!.type).toBe("paragraph");
    expect(ast.children[1]!.type).toBe("scene");
  });

  test("chapter contains scenes", () => {
    const ast = parse("# 제1장\n\n도입.\n\n***\n\n전개.\n");
    const ch = ast.children[0];
    if (!ch || ch.type !== "chapter") throw new Error();
    expect(ch.children[0]!.type).toBe("paragraph");
    expect(ch.children[1]!.type).toBe("scene");
  });

  test("multi-line paragraph kept as single paragraph", () => {
    const ast = parse("줄 하나\n줄 둘\n\n다음 문단.\n");
    expect(ast.children.length).toBe(2);
    const p = ast.children[0];
    if (!p || p.type !== "paragraph") throw new Error();
    expect(p.children.length).toBe(1);
    expect(p.children[0]!.raw).toBe("줄 하나\n줄 둘");
  });

  test("empty input", () => {
    const ast = parse("");
    expect(ast.children.length).toBe(0);
    expect(ast.separators).toEqual([""]);
  });
});

describe("paragraph separators (whitespace handling)", () => {
  test("whitespace between conversations becomes separator, not narration", () => {
    const ast = parse('"가나다"\n  "라마바"\n');
    const p = ast.children[0];
    if (!p || p.type !== "paragraph") throw new Error();
    expect(p.children.length).toBe(2);
    expect(p.children[0]!.type).toBe("conversation");
    expect(p.children[1]!.type).toBe("conversation");
    expect(p.separators).toEqual(["", "\n  ", ""]);
  });

  test("leading whitespace before first child is in separator", () => {
    const ast = parse(" 그가 말했다.\n");
    const p = ast.children[0];
    if (!p || p.type !== "paragraph") throw new Error();
    expect(p.children.length).toBe(1);
    expect(p.children[0]!.type).toBe("narration");
    expect(p.children[0]!.raw).toBe("그가 말했다.");
    expect(p.separators[0]).toBe(" ");
  });

  test("narration content has no leading or trailing whitespace", () => {
    const ast = parse('  앞 "대화" 뒤  \n');
    const p = ast.children[0];
    if (!p || p.type !== "paragraph") throw new Error();
    for (const c of p.children) {
      if (c.type === "narration") {
        expect(/^\s/.test(c.raw)).toBe(false);
        expect(/\s$/.test(c.raw)).toBe(false);
      }
    }
  });
});

describe("hash field", () => {
  test("every content node has 8-char hex hash", () => {
    const ast = parse("# 제1장\n\n안녕. 「대화」\n\n***\n\n다음.\n");
    const re = /^[0-9a-f]{8}$/;
    expect(re.test(ast.hash)).toBe(true);
    function walk(n: any) {
      if (n.hash !== undefined) expect(re.test(n.hash)).toBe(true);
      if (n.heading) expect(re.test(n.heading.hash)).toBe(true);
      if (n.marker) expect(re.test(n.marker.hash)).toBe(true);
      if (n.children) for (const c of n.children) walk(c);
    }
    walk(ast);
  });

  test("hash is deterministic — same input → same hashes", () => {
    const text = "# 제1장\n\n안녕.\n\n「대화」\n";
    const a = parse(text);
    const b = parse(text);
    expect(a.hash).toBe(b.hash);
    expect(a.children[0]!.hash).toBe(b.children[0]!.hash);
  });

  test("hash differs when content differs", () => {
    const a = parse("안녕.\n");
    const b = parse("안녕!\n");
    expect(a.hash).not.toBe(b.hash);
  });
});
