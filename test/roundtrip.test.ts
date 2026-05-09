import { test, expect, describe } from "bun:test";
import { parse } from "../src/parser.ts";
import { restore } from "../src/restorer.ts";
import { serialize, deserialize } from "../src/serializer.ts";

const cases: Array<{ name: string; text: string }> = [
  { name: "empty", text: "" },
  { name: "single line no newline", text: "안녕하세요." },
  { name: "single line with newline", text: "안녕하세요.\n" },
  {
    name: "two paragraphs",
    text: "첫 번째 문단입니다.\n\n두 번째 문단입니다.\n",
  },
  {
    name: "paragraph with conversation (corner)",
    text: "그가 말했다. 「안녕하세요.」 그녀는 미소지었다.\n",
  },
  {
    name: "paragraph with conversation (double quote)",
    text: '그가 말했다. "안녕하세요." 그녀는 미소지었다.\n',
  },
  {
    name: "multi-line paragraph",
    text: "첫 줄.\n둘째 줄.\n셋째 줄.\n\n다음 문단.\n",
  },
  {
    name: "with chapter",
    text: "# 제1장\n\n첫 번째 문단.\n\n두 번째 문단.\n",
  },
  {
    name: "two chapters",
    text: "# 제1장\n\n첫 문단.\n\n# 제2장\n\n둘째 챕터의 문단.\n",
  },
  {
    name: "with scene breaks",
    text: "첫 장면의 문단.\n\n***\n\n다음 장면의 문단.\n",
  },
  {
    name: "chapter + scenes",
    text: "# 제1장\n\n인트로.\n\n***\n\n장면 둘.\n\n---\n\n장면 셋.\n",
  },
  {
    name: "pre-chapter content",
    text: "프롤로그 문단.\n\n# 제1장\n\n본문.\n",
  },
  {
    name: "extra blank lines",
    text: "문단 1.\n\n\n\n문단 2.\n",
  },
  {
    name: "trailing whitespace",
    text: "문단.\n\n\n",
  },
  {
    name: "multiple conversations",
    text: '"안녕." 그가 말했다. "어떻게 지내?" 그녀가 답했다. "잘 지내."\n',
  },
  {
    name: "mixed corner and double",
    text: '「내부 생각」 그리고 "말했다".\n',
  },
  {
    name: "complex novel",
    text:
      "# 제1장: 시작\n\n어느 화창한 날이었다.\n\n그는 길을 걸었다. 「오늘은 좋은 날이야.」 라고 그는 생각했다.\n\n***\n\n저녁이 되었다.\n\n# 제2장\n\n새로운 이야기가 시작된다.\n",
  },
];

describe("parse → restore round-trip", () => {
  for (const c of cases) {
    test(c.name, () => {
      const ast = parse(c.text);
      const restored = restore(ast);
      expect(restored).toBe(c.text);
    });
  }
});

describe("parse → serialize → deserialize → restore round-trip", () => {
  for (const c of cases) {
    test(c.name, () => {
      const ast1 = parse(c.text);
      const html = serialize(ast1);
      const ast2 = deserialize(html);
      const restored = restore(ast2);
      expect(restored).toBe(c.text);
    });
  }
});

describe("serialize → deserialize is structural identity", () => {
  for (const c of cases) {
    test(c.name, () => {
      const ast1 = parse(c.text);
      const html1 = serialize(ast1);
      const ast2 = deserialize(html1);
      const html2 = serialize(ast2);
      expect(html2).toBe(html1);
    });
  }
});

describe("pretty serialize round-trip", () => {
  for (const c of cases) {
    test(c.name, () => {
      const ast1 = parse(c.text);
      const html = serialize(ast1, { pretty: true });
      const ast2 = deserialize(html);
      expect(restore(ast2)).toBe(c.text);
      expect(ast2.hash).toBe(ast1.hash);
    });
  }

  test("pretty output contains line breaks and indentation", () => {
    const ast = parse("# 제1장\n\n안녕.\n");
    const html = serialize(ast, { pretty: true });
    expect(html).toContain("\n  ");
    expect(html).toContain("\n    ");
  });

  test("custom indent string", () => {
    const ast = parse("안녕.\n");
    const html = serialize(ast, { pretty: true, indent: "\t" });
    expect(html).toContain("\n\t");
  });

  test("compact and pretty produce same AST after deserialize", () => {
    const ast = parse('# 제1장\n\n그가 "안녕" 말했다.\n');
    const compact = deserialize(serialize(ast));
    const pretty = deserialize(serialize(ast, { pretty: true }));
    expect(compact.hash).toBe(pretty.hash);
    expect(restore(compact)).toBe(restore(pretty));
  });
});
