// Enforces the Feature-Sliced Design layering of src/ (a subset: app, pages,
// features, entities, shared). Imports may only point downwards: app may
// import from pages, features, entities and shared; pages from features and
// below; and so on, with shared at the bottom. Imports that leave src/ (the
// root shared/ types, npm packages) are always fine.
//
// Colocated tests (*.test.ts/x) are exempt: they bootstrap the app-level i18n
// bundle, which no production layer below app may import.
//
// Run by `npm run lint`; exits non-zero and prints every violation.

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const SRC = "src";
const LAYERS = ["app", "pages", "features", "entities", "shared"];

// import/export ... from "spec", side-effect imports, and dynamic imports.
// The codebase is prettier-formatted and has no import.meta usage, so this
// pattern is safe here.
const STATEMENT_RE =
  /\b(?:import|export)\b[^;]*?\bfrom\s*["']([^"']+)["']|\bimport\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (/\.tsx?$/.test(entry.name)) files.push(full);
  }
  return files;
}

// Returns the src/ layer a relative specifier lands in, or null when it does
// not stay inside src/ (root shared/, npm packages).
function layerOf(spec, fromFile) {
  if (!spec.startsWith(".")) return null;
  const resolved = path.posix.resolve(path.posix.dirname(fromFile), spec);
  const rel = path.posix.relative(SRC, resolved);
  if (rel.startsWith("..") || path.posix.isAbsolute(rel)) return null;
  return rel.split("/")[0];
}

const violations = [];

// Structure guard: src/ holds exactly the layer directories, nothing else.
for (const entry of readdirSync(SRC, { withFileTypes: true })) {
  if (!LAYERS.includes(entry.name)) {
    violations.push(
      `${SRC}/${entry.name} is not a layer (${LAYERS.join(", ")})`
    );
  }
}

for (const file of walk(SRC)) {
  const source = file.replaceAll("\\", "/");
  if (/\.test\.tsx?$/.test(source)) continue;

  const sourceLayer = source.split("/")[1];
  const text = readFileSync(file, "utf8");

  for (const match of text.matchAll(STATEMENT_RE)) {
    const spec = match[1] ?? match[2] ?? match[3];
    const targetLayer = layerOf(spec, source);
    if (targetLayer === null || !LAYERS.includes(targetLayer)) continue;
    if (LAYERS.indexOf(targetLayer) >= LAYERS.indexOf(sourceLayer)) continue;

    const line = text.slice(0, match.index).split("\n").length;
    violations.push(
      `${source}:${line} (${sourceLayer}) imports ${spec} -> ${targetLayer}, ` +
        `which is above it`
    );
  }
}

if (violations.length > 0) {
  console.error(`layer violations (${violations.length}):`);
  for (const violation of violations) console.error(`  ${violation}`);
  process.exit(1);
}
