import { describe, expect, it } from "vitest";
import { runRehearsal } from "../src/rehearsal.js";
import type { Scenario, Step } from "../src/model.js";

const makeStep = (
  id: string,
  title: string,
  startLine: number,
  deps: Array<{ name: string; kind: "resource" | "assumption" }> = [],
): Step => ({
  id,
  title,
  sourceLines: { startLine, endLine: startLine + 2 },
  requiredDependencies: deps,
});

const emptyScenario: Scenario = {
  name: "empty",
  availableResources: [],
  confirmedAssumptions: [],
};

const fullScenario: Scenario = {
  name: "full",
  availableResources: ["disk-ok", "network-ok"],
  confirmedAssumptions: ["host-reachable", "user-is-admin"],
};

describe("runRehearsal", () => {
  it("empty step list → outcome completed, empty entries, blockedAt null", () => {
    const trace = runRehearsal([], emptyScenario, "rev-abc");
    expect(trace.outcome).toBe("completed");
    expect(trace.entries).toHaveLength(0);
    expect(trace.blockedAt).toBeNull();
  });

  it("all dependencies satisfied → all steps Simulated, outcome completed", () => {
    const steps: Step[] = [
      makeStep("step-1", "Check disk", 1, [{ name: "disk-ok", kind: "resource" }]),
      makeStep("step-4", "Check network", 4, [{ name: "network-ok", kind: "resource" }]),
    ];
    const trace = runRehearsal(steps, fullScenario, "rev-1");
    expect(trace.outcome).toBe("completed");
    expect(trace.blockedAt).toBeNull();
    const simulated = trace.entries.filter((e) => e.label === "Simulated");
    expect(simulated).toHaveLength(2);
  });

  it("resource dependency → Observed entry before the step Simulated entry", () => {
    const steps: Step[] = [
      makeStep("step-1", "Check disk", 1, [{ name: "disk-ok", kind: "resource" }]),
    ];
    const trace = runRehearsal(steps, fullScenario, "rev-1");
    const idx_observed = trace.entries.findIndex(
      (e) => e.label === "Observed" && e.dependencyName === "disk-ok",
    );
    const idx_simulated = trace.entries.findIndex(
      (e) => e.label === "Simulated" && e.stepId === "step-1",
    );
    expect(idx_observed).toBeGreaterThanOrEqual(0);
    expect(idx_simulated).toBeGreaterThan(idx_observed);
  });

  it("assumption dependency → Assumed entry before the step Simulated entry", () => {
    const steps: Step[] = [
      makeStep("step-1", "Verify host", 1, [{ name: "host-reachable", kind: "assumption" }]),
    ];
    const trace = runRehearsal(steps, fullScenario, "rev-1");
    const idx_assumed = trace.entries.findIndex(
      (e) => e.label === "Assumed" && e.dependencyName === "host-reachable",
    );
    const idx_simulated = trace.entries.findIndex(
      (e) => e.label === "Simulated" && e.stepId === "step-1",
    );
    expect(idx_assumed).toBeGreaterThanOrEqual(0);
    expect(idx_simulated).toBeGreaterThan(idx_assumed);
  });

  it("first step blocks → outcome blocked, blockedAt step 1, no Simulated entries", () => {
    const steps: Step[] = [
      makeStep("step-1", "Need something missing", 1, [{ name: "missing-dep", kind: "resource" }]),
      makeStep("step-4", "Second step", 4),
    ];
    const trace = runRehearsal(steps, emptyScenario, "rev-1");
    expect(trace.outcome).toBe("blocked");
    expect(trace.blockedAt).not.toBeNull();
    expect(trace.blockedAt!.stepId).toBe("step-1");
    const simulated = trace.entries.filter((e) => e.label === "Simulated");
    expect(simulated).toHaveLength(0);
  });

  it("middle step blocks → earlier steps Simulated, blocked has Unresolved, later absent", () => {
    const steps: Step[] = [
      makeStep("step-1", "First step", 1),
      makeStep("step-4", "Middle step", 4, [{ name: "missing", kind: "resource" }]),
      makeStep("step-7", "Third step", 7),
    ];
    const trace = runRehearsal(steps, emptyScenario, "rev-1");
    expect(trace.outcome).toBe("blocked");

    // Earlier step should be Simulated
    expect(trace.entries.some((e) => e.stepId === "step-1" && e.label === "Simulated")).toBe(true);

    // Blocked step has Unresolved
    expect(trace.entries.some((e) => e.stepId === "step-4" && e.label === "Unresolved")).toBe(true);

    // Third step is absent entirely
    expect(trace.entries.some((e) => e.stepId === "step-7")).toBe(false);
  });

  it("multiple missing dependencies → blockedAt.missingDependencies contains all", () => {
    const steps: Step[] = [
      makeStep("step-1", "Need many things", 1, [
        { name: "dep-a", kind: "resource" },
        { name: "dep-b", kind: "resource" },
        { name: "dep-c", kind: "assumption" },
      ]),
    ];
    const trace = runRehearsal(steps, emptyScenario, "rev-1");
    expect(trace.outcome).toBe("blocked");
    expect(trace.blockedAt!.missingDependencies).toHaveLength(3);
    const names = trace.blockedAt!.missingDependencies.map((d) => d.name);
    expect(names).toContain("dep-a");
    expect(names).toContain("dep-b");
    expect(names).toContain("dep-c");
  });

  it("trace.revisionId equals the passed-in revisionId", () => {
    const trace = runRehearsal([], emptyScenario, "my-revision-id");
    expect(trace.revisionId).toBe("my-revision-id");
  });

  it("running the same input twice returns deep-equal traces", () => {
    const steps: Step[] = [
      makeStep("step-1", "Step A", 1, [{ name: "disk-ok", kind: "resource" }]),
      makeStep("step-4", "Step B", 4, [{ name: "host-reachable", kind: "assumption" }]),
    ];
    const t1 = runRehearsal(steps, fullScenario, "rev-x");
    const t2 = runRehearsal(steps, fullScenario, "rev-x");
    expect(t1).toEqual(t2);
  });

  it("does not mutate the input steps array", () => {
    const steps: Step[] = [makeStep("step-1", "Step A", 1)];
    const original = JSON.stringify(steps);
    runRehearsal(steps, emptyScenario, "rev-1");
    expect(JSON.stringify(steps)).toBe(original);
  });

  it("does not mutate the input scenario", () => {
    const scenario: Scenario = {
      name: "test",
      availableResources: ["r1"],
      confirmedAssumptions: ["a1"],
    };
    const original = JSON.stringify(scenario);
    runRehearsal([], scenario, "rev-1");
    expect(JSON.stringify(scenario)).toBe(original);
  });
});

// Counterexample from P-5 fast-check seed 666329751:
// One step (step-162) requires [a (resource), a0 (resource)].
// Scenario has availableResources: [a], confirmedAssumptions: [].
// The step emits Observed for "a" (satisfied), then Unresolved for "a0" (missing).
// Entries before the first Unresolved include the Observed entry for the blocked
// step itself, while a rehearsal of the zero pre-block steps has empty entries.
// The correct invariant is not "entries before Unresolved equal pre-block entries"
// but "entries whose stepId is a pre-block step equal pre-block entries".
describe("P-5 counterexample: partially satisfied first step", () => {
  it("emits Observed then Unresolved for a step with one satisfied and one missing dep", () => {
    const step: Step = {
      id: "step-162",
      title: "Step 162",
      sourceLines: { startLine: 162, endLine: 164 },
      requiredDependencies: [
        { name: "a", kind: "resource" },
        { name: "a0", kind: "resource" },
      ],
    };
    const scenario: Scenario = {
      name: "partial",
      availableResources: ["a"],
      confirmedAssumptions: [],
    };
    const trace = runRehearsal([step], scenario, "rev-p5");
    expect(trace.outcome).toBe("blocked");
    expect(trace.blockedAt).not.toBeNull();
    expect(trace.blockedAt?.stepId).toBe("step-162");
    // First entry: Observed for "a" (the satisfied dep).
    expect(trace.entries[0]).toMatchObject({ label: "Observed", dependencyName: "a" });
    // Second entry: Unresolved for "a0" (the missing dep).
    expect(trace.entries[1]).toMatchObject({ label: "Unresolved", dependencyName: "a0" });
    expect(trace.entries).toHaveLength(2);
  });
});

// The trace lists every step of the run, in order, with its lines, so the report can
// say "Step 3, Title (lines 33-39)" from the trace alone.
describe("trace.steps", () => {
  const steps: Step[] = [
    makeStep("step-1", "First step", 1),
    makeStep("step-4", "Middle step", 4, [{ name: "missing", kind: "resource" }]),
    makeStep("step-7", "Third step", 7),
  ];

  it("lists every step of a completed run in order, with its title and lines", () => {
    const trace = runRehearsal([steps[0] as Step, steps[2] as Step], emptyScenario, "rev-1");
    expect(trace.outcome).toBe("completed");
    expect(trace.steps).toEqual([
      { id: "step-1", title: "First step", sourceLines: { startLine: 1, endLine: 3 } },
      { id: "step-7", title: "Third step", sourceLines: { startLine: 7, endLine: 9 } },
    ]);
  });

  it("lists the steps after the blocked one too, so numbers follow the document", () => {
    const trace = runRehearsal(steps, emptyScenario, "rev-1");
    expect(trace.outcome).toBe("blocked");
    expect(trace.steps?.map((s) => s.id)).toEqual(["step-1", "step-4", "step-7"]);
    expect(trace.steps?.[1]?.sourceLines).toEqual({ startLine: 4, endLine: 6 });
    expect(trace.entries.some((e) => e.stepId === "step-7")).toBe(false);
  });

  it("is empty for an empty run", () => {
    expect(runRehearsal([], emptyScenario, "rev-1").steps).toEqual([]);
  });
});
