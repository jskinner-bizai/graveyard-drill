// report.test.ts: verify that buildReportText equals generateReport for a shown trace.

import { describe, it, expect } from "vitest";
import { generateReport } from "@graveyard-drill/engine";
import { buildReportText, reportFileName } from "../src/report.js";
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
  it("equals generateReport for a completed trace", () => {
    const entry = makeEntry(completedTrace);
    expect(buildReportText(entry)).toBe(generateReport(completedTrace, meta));
  });

  it("equals generateReport for a blocked trace", () => {
    const entry = makeEntry(blockedTrace);
    const blockedMeta: ReportMetadata = { ...meta, scenarioName: "blocked-scenario" };
    const entryBlocked: HistoryEntry = { ...entry, trace: blockedTrace, meta: blockedMeta };
    expect(buildReportText(entryBlocked)).toBe(generateReport(blockedTrace, blockedMeta));
  });

  it("contains the disclaimer", () => {
    const entry = makeEntry(completedTrace);
    expect(buildReportText(entry)).toContain("does not mean");
    expect(buildReportText(entry)).toContain("production is safe");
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
