// snapshot.test.ts: regression tests for the outside review of 2026-12-02.
// F8: a trace is a snapshot of the run, whatever the caller does to its input after.
// F18: the blocked section names the step as US-6.8 says, with no step id (US-6.3).
// Everything here goes through the public API.

import { describe, expect, it } from "vitest";
import { generateReport, runRehearsal } from "@graveyard-drill/engine";
import type { Scenario, Step } from "@graveyard-drill/engine";

const scenario: Scenario = {
  name: "snapshot-scenario",
  availableResources: [],
  confirmedAssumptions: [],
};

function makeSteps(): Step[] {
  return [
    {
      id: "step-1",
      title: "Open the gate",
      sourceLines: { startLine: 1, endLine: 5 },
      requiredDependencies: [{ name: "gate-key", kind: "resource" }],
    },
  ];
}

const meta = { runbookTitle: "Gate", scenarioName: "snapshot-scenario", totalSteps: 1 };

describe("F8: the trace is a snapshot", () => {
  it("editing the caller's steps after the run changes neither the trace nor the report", () => {
    const steps = makeSteps();
    const trace = runRehearsal(steps, scenario, "rev-snap");
    const before = JSON.stringify(trace);
    const reportBefore = generateReport(trace, meta);

    // The caller edits its own objects after the run.
    const step = steps[0];
    if (step === undefined) throw new Error("test setup");
    step.sourceLines.startLine = 900;
    step.sourceLines.endLine = 901;
    const dep = step.requiredDependencies[0];
    if (dep === undefined) throw new Error("test setup");
    dep.name = "renamed-after-the-run";

    expect(JSON.stringify(trace)).toBe(before);
    expect(generateReport(trace, meta)).toBe(reportBefore);
  });

  it("the Unresolved entry and the missing list of one trace agree after the caller edits its input", () => {
    const steps = makeSteps();
    const trace = runRehearsal(steps, scenario, "rev-snap");
    const dep = steps[0]?.requiredDependencies[0];
    if (dep === undefined) throw new Error("test setup");
    dep.name = "somebody-else";

    const unresolved = trace.entries.filter((e) => e.label === "Unresolved");
    const missing = trace.blockedAt?.missingDependencies ?? [];
    expect(unresolved.map((e) => e.dependencyName)).toEqual(["gate-key"]);
    expect(missing.map((d) => d.name)).toEqual(["gate-key"]);
    const report = generateReport(trace, meta);
    expect(report).toContain("(resource: gate-key)");
    expect(report).toContain("  - gate-key (resource)");
    expect(report).not.toContain("somebody-else");
  });

  it("the trace holds no object that the caller also holds", () => {
    const steps = makeSteps();
    const trace = runRehearsal(steps, scenario, "rev-snap");
    const step = steps[0];
    if (step === undefined) throw new Error("test setup");
    expect(trace.blockedAt?.sourceLines).not.toBe(step.sourceLines);
    expect(trace.blockedAt?.missingDependencies[0]).not.toBe(step.requiredDependencies[0]);
    expect(trace.steps?.[0]?.sourceLines).not.toBe(step.sourceLines);
  });
});

describe("F18: US-6.3 and US-6.8 are one rule", () => {
  it("the blocked section names the step by number, title and lines, and no report text holds a step id", () => {
    const trace = runRehearsal(makeSteps(), scenario, "rev-snap");
    const report = generateReport(trace, meta);
    expect(report).toContain("At      : Step 1, Open the gate (lines 1-5)");
    expect(report).not.toMatch(/step-\d+/);
  });
});
