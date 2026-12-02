// Stop hook: run the typecheck and the tests, record the run, and hand a failure
// back to the agent so it can be fixed in the same session.
//
// Plain Node, no dependencies. Works on Windows and Linux.
// Writes only to docs/hook-runs.jsonl and one small state file in the OS temp
// directory. Deletes nothing.

import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const RECORD = join(ROOT, "docs", "hook-runs.jsonl");
const CHECK_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_BLOCKS = 2;
const TAIL_LINES = 60;
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;

function stripAnsi(text) {
  return text.replace(ANSI, "");
}

// Read stdin if something is piped in. Never fail, never wait long.
function readStdin() {
  return new Promise((done) => {
    if (process.stdin.isTTY) {
      done("");
      return;
    }
    const chunks = [];
    const finish = () => {
      clearTimeout(timer);
      process.stdin.pause();
      done(Buffer.concat(chunks).toString("utf8"));
    };
    const timer = setTimeout(finish, 2000);
    process.stdin.on("data", (chunk) => chunks.push(chunk));
    process.stdin.on("end", finish);
    process.stdin.on("error", finish);
  });
}

function sessionIdFrom(raw) {
  try {
    const event = JSON.parse(raw);
    const id = event && event.session_id;
    if (typeof id === "string" && id.trim() !== "") return id.trim();
  } catch {
    // empty or not JSON: fall through
  }
  return "unknown";
}

function runCheck(command) {
  const result = spawnSync(command, {
    cwd: ROOT,
    shell: true,
    encoding: "utf8",
    timeout: CHECK_TIMEOUT_MS,
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
  });
  const output = stripAnsi(`${result.stdout ?? ""}${result.stderr ?? ""}`);
  const timedOut = result.error && result.error.code === "ETIMEDOUT";
  const failedToStart = result.error && !timedOut;
  let exit = typeof result.status === "number" ? result.status : null;
  if (exit === null) exit = -1;
  return { exit, output, timedOut: Boolean(timedOut), failedToStart: failedToStart ? String(result.error.message) : "" };
}

// Every "Tests  N passed" line vitest printed, with "N failed" when present.
function testCounts(output) {
  const counts = [];
  for (const line of output.split(/\r?\n/)) {
    const match = /^\s*Tests\s+(.*)$/.exec(line);
    if (!match) continue;
    const passed = /(\d+)\s+passed/.exec(match[1]);
    if (!passed) continue;
    const failed = /(\d+)\s+failed/.exec(match[1]);
    const entry = { passed: Number(passed[1]) };
    if (failed) entry.failed = Number(failed[1]);
    counts.push(entry);
  }
  return counts;
}

function lastLines(output, count) {
  const lines = output.split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  return lines.slice(-count).join("\n");
}

function stateFile(sessionId) {
  const safe = sessionId.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80);
  return join(tmpdir(), `graveyard-drill-verify-on-stop-${safe}.json`);
}

function readBlocks(file) {
  try {
    const value = JSON.parse(readFileSync(file, "utf8"));
    return Number.isInteger(value.blocks) && value.blocks > 0 ? value.blocks : 0;
  } catch {
    return 0;
  }
}

function describeFailure(name, check) {
  let status = `exit code ${check.exit}`;
  if (check.timedOut) status = "timed out after 10 minutes";
  if (check.failedToStart) status = `could not start (${check.failedToStart})`;
  return `${name} failed (${status}). Last ${TAIL_LINES} lines of output:\n${lastLines(check.output, TAIL_LINES)}`;
}

const started = Date.now();
const sessionId = sessionIdFrom(await readStdin());

const typecheck = runCheck("npm run typecheck");
const test = runCheck("npm test");

const failures = [];
if (typecheck.exit !== 0) failures.push(describeFailure("npm run typecheck", typecheck));
if (test.exit !== 0) failures.push(describeFailure("npm test", test));

let decision = "pass";
let reason = "";
if (failures.length > 0) {
  const file = stateFile(sessionId);
  const blocks = readBlocks(file);
  if (blocks >= MAX_BLOCKS) {
    decision = "gave-up";
  } else {
    decision = "block";
    try {
      writeFileSync(file, JSON.stringify({ blocks: blocks + 1 }));
    } catch {
      // state not saved: the next stop may block again, which is the safe side
    }
    reason = `The checks run at the end of the session are red. Fix them in this session.\n\n${failures.join("\n\n")}`;
  }
}

const record = {
  time: new Date().toISOString(),
  sessionId,
  typecheckExit: typecheck.exit,
  testExit: test.exit,
  tests: testCounts(test.output),
  durationSeconds: Math.round((Date.now() - started) / 100) / 10,
  decision,
};
try {
  appendFileSync(RECORD, `${JSON.stringify(record)}\n`);
} catch (error) {
  process.stderr.write(`verify-on-stop: could not write ${RECORD}: ${error.message}\n`);
}

if (decision === "block") {
  process.stdout.write(`${JSON.stringify({ decision: "block", reason })}\n`);
}
process.exit(0);
