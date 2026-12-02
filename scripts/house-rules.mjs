// House rules check. No dependencies.
//
// Rule em-dash: the em dash character (U+2014) appears nowhere.
// Rule double-hyphen-dash: space, hyphen, hyphen, space appears nowhere in
// .md, .ts, .tsx, .css, .mjs and .json files. A command line flag has no
// space after its hyphens, so it is not matched.
//
// Usage: node scripts/house-rules.mjs  (run from the workspace root)
// Exit 0: no hits. Exit 2: one or more hits, each printed to stderr.
// Every run appends one line to graveyard-drill-hook.log in the OS temp dir.

import { appendFileSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, extname, sep } from "node:path";

const ROOT = process.cwd();
const SCAN_DIRS = ["apps", "packages", "fixtures", "docs", ".kiro", "scripts"];
const SCAN_FILES = ["README.md"];
const SKIP_DIRS = new Set(["node_modules", "dist", "coverage", ".git"]);
const DASH_EXTENSIONS = new Set([".md", ".ts", ".tsx", ".css", ".mjs", ".json"]);

// Written as escapes so this file passes its own check.
const EM_DASH = "\u2014";
const DOUBLE_HYPHEN_DASH = new RegExp(" -{2} ");

function walk(dir, out) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
}

function collectFiles() {
  const files = [];
  for (const d of SCAN_DIRS) {
    const full = join(ROOT, d);
    if (existsSync(full)) walk(full, files);
  }
  for (const f of SCAN_FILES) {
    const full = join(ROOT, f);
    if (existsSync(full)) files.push(full);
  }
  return files.sort();
}

function readText(file) {
  let buf;
  try {
    buf = readFileSync(file);
  } catch {
    return null;
  }
  // A NUL byte in the first 8000 bytes means binary. Skip it.
  if (buf.subarray(0, 8000).includes(0)) return null;
  return buf.toString("utf8");
}

function readStdinEvent(limitMs) {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) {
      resolve(null);
      return;
    }
    let data = "";
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      process.stdin.removeAllListeners("data");
      process.stdin.removeAllListeners("end");
      process.stdin.removeAllListeners("error");
      process.stdin.pause();
      try {
        const parsed = JSON.parse(data);
        resolve(parsed !== null && typeof parsed === "object" ? parsed : null);
      } catch {
        resolve(null);
      }
    };
    const timer = setTimeout(finish, limitMs);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", finish);
    process.stdin.on("error", finish);
  });
}

function clean(value) {
  return typeof value === "string" && value.length > 0
    ? value.replace(/\s+/g, "_")
    : "none";
}

const event = await readStdinEvent(500);

const files = collectFiles();
const hits = [];
let checked = 0;

for (const file of files) {
  const text = readText(file);
  if (text === null) continue;
  checked += 1;
  const rel = relative(ROOT, file).split(sep).join("/");
  const checkDashes = DASH_EXTENSIONS.has(extname(file).toLowerCase());
  const lines = text.split(/\r\n|\r|\n/);
  lines.forEach((line, i) => {
    if (line.includes(EM_DASH)) {
      hits.push(`${rel}:${i + 1}: em-dash`);
    }
    if (checkDashes && DOUBLE_HYPHEN_DASH.test(line)) {
      hits.push(`${rel}:${i + 1}: double-hyphen-dash`);
    }
  });
}

try {
  const eventName = clean(event && event.hook_event_name);
  const toolName = clean(event && event.tool_name);
  const entry =
    [
      new Date().toISOString(),
      `event=${eventName}`,
      `tool=${toolName}`,
      `files=${checked}`,
      `hits=${hits.length}`,
    ].join(" ") + "\n";
  appendFileSync(join(tmpdir(), "graveyard-drill-hook.log"), entry);
} catch {
  // A log failure must not change the result of the check.
}

if (hits.length > 0) {
  process.stderr.write(hits.join("\n") + "\n");
  process.exit(2);
}
process.stdout.write(`house-rules: ${checked} files checked, no hits.\n`);
process.exit(0);
