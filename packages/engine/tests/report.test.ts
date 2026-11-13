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
};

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
};

const meta: ReportMetadata = {
  runbookTitle: "Database Failover",
  scenarioName: "nominal-path",
  totalSteps: 6,
};

describe("generateReport", () => {
  it("completed trace contains revisionId, scenario name, 'All steps completed', disclaimer, no Blocked section", () => {
    const report = generateReport(completedTrace, meta);
    expect(report).toContain("abc123def456abc1");
    expect(report).toContain("nominal-path");
    expect(report).toContain("All steps completed");
    expect(report).toContain("simulation only");
    expect(report).not.toContain("--- Blocked ---");
  });

  it("blocked trace contains stepId, source line range, missing dependency name and kind, disclaimer", () => {
    const report = generateReport(blockedTrace, { ...meta, scenarioName: "degraded-env" });
    expect(report).toContain("step-9");
    expect(report).toContain("42");
    expect(report).toContain("47");
    expect(report).toContain("systemd-available");
    expect(report).toContain("resource");
    expect(report).toContain("simulation only");
    expect(report).toContain("--- Blocked ---");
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

  it("same input → same output (purity)", () => {
    const r1 = generateReport(completedTrace, meta);
    const r2 = generateReport(completedTrace, meta);
    expect(r1).toBe(r2);
  });

  it("report includes runbook title and total step count", () => {
    const report = generateReport(completedTrace, meta);
    expect(report).toContain("Database Failover");
    expect(report).toContain("6");
  });

  it("report never claims passing rehearsal means production is safe", () => {
    const report = generateReport(completedTrace, meta);
    const lower = report.toLowerCase();
    // The disclaimer must assert simulation-only status
    expect(lower).toContain("simulation only");
    // Every occurrence of "production is safe" must be preceded by a negation
    const occurrences = [...lower.matchAll(/production is safe/g)];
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

  it("disclaimer is present in both completed and blocked reports", () => {
    const completedReport = generateReport(completedTrace, meta);
    const blockedReport = generateReport(blockedTrace, { ...meta, scenarioName: "degraded-env" });
    expect(completedReport).toContain("--- Disclaimer ---");
    expect(blockedReport).toContain("--- Disclaimer ---");
  });
});
