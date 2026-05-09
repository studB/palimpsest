import { test, expect, describe } from "bun:test";
import { $ } from "bun";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cli = ["bun", "src/cli.ts"];

function tmpDir(): { path: string; cleanup: () => void } {
  const path = mkdtempSync(join(tmpdir(), "pamp-test-"));
  return { path, cleanup: () => rmSync(path, { recursive: true, force: true }) };
}

async function run(args: string[]): Promise<{ stdout: string; stderr: string; code: number }> {
  const proc = Bun.spawn([...cli, ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const code = await proc.exited;
  const stdout = await new Response(proc.stdout).text();
  const stderr = await new Response(proc.stderr).text();
  return { stdout, stderr, code };
}

describe("pamp CLI", () => {
  test("--help shows usage", async () => {
    const r = await run(["--help"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("pamp parse");
    expect(r.stdout).toContain("pamp restore");
    expect(r.stdout).toContain("pamp diff");
  });

  test("no args shows usage", async () => {
    const r = await run([]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("pamp parse");
  });

  test("unknown command exits non-zero", async () => {
    const r = await run(["bogus"]);
    expect(r.code).not.toBe(0);
    expect(r.stderr).toContain("unknown command");
  });

  test("parse <file> emits HTML-like output", async () => {
    const { path, cleanup } = tmpDir();
    try {
      const f = join(path, "novel.txt");
      writeFileSync(f, "안녕.\n");
      const r = await run(["parse", f]);
      expect(r.code).toBe(0);
      expect(r.stdout).toContain("<book");
      expect(r.stdout).toContain("<n");
      expect(r.stdout).toContain("안녕.");
    } finally {
      cleanup();
    }
  });

  test("parse --pretty includes line breaks", async () => {
    const { path, cleanup } = tmpDir();
    try {
      const f = join(path, "novel.txt");
      writeFileSync(f, "# 제1장\n\n안녕.\n");
      const r = await run(["parse", f, "--pretty"]);
      expect(r.code).toBe(0);
      expect(r.stdout).toContain("\n  ");
    } finally {
      cleanup();
    }
  });

  test("parse missing file fails with message", async () => {
    const r = await run(["parse", "/nonexistent/path/12345"]);
    expect(r.code).not.toBe(0);
    expect(r.stderr).toContain("cannot read file");
  });

  test("parse + restore round-trips", async () => {
    const { path, cleanup } = tmpDir();
    try {
      const original = "# 제1장\n\n그가 「안녕」 말했다.\n\n***\n\n다음 장면.\n";
      const txt = join(path, "novel.txt");
      const html = join(path, "novel.html");
      const restored = join(path, "novel.restored.txt");
      writeFileSync(txt, original);
      const a = await run(["parse", txt]);
      writeFileSync(html, a.stdout.replace(/\n$/, ""));
      const b = await run(["restore", html]);
      writeFileSync(restored, b.stdout);
      expect(b.stdout).toBe(original);
    } finally {
      cleanup();
    }
  });

  test("diff between identical files shows no changes", async () => {
    const { path, cleanup } = tmpDir();
    try {
      const f = join(path, "a.txt");
      writeFileSync(f, "동일.\n");
      const r = await run(["diff", f, f]);
      expect(r.code).toBe(0);
      expect(r.stdout).toContain("no changes");
    } finally {
      cleanup();
    }
  });

  test("diff between different files shows hunks and summary", async () => {
    const { path, cleanup } = tmpDir();
    try {
      const a = join(path, "a.txt");
      const b = join(path, "b.txt");
      writeFileSync(a, "이전.\n");
      writeFileSync(b, "이후.\n");
      const r = await run(["diff", a, b]);
      expect(r.code).toBe(0);
      expect(r.stdout).toContain("- 이전.");
      expect(r.stdout).toContain("+ 이후.");
      expect(r.stdout).toContain("---");
      expect(r.stdout).toContain("narration:");
    } finally {
      cleanup();
    }
  });

  test("diff requires two arguments", async () => {
    const r = await run(["diff", "only-one.txt"]);
    expect(r.code).not.toBe(0);
    expect(r.stderr).toContain("diff requires");
  });

  test("subcommand --help works", async () => {
    const r = await run(["parse", "--help"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("pamp parse");
    expect(r.stdout).toContain("--pretty");
  });
});
