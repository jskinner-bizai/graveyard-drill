// readSource.ts: the one reader tests use to get CSS and TSX source text.
// Vitest does not process CSS by default, so a ?raw import of a .css file returns an
// empty string. This helper reads the files from disk with node:fs instead, so every
// test sees the real text. Paths are relative to apps/web/src.

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = join(WEB_ROOT, "src");

/** Read one file under apps/web/src, for example readSource("styles/tokens.css"). */
export function readSource(srcRelativePath: string): string {
  return readFileSync(join(SRC_DIR, srcRelativePath), "utf8");
}

/**
 * Read every file under apps/web/src whose name ends with one of the given
 * extensions. Keys are forward slash paths that start with "src/", for example
 * "src/styles/tokens.css". Keys come back sorted so test names are stable.
 */
export function readSourceFiles(extensions: readonly string[]): Record<string, string> {
  const paths: string[] = [];

  function walk(dir: string): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
        paths.push(full);
      }
    }
  }

  walk(SRC_DIR);

  const files: Record<string, string> = {};
  for (const full of paths
    .map((p) => `src/${relative(SRC_DIR, p).split(sep).join("/")}`)
    .sort()) {
    files[full] = readFileSync(join(WEB_ROOT, full), "utf8");
  }
  return files;
}
