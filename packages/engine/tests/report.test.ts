import { describe, expect, it } from "vitest";
import { generateReport } from "../src/report.js";
import type { ReportMetadata, Trace } from "../src/model.js";

const completedTrace: Trace = {
  revisionId: "abc123def456abc1",
  scenarioName: "nominal-path",
  outcome: "completed",
  entries: [
    { label: "Observed", stepId: "step-4", stepTitle: "Check disk space", dependencyName: "disk-space-ok", dependencyKind: "resource" },
    { label: "Assumed", stepId: "step-4", stepTitle: "Check disk space", dependencyName: "host-reachable", dependencyKind: "assumption" },
    { label: "Simulated", stepId: "step-4", stepTitle: "Check disk space" },
  ],
  blockedAt: null,
  steps: [{ id: "step-4", title: "Check disk space", sourceLines: { startLine: 4, endLine: 11 } }],
};

// Three steps in the run. The third was never reached.
const blockedTrace: Trace = {
  revisionId: "deadbeefdeadbeef",
  scenarioName: "degraded-env",
  outcome: "blocked",
  entries: [
    { label: "Simulated", stepId: "step-1", stepTitle: "Pre-flight checks" },
    { label: "Unresolved", stepId: "step-9", stepTitle: "Restart service", dependencyName: "systemd-available", dependencyKind: "resource" },
  ],
  blockedAt: {
    stepId: "step-9",
    sourceLines: { startLine: 42, endLine: 47 },
    missingDependencies: [{ name: "systemd-available", kind: "resource" }],
  },
  steps: [
    { id: "step-1", title: "Pre-flight checks", sourceLines: { startLine: 1, endLine: 8 } },
    { id: "step-9", title: "Restart service", sourceLines: { startLine: 42, endLine: 47 } },
    { id: "step-48", title: "Verify the service", sourceLines: { startLine: 48, endLine: 55 } },
  ],
};

// The same trace as a hand built one, without steps.
const blockedTraceWithoutSteps: Trace = {
  revisionId: blockedTrace.revisionId,
  scenarioName: blockedTrace.scenarioName,
  outcome: blockedTrace.outcome,
  entries: blockedTrace.entries,
  blockedAt: blockedTrace.blockedAt,
};

const meta: ReportMetadata = {
  runbookTitle: "Database Failover",
  scenarioName: "nominal-path",
  totalSteps: 6,
};

const SAFETY_SENTENCE = "A passing rehearsal does not mean production is safe.";

describe("generateReport", () => {
  it("completed trace contains revisionId, scenario name, 'All steps completed', disclaimer, no Blocked section", () => {
    const report = generateReport(completedTrace, meta);
    expect(report).toContain("abc123def456abc1");
    expect(report).toContain("nominal-path");
    expect(report).toContain("All steps completed");
    expect(report).toContain("simulation only");
    expect(report).toContain("Outcome:");
    expect(report).not.toContain("Blocked:");
  });

  it("blocked trace names the blocked step by number, title and lines, and lists the missing dependency, with the disclaimer", () => {
    const report = generateReport(blockedTrace, { ...meta, scenarioName: "degraded-env" });
    expect(report).toContain("simulation only");
    expect(report).toContain("Blocked:");
    expect(report).toContain("At      : Step 2, Restart service (lines 42-47)");
    expect(report).toContain("Missing :");
    expect(report).toContain("  - systemd-available (resource)");
    expect(report).toContain("systemd-available");
  });

  it("starts with the title, which has a colon, and an underline as long as the title", () => {
    for (const trace of [completedTrace, blockedTrace]) {
      const lines = generateReport(trace, meta).split("\n");
      expect(lines[0]).toBe("Graveyard Drill: Rehearsal Report");
      expect(lines[1]).toBe("=".repeat("Graveyard Drill: Rehearsal Report".length));
    }
  });

  it("each trace entry appears with the correct label prefix", () => {
    const report = generateReport(completedTrace, meta);
    expect(report).toContain("[Observed  ]");
    expect(report).toContain("[Assumed   ]");
    expect(report).toContain("[Simulated ]");
  });

  it("Unresolved label appears for blocked trace", () => {
    const report = generateReport(blockedTrace, { ...meta, scenarioName: "degraded-env" });
    expect(report).toContain("[Unresolved]");
  });

  it("same input gives the same output (purity)", () => {
    const r1 = generateReport(completedTrace, meta);
    const r2 = generateReport(completedTrace, meta);
    expect(r1).toBe(r2);
  });

  it("report includes runbook title and total step count", () => {
    const report = generateReport(completedTrace, meta);
    expect(report).toContain("Database Failover");
    expect(report).toContain("Steps   : 6");
  });

  it("report never claims passing rehearsal means production is safe", () => {
    const report = generateReport(completedTrace, meta);
    const lower = report.toLowerCase();
    // The disclaimer must assert simulation-only status
    expect(lower).toContain("simulation only");
    // Every occurrence of "production is safe" must be preceded by a negation
    const occurrences = [...lower.matchAll(/production is safe/g)];
    expect(occurrences).toHaveLength(1);
    for (const match of occurrences) {
      const preceding = lower.slice(Math.max(0, match.index - 20), match.index);
      expect(preceding).toMatch(/does not mean\s*$/);
    }
    // Positive safety claims must not appear
    expect(lower).not.toMatch(/safe to (run|deploy|use) in production/);
    expect(lower).not.toMatch(/production[ -]ready/);
    expect(lower).not.toContain("production is verified");
    expect(lower).not.toContain("safe for production");
  });

  it("disclaimer is present in both completed and blocked reports, with the sentence on one line", () => {
    const completedReport = generateReport(completedTrace, meta);
    const blockedReport = generateReport(blockedTrace, { ...meta, scenarioName: "degraded-env" });
    for (const report of [completedReport, blockedReport]) {
      const lines = report.split("\n");
      expect(lines).toContain("Disclaimer:");
      expect(lines).toContain(SAFETY_SENTENCE);
    }
  });

  it("uses no double hyphen as a dash in any title, heading or separator", () => {
    for (const trace of [completedTrace, blockedTrace, blockedTraceWithoutSteps]) {
      expect(generateReport(trace, meta)).not.toContain("--");
    }
  });
});

describe("generateReport: steps are named by number, title and lines", () => {
  it("names every trace line of a completed run as Step N, Title (lines A-B), dependency after it", () => {
    const lines = generateReport(completedTrace, meta).split("\n");
    expect(lines).toContain(
      "[Observed  ] Step 1, Check disk space (lines 4-11)  (resource: disk-space-ok)"
    );
    expect(lines).toContain(
      "[Assumed   ] Step 1, Check disk space (lines 4-11)  (assumption: host-reachable)"
    );
    expect(lines).toContain("[Simulated ] Step 1, Check disk space (lines 4-11)");
  });

  it("numbers steps in document order and gives each its own lines", () => {
    const lines = generateReport(blockedTrace, meta).split("\n");
    expect(lines).toContain("[Simulated ] Step 1, Pre-flight checks (lines 1-8)");
    const unresolved = lines.find((line) => line.startsWith("[Unresolved]"));
    expect(unresolved).toMatch(
      /^\[Unresolved\] Step 2, Restart service \(lines 42-47\) +\(resource: systemd-available\)$/
    );
  });

  it("uses the same form as the dead step sentence on screen in the blocked section", () => {
    const report = generateReport(blockedTrace, meta);
    // "Step 2, Restart service (lines 42-47)" is the text of the sentence on screen, up to the comma.
    expect(report.split("\n")).toContain("At      : Step 2, Restart service (lines 42-47)");
  });

  it("never shows the internal step id", () => {
    for (const trace of [completedTrace, blockedTrace, blockedTraceWithoutSteps]) {
      const report = generateReport(trace, meta);
      expect(report).not.toMatch(/step-\d+/);
    }
  });

  it("drops the old Step, Title and Lines rows of the blocked section", () => {
    const report = generateReport(blockedTrace, meta);
    expect(report).not.toMatch(/^Step {4}:/m);
    expect(report).not.toMatch(/^Title {3}:/m);
    expect(report).not.toMatch(/^Lines {3}:/m);
  });

  it("numbers by first appearance and gives lines only to the blocked step when the trace has no steps", () => {
    const lines = generateReport(blockedTraceWithoutSteps, meta).split("\n");
    expect(lines).toContain("[Simulated ] Step 1, Pre-flight checks");
    const unresolved = lines.find((line) => line.startsWith("[Unresolved]"));
    expect(unresolved).toMatch(
      /^\[Unresolved\] Step 2, Restart service \(lines 42-47\) +\(resource: systemd-available\)$/
    );
    expect(lines).toContain("At      : Step 2, Restart service (lines 42-47)");
  });

  it("the same trace and metadata give the same text, and equal traces give equal text", () => {
    const copy: Trace = JSON.parse(JSON.stringify(blockedTrace)) as Trace;
    expect(generateReport(copy, meta)).toBe(generateReport(blockedTrace, meta));
  });
});
