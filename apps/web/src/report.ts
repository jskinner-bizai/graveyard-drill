// report.ts: web-layer report utilities.
// Pure functions only. No DOM, no network.

import { generateReport } from "@graveyard-drill/engine";
import type { HistoryEntry } from "./session/types.js";

/**
 * Build the report text for a history entry.
 * Delegates to the engine's generateReport for the actual content.
 */
export function buildReportText(entry: HistoryEntry): string {
  return generateReport(entry.trace, entry.meta);
}

/**
 * Derive a safe filename for the report download.
 * Keeps only letters, digits, dots, and hyphens.
 */
export function reportFileName(entry: HistoryEntry): string {
  const raw = `graveyard-drill-${entry.meta.scenarioName}-${entry.revisionId}.txt`;
  return raw.replace(/[^a-zA-Z0-9.\-]/g, "-");
}
