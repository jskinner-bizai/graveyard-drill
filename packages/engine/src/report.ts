// report.ts: generate a plain-text rehearsal report.
// Pure: same inputs always produce the same output. No I/O.
// This is the only place the report wording is written.

import type { ReportMetadata, Trace, TraceEntry } from "./model.js";

const TITLE = "Graveyard Drill: Rehearsal Report";

// Each sentence sits on its own line, so the safety sentence is never broken.
const DISCLAIMER_LINES = [
  "Disclaimer:",
  "",
  "This report describes a simulation only.",
  "A passing rehearsal does not mean production is safe.",
  "Verify assumptions against the real environment before acting on this runbook.",
];

/** Format a single trace entry as a fixed-width label line. */
function formatEntry(entry: TraceEntry): string {
  // Labels padded to 10 chars including brackets: "[Observed  ]", "[Simulated ]", etc.
  const labelPad = entry.label.padEnd(10);
  const prefix = `[${labelPad}]`;
  const stepRef = entry.stepId.padEnd(8);
  const title = `"${entry.stepTitle}"`;

  if (
    entry.dependencyName !== undefined &&
    entry.dependencyKind !== undefined
  ) {
    return `${prefix} ${stepRef} ${title.padEnd(40)} (${entry.dependencyKind}: ${entry.dependencyName})`;
  }
  return `${prefix} ${stepRef} ${title}`;
}

/**
 * Generate a plain-text rehearsal report.
 * Always includes a disclaimer. Never claims a passing rehearsal means production is safe.
 */
export function generateReport(trace: Trace, meta: ReportMetadata): string {
  const lines: string[] = [];

  lines.push(TITLE);
  lines.push("=".repeat(TITLE.length));
  lines.push(`Runbook : ${meta.runbookTitle}`);
  lines.push(`Scenario: ${meta.scenarioName}`);
  lines.push(`Revision: ${trace.revisionId}`);
  lines.push(`Steps   : ${String(meta.totalSteps)}`);
  lines.push("");

  lines.push("Trace:");
  lines.push("");

  for (const entry of trace.entries) {
    lines.push(formatEntry(entry));
  }

  lines.push("");

  if (trace.outcome === "blocked" && trace.blockedAt !== null) {
    const ba = trace.blockedAt;
    lines.push("Blocked:");
    lines.push("");
    lines.push(`Step    : ${ba.stepId}`);

    // Find the step title from the entries
    const blockedEntry = trace.entries.find(
      (e) => e.stepId === ba.stepId && e.label !== "Unresolved",
    );
    const unresolvedEntry = trace.entries.find(
      (e) => e.stepId === ba.stepId && e.label === "Unresolved",
    );
    const stepTitle = blockedEntry?.stepTitle ?? unresolvedEntry?.stepTitle ?? "";
    lines.push(`Title   : ${stepTitle}`);
    lines.push(`Lines   : ${String(ba.sourceLines.startLine)}-${String(ba.sourceLines.endLine)}`);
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
