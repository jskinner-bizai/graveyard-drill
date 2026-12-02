// report.ts: generate a plain-text rehearsal report.
// Pure: same inputs always produce the same output. No I/O.
// This is the only place the report wording is written.

import type { ReportMetadata, SourceRange, Trace, TraceEntry } from "./model.js";

const TITLE = "Graveyard Drill: Rehearsal Report";

// Each sentence sits on its own line, so the safety sentence is never broken.
const DISCLAIMER_LINES = [
  "Disclaimer:",
  "",
  "This report describes a simulation only.",
  "A passing rehearsal does not mean production is safe.",
  "Verify assumptions against the real environment before acting on this runbook.",
];

/** How the report names one step: its place in document order, its title, its lines. */
interface StepName {
  number: number;
  title: string;
  lines: SourceRange | null;
}

/**
 * Work out the name of every step the trace mentions, keyed by the internal step id.
 * The id is only a key here. It is never written into the report.
 *
 * The number is the position in trace.steps plus one. For a trace built without
 * trace.steps (runRehearsal never returns one), the number is the order of first
 * appearance in the entries, which is the document order because a run reaches a
 * prefix of its steps, and the lines are known only for the blocked step.
 */
function collectStepNames(trace: Trace): Map<string, StepName> {
  const names = new Map<string, StepName>();

  const listed = trace.steps ?? [];
  listed.forEach((step, index) => {
    names.set(step.id, { number: index + 1, title: step.title, lines: step.sourceLines });
  });

  const blocked = trace.blockedAt;
  const note = (stepId: string, title: string): void => {
    if (names.has(stepId)) return;
    const lines = blocked !== null && blocked.stepId === stepId ? blocked.sourceLines : null;
    names.set(stepId, { number: names.size + 1, title, lines });
  };

  for (const entry of trace.entries) {
    note(entry.stepId, entry.stepTitle);
  }
  if (blocked !== null) {
    note(blocked.stepId, "");
  }

  return names;
}

/** "Step 3, Obtain flush permission from the on-call lead (lines 33-39)". */
function formatStepName(name: StepName): string {
  const head =
    name.title === ""
      ? `Step ${String(name.number)}`
      : `Step ${String(name.number)}, ${name.title}`;
  if (name.lines === null) return head;
  return `${head} (lines ${String(name.lines.startLine)}-${String(name.lines.endLine)})`;
}

function stepText(names: Map<string, StepName>, stepId: string): string {
  const name = names.get(stepId);
  return name === undefined ? "" : formatStepName(name);
}

/** Format a single trace entry as a label, the step, and the dependency when it has one. */
function formatEntry(entry: TraceEntry, text: string, width: number): string {
  // Labels padded to 10 chars including brackets: "[Observed  ]", "[Simulated ]", etc.
  const labelPad = entry.label.padEnd(10);
  const prefix = `[${labelPad}]`;

  if (
    entry.dependencyName !== undefined &&
    entry.dependencyKind !== undefined
  ) {
    return `${prefix} ${text.padEnd(width)}  (${entry.dependencyKind}: ${entry.dependencyName})`;
  }
  return `${prefix} ${text}`;
}

/**
 * Generate a plain-text rehearsal report.
 * Always includes a disclaimer. Never claims a passing rehearsal means production is safe.
 */
export function generateReport(trace: Trace, meta: ReportMetadata): string {
  const lines: string[] = [];
  const names = collectStepNames(trace);

  lines.push(TITLE);
  lines.push("=".repeat(TITLE.length));
  lines.push(`Runbook : ${meta.runbookTitle}`);
  lines.push(`Scenario: ${meta.scenarioName}`);
  lines.push(`Revision: ${trace.revisionId}`);
  lines.push(`Steps   : ${String(meta.totalSteps)}`);
  lines.push("");

  lines.push("Trace:");
  lines.push("");

  const texts = trace.entries.map((entry) => stepText(names, entry.stepId));
  const width = texts.reduce((widest, text) => Math.max(widest, text.length), 0);
  trace.entries.forEach((entry, index) => {
    lines.push(formatEntry(entry, texts[index] ?? "", width));
  });

  lines.push("");

  if (trace.outcome === "blocked" && trace.blockedAt !== null) {
    const ba = trace.blockedAt;
    lines.push("Blocked:");
    lines.push("");
    lines.push(`At      : ${stepText(names, ba.stepId)}`);
    lines.push("Missing :");
    for (const dep of ba.missingDependencies) {
      lines.push(`  - ${dep.name} (${dep.kind})`);
    }
  } else {
    lines.push("Outcome:");
    lines.push("");
    lines.push("All steps completed. No missing dependencies found.");
  }

  lines.push("");
  for (const line of DISCLAIMER_LINES) {
    lines.push(line);
  }
  lines.push("");

  return lines.join("\n");
}
