// report.ts: web-layer report utilities.
// Pure functions only. No DOM, no network. The report wording is written once, in the
// engine. The web adds the file name; ReportPanel adds the Blob and the clipboard call.

import { generateReport } from "@graveyard-drill/engine";
import type { HistoryEntry } from "./session/types.js";

/**
 * Build the report text for a history entry.
 * Pure: the same entry always gives the same text, the text the engine produces.
 */
export function buildReportText(entry: HistoryEntry): string {
  return generateReport(entry.trace, entry.meta);
}

/**
 * Derive a safe filename for the report download.
 * Keeps only letters, digits, dots, and hyphens. The run number is in the name, so a
 * blocked run and a completed run of the same scenario and revision never share a file.
 */
export function reportFileName(entry: HistoryEntry): string {
  const raw = `graveyard-drill-run-${String(entry.runNumber)}-${entry.meta.scenarioName}-${entry.revisionId}.txt`;
  return raw.replace(/[^a-zA-Z0-9.\-]/g, "-");
}
