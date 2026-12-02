// report.test.ts: the exported report text and its file name.
// The report wording lives in the engine. These tests check that the web returns it
// unchanged and that the sentence on screen (copy.ts) is the sentence in the report.

import { describe, it, expect } from "vitest";
import { generateReport } from "@graveyard-drill/engine";
import { buildReportText, reportFileName } from "../src/report.js";
import { REHEARSAL_DISCLAIMER } from "../src/copy.js";
import type { HistoryEntry } from "../src/session/types.js";
import type { Trace, ReportMetadata } from "@graveyard-drill/engine";

const completedTrace: Trace = {
  revisionId: "abc123",
  scenarioName: "test-scenario",
  outcome: "completed",
  entries: [
    { label: "Simulated", stepId: "step-1", stepTitle: "Step one" },
  ],
  blockedAt: null,
  steps: [{ id: "step-1", title: "Step one", sourceLines: { startLine: 3, endLine: 8 } }],
};

const blockedTrace: Trace = {
  revisionId: "def456",
  scenarioName: "blocked-scenario",
  outcome: "blocked",
  entries: [
    { label: "Simulated", stepId: "step-1", stepTitle: "Step one" },
    { label: "Unresolved", stepId: "step-2", stepTitle: "Step two", dependencyName: "dep-x", dependencyKind: "resource" },
  ],
  blockedAt: {
    stepId: "step-2",
    sourceLines: { startLine: 10, endLine: 15 },
    missingDependencies: [{ name: "dep-x", kind: "resource" }],
  },
  steps: [
    { id: "step-1", title: "Step one", sourceLines: { startLine: 3, endLine: 9 } },
    { id: "step-2", title: "Step two", sourceLines: { startLine: 10, endLine: 15 } },
  ],
};

const meta: ReportMetadata = {
  runbookTitle: "Test Runbook",
  scenarioName: "test-scenario",
  totalSteps: 2,
};

function makeEntry(trace: Trace): HistoryEntry {
  return {
    runNumber: 1,
    rawText: "# Test Runbook\n\n## Step one\n\n## Step two\n",
    revisionId: trace.revisionId,
    steps: [],
    scenario: { name: "test-scenario", availableResources: [], confirmedAssumptions: [] },
    trace,
    meta,
  };
}

describe("buildReportText", () => {
  it("is the engine report, with nothing added or changed", () => {
    for (const trace of [completedTrace, blockedTrace]) {
      expect(buildReportText(makeEntry(trace))).toBe(generateReport(trace, meta));
    }
  });

  it("has a line equal to the disclaimer sentence on screen, so the two cannot drift", () => {
    expect(REHEARSAL_DISCLAIMER).toBe("A passing rehearsal does not mean production is safe.");
    for (const trace of [completedTrace, blockedTrace]) {
      const lines = buildReportText(makeEntry(trace)).split("\n");
      expect(lines).toContain(REHEARSAL_DISCLAIMER);
    }
  });

  it("only says 'production is safe' as part of the disclaimer", () => {
    const text = buildReportText(makeEntry(completedTrace));
    const lower = text.toLowerCase();
    expect(lower.split("production is safe")).toHaveLength(2);
    expect(lower).toContain("does not mean production is safe");
  });

  it("uses no double hyphen as a dash anywhere in the text", () => {
    for (const trace of [completedTrace, blockedTrace]) {
      expect(buildReportText(makeEntry(trace))).not.toContain("--");
    }
  });

  it("lists the trace entries by step number, title and lines, with the dependency on entries that have one", () => {
    const text = buildReportText(makeEntry(blockedTrace));
    expect(text).toContain("[Simulated ] Step 1, Step one (lines 3-9)");
    expect(text).toMatch(
      /^\[Unresolved\] Step 2, Step two \(lines 10-15\) +\(resource: dep-x\)$/m
    );
  });

  it("never shows the internal step id", () => {
    for (const trace of [completedTrace, blockedTrace]) {
      expect(buildReportText(makeEntry(trace))).not.toMatch(/step-\d+/);
    }
  });

  it("names the blocked step in the form of the dead step sentence, and the missing dependency", () => {
    const text = buildReportText(makeEntry(blockedTrace));
    expect(text).toContain("Runbook : Test Runbook");
    expect(text).toContain("Revision: def456");
    expect(text).toContain("At      : Step 2, Step two (lines 10-15)");
    expect(text).toContain("  - dep-x (resource)");
  });

  it("says all steps completed for a completed trace, with no Blocked section", () => {
    const text = buildReportText(makeEntry(completedTrace));
    expect(text).toContain("All steps completed. No missing dependencies found.");
    expect(text).not.toContain("Blocked:");
  });

  it("gives the same text for the same entry", () => {
    const entry = makeEntry(blockedTrace);
    expect(buildReportText(entry)).toBe(buildReportText(entry));
  });
});

describe("reportFileName", () => {
  it("contains only letters, digits, dots, and hyphens", () => {
    const entry = makeEntry(completedTrace);
    const name = reportFileName(entry);
    expect(name).toMatch(/^[a-zA-Z0-9.\-]+$/);
  });

  it("ends with .txt", () => {
    const entry = makeEntry(completedTrace);
    expect(reportFileName(entry)).toMatch(/\.txt$/);
  });
});
