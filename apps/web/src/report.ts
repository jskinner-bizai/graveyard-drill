// report.ts: web-layer report utilities.
// Pure functions only. No DOM, no network.

import type { TraceEntry } from "@graveyard-drill/engine";
import {
  REHEARSAL_COMPLETED,
  REHEARSAL_DISCLAIMER,
  REPORT_FIELD_LINES,
  REPORT_FIELD_MISSING,
  REPORT_FIELD_RUNBOOK,
  REPORT_FIELD_REVISION,
  REPORT_FIELD_SCENARIO,
  REPORT_FIELD_STEP,
  REPORT_FIELD_STEPS,
  REPORT_FIELD_TITLE,
  REPORT_HEADING_BLOCKED,
  REPORT_HEADING_DISCLAIMER,
  REPORT_HEADING_OUTCOME,
  REPORT_HEADING_TRACE,
  REPORT_SIMULATION_NOTE,
  REPORT_TITLE,
  REPORT_VERIFY_NOTE,
  TRACE_DEP,
} from "./copy.js";
import type { HistoryEntry } from "./session/types.js";

// One "Name    : value" line. Names are padded so the colons line up.
function field(name: string, value: string): string {
  return `${name.padEnd(8)}: ${value}`;
}

// One trace entry as a fixed-width line: label, step id, quoted title, dependency.
function formatEntry(entry: TraceEntry): string {
  const prefix = `[${entry.label.padEnd(10)}]`;
  const stepRef = entry.stepId.padEnd(8);
  const title = `"${entry.stepTitle}"`;
  if (entry.dependencyName !== undefined && entry.dependencyKind !== undefined) {
    return `${prefix} ${stepRef} ${title.padEnd(40)} ${TRACE_DEP(entry.dependencyKind, entry.dependencyName)}`;
  }
  return `${prefix} ${stepRef} ${title}`;
}

/**
 * Build the report text for a history entry.
 * Pure: the same entry always gives the same text. The title and the disclaimer
 * come from copy.ts, and the disclaimer sentence is on a single line.
 */
export function buildReportText(entry: HistoryEntry): string {
  const { trace, meta } = entry;
  const lines: string[] = [];

  lines.push(REPORT_TITLE);
  lines.push("=".repeat(REPORT_TITLE.length));
  lines.push(field(REPORT_FIELD_RUNBOOK, meta.runbookTitle));
  lines.push(field(REPORT_FIELD_SCENARIO, meta.scenarioName));
  lines.push(field(REPORT_FIELD_REVISION, trace.revisionId));
  lines.push(field(REPORT_FIELD_STEPS, String(meta.totalSteps)));
  lines.push("");

  lines.push(REPORT_HEADING_TRACE);
  lines.push("");
  for (const traceEntry of trace.entries) {
    lines.push(formatEntry(traceEntry));
  }
  lines.push("");

  if (trace.outcome === "blocked" && trace.blockedAt !== null) {
    const blockedAt = trace.blockedAt;
    const stepTitle =
      trace.entries.find((e) => e.stepId === blockedAt.stepId && e.label !== "Unresolved")
        ?.stepTitle ??
      trace.entries.find((e) => e.stepId === blockedAt.stepId && e.label === "Unresolved")
        ?.stepTitle ??
      "";
    lines.push(REPORT_HEADING_BLOCKED);
    lines.push("");
    lines.push(field(REPORT_FIELD_STEP, blockedAt.stepId));
    lines.push(field(REPORT_FIELD_TITLE, stepTitle));
    lines.push(
      field(
        REPORT_FIELD_LINES,
        `${String(blockedAt.sourceLines.startLine)}-${String(blockedAt.sourceLines.endLine)}`
      )
    );
    lines.push(`${REPORT_FIELD_MISSING.padEnd(8)}:`);
    for (const dep of blockedAt.missingDependencies) {
      lines.push(`  - ${dep.name} (${dep.kind})`);
    }
  } else {
    lines.push(REPORT_HEADING_OUTCOME);
    lines.push("");
    lines.push(REHEARSAL_COMPLETED);
  }

  lines.push("");
  lines.push(REPORT_HEADING_DISCLAIMER);
  lines.push("");
  lines.push(REPORT_SIMULATION_NOTE);
  lines.push(REHEARSAL_DISCLAIMER);
  lines.push(REPORT_VERIFY_NOTE);
  lines.push("");

  return lines.join("\n");
}

/**
 * Derive a safe filename for the report download.
 * Keeps only letters, digits, dots, and hyphens.
 */
export function reportFileName(entry: HistoryEntry): string {
  const raw = `graveyard-drill-${entry.meta.scenarioName}-${entry.revisionId}.txt`;
  return raw.replace(/[^a-zA-Z0-9.\-]/g, "-");
}
