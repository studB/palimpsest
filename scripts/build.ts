import { $ } from "bun";

const OUT = "dist/pamp.js";

const result = await Bun.build({
  entrypoints: ["src/cli.ts"],
  outdir: "dist",
  naming: "pamp.js",
  target: "node",
  format: "esm",
  minify: false,
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

const SHEBANG = "#!/usr/bin/env node\n";
const content = await Bun.file(OUT).text();
if (!content.startsWith("#!")) {
  await Bun.write(OUT, SHEBANG + content);
}

await $`chmod +x ${OUT}`;

console.log(`built → ${OUT}`);
