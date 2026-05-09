import { readFileSync } from "node:fs";
import { parse } from "./parser.ts";
import { restore } from "./restorer.ts";
import { serialize, deserialize } from "./serializer.ts";
import { diff } from "./diff.ts";
import { format } from "./formatter.ts";

const HELP_MAIN = `pamp — structure novel text into AST, restore, and diff.

Usage:
  pamp parse <file> [--pretty] [--indent <str>]
  pamp restore <file>
  pamp diff <old> <new>
  pamp --help

Commands:
  parse     Parse novel text into HTML-like structured form (stdout)
  restore   Restore HTML-like structured form back to original text (stdout)
  diff      Show changes between two text versions in git-diff style (stdout)

Options:
  -h, --help    Show help
`;

const HELP_PARSE = `pamp parse — parse novel text into HTML-like structured form.

Usage:
  pamp parse <file> [--pretty] [--indent <str>]

Options:
  --pretty           Pretty-print with line breaks and indentation
  --indent <str>     Indent string for --pretty (default: two spaces)
  -h, --help         Show help
`;

const HELP_RESTORE = `pamp restore — restore HTML-like structured form back to original text.

Usage:
  pamp restore <file>

Options:
  -h, --help    Show help
`;

const HELP_DIFF = `pamp diff — show changes between two text versions in git-diff style.

Usage:
  pamp diff <old> <new>

Options:
  -h, --help    Show help
`;

type ParsedArgs = {
  positional: string[];
  flags: Set<string>;
  options: Map<string, string>;
};

function parseArgs(argv: ReadonlyArray<string>): ParsedArgs {
  const positional: string[] = [];
  const flags = new Set<string>();
  const options = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--") {
      for (let j = i + 1; j < argv.length; j++) positional.push(argv[j]!);
      break;
    }
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq !== -1) {
        options.set(arg.slice(2, eq), arg.slice(eq + 1));
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("-")) {
          options.set(arg.slice(2), next);
          i++;
        } else {
          flags.add(arg.slice(2));
        }
      }
    } else if (arg === "-h") {
      flags.add("help");
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags, options };
}

function readFile(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    fail(`cannot read file: ${path}\n  ${msg}`);
  }
}

function fail(msg: string): never {
  process.stderr.write(`pamp: ${msg}\n`);
  process.exit(1);
}

function isHelp(args: ParsedArgs): boolean {
  return args.flags.has("help");
}

function runParse(rest: ReadonlyArray<string>): void {
  const args = parseArgs(rest);
  if (isHelp(args)) {
    process.stdout.write(HELP_PARSE);
    return;
  }
  if (args.positional.length !== 1) {
    fail("parse requires exactly one <file> argument. See `pamp parse --help`.");
  }
  const text = readFile(args.positional[0]!);
  const ast = parse(text);
  const pretty = args.flags.has("pretty");
  const indent = args.options.get("indent");
  const out = serialize(ast, { pretty, indent });
  process.stdout.write(out);
  if (!out.endsWith("\n")) process.stdout.write("\n");
}

function runRestore(rest: ReadonlyArray<string>): void {
  const args = parseArgs(rest);
  if (isHelp(args)) {
    process.stdout.write(HELP_RESTORE);
    return;
  }
  if (args.positional.length !== 1) {
    fail("restore requires exactly one <file> argument. See `pamp restore --help`.");
  }
  const html = readFile(args.positional[0]!);
  const ast = deserialize(html);
  process.stdout.write(restore(ast));
}

function runDiff(rest: ReadonlyArray<string>): void {
  const args = parseArgs(rest);
  if (isHelp(args)) {
    process.stdout.write(HELP_DIFF);
    return;
  }
  if (args.positional.length !== 2) {
    fail("diff requires <old> and <new> file arguments. See `pamp diff --help`.");
  }
  const oldText = readFile(args.positional[0]!);
  const newText = readFile(args.positional[1]!);
  const changes = diff(parse(oldText), parse(newText));
  process.stdout.write(format(changes));
}

function main(argv: ReadonlyArray<string>): void {
  if (argv.length === 0 || argv[0] === "--help" || argv[0] === "-h") {
    process.stdout.write(HELP_MAIN);
    return;
  }
  const command = argv[0]!;
  const rest = argv.slice(1);
  switch (command) {
    case "parse":
      runParse(rest);
      return;
    case "restore":
      runRestore(rest);
      return;
    case "diff":
      runDiff(rest);
      return;
    default:
      fail(`unknown command: ${command}\nRun \`pamp --help\` for usage.`);
  }
}

main(process.argv.slice(2));
