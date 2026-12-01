// report.test.ts: the exported report text and its file name.

import { describe, it, expect } from "vitest";
import { buildReportText, reportFileName } from "../src/report.js";
import { REHEARSAL_DISCLAIMER, REPORT_TITLE } from "../src/copy.js";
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
  it("starts with the title from copy.ts, which uses a colon", () => {
    const text = buildReportText(makeEntry(completedTrace));
    expect(REPORT_TITLE).toBe("Graveyard Drill: Rehearsal Report");
    expect(text.split("\n")[0]).toBe(REPORT_TITLE);
  });

  it("carries the disclaimer sentence from copy.ts on one line", () => {
    for (const trace of [completedTrace, blockedTrace]) {
      const lines = buildReportText(makeEntry(trace)).split("\n");
      expect(lines).toContain(REHEARSAL_DISCLAIMER);
    }
    expect(REHEARSAL_DISCLAIMER).toBe("A passing rehearsal does not mean production is safe.");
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

  it("lists the trace entries, with the dependency on entries that have one", () => {
    const text = buildReportText(makeEntry(blockedTrace));
    expect(text).toContain('[Simulated ] step-1   "Step one"');
    expect(text).toContain('[Unresolved] step-2   "Step two"');
    expect(text).toContain("(resource: dep-x)");
  });

  it("names the blocked step, its source lines and the missing dependency", () => {
    const text = buildReportText(makeEntry(blockedTrace));
    expect(text).toContain("Runbook : Test Runbook");
    expect(text).toContain("Revision: def456");
    expect(text).toContain("Step    : step-2");
    expect(text).toContain("Title   : Step two");
    expect(text).toContain("Lines   : 10-15");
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
