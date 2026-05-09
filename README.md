# palimpsest (`pamp`)

**English** | [한국어](./README.ko.md)

A CLI tool that parses novel text into a structured Abstract Syntax Tree, serializes it as HTML-like plain text, and tracks changes between two versions.

## Install

```sh
bun install
bun run build      # dist/pamp.js (Node-compatible single bundle)
```

Then run via `bunx pamp` (Bun) or `npx pamp` / `node ./dist/pamp.js` (Node ≥ 18). You can also register a global `pamp` command with `npm link` (or `bun link`).

## Usage

```sh
pamp parse <file> [--pretty] [--indent <str>]
pamp restore <file>
pamp diff <old> <new>
pamp --help
```

### parse

Outputs novel text as an HTML-like structured form (stdout):

```sh
pamp parse novel.txt > novel.html
pamp parse novel.txt --pretty            # add indentation and line breaks
pamp parse novel.txt --pretty --indent "    "
```

### restore

HTML-like structure → original text:

```sh
pamp restore novel.html > novel.restored.txt
diff novel.txt novel.restored.txt        # empty output = perfect round-trip
```

### diff

Compare two versions (git-diff style + summary stats at the bottom):

```sh
pamp diff old.txt new.txt
```

```
@@ chapter[0]/paragraph[2]/narration[0] @@
- Hello.
+ Greetings.

---
narration: ~1
total: 1 change
```

## Parsing rules

| Rule | Node |
|---|---|
| Line starting with `# ` (e.g. `# Chapter 1`) | `chapter` |
| Line consisting of 3+ repeated symbols like `***`, `---`, `===` | `scene` |
| Text block separated by blank lines | `paragraph` |
| Within a paragraph, `「...」` or `"..."` | `conversation` |
| Any other text | `narration` |

## HTML-like format

The serialized output is HTML-like plain text. It uses compact tag names, and every content node carries a content-based hash in its `x` attribute.

### Tags

| Tag | Meaning | Children |
|---|---|---|
| `<book>` | document — top-level container | `s`/`ch`/`sc`/`p` |
| `<ch>` | chapter | `h` (heading) → `s`/`sc`/`p` |
| `<sc>` | scene | `m` (marker) → `s`/`p` |
| `<p>` | paragraph | `s`/`n`/`d` |
| `<n>` | narration | text |
| `<d>` | conversation (dialogue) | text |
| `<h>` | chapter heading raw | text |
| `<m>` | scene marker raw | text |
| `<s>` | separator (whitespace / newlines) | text |

### Hash attribute

`x="<8-char hex>"` — an FNV-1a 32-bit hash attached to every content tag (except `<s>`). Leaf nodes hash their raw text; containers compute a structural hash combining child hashes with separators. The hash is deterministic and useful for external identification or accelerating diffs. On deserialize, `x` is ignored and recomputed, so treat it as an external reference only — don't rely on it for round-trip integrity.

### Escaping

| Source character | Encoding |
|---|---|
| `&` | `&amp;` |
| `<` | `&lt;` |
| `>` | `&gt;` |

Other characters (newlines, quotes, non-ASCII, etc.) are kept as-is.

### Example (`--pretty`)

```xml
<book x="3729caaa">
  <s></s>
  <ch x="01a52c7d">
    <h x="3e872f8f"># Chapter 1
</h>
    <s>
</s>
    <p x="1af30588">
      <s></s>
      <n x="ea4f2395">He said.</n>
      <s> </s>
      <d x="5bf8f4c4">"Hello."</d>
      <s></s>
    </p>
    <s></s>
  </ch>
  <s></s>
</book>
```

### Constraints

- Extra whitespace between tags is ignored, but every character inside content tags (`s`/`h`/`m`/`n`/`d`) is preserved exactly. Be careful when editing by hand.
- Single quotes (`'...'`) and similar are not recognized in v1.
- No backwards compatibility — format changes require migration.

## Development

```sh
bun test           # regression + CLI integration tests (110+ tests)
bunx tsc --noEmit  # type check
bun run build      # rebuild dist/pamp.js
```
