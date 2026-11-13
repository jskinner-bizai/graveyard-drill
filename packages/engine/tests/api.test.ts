/**
 * api.test.ts — type-level smoke test for the public API surface.
 * Imports exclusively from the package name @graveyard-drill/engine.
 * Confirms that Trace, Scenario, and ParsedRunbook all compile and
 * can be constructed via the exported functions.
 */
import { describe, expect, it } from "vitest";
import {
  generateReport,
  parseRunbook,
  runRehearsal,
  computeRevisionId,
  computeRevisionIdSync,
} from "@graveyard-drill/engine";
import type {
  BlockedAt,
  Dependency,
  DependencyKind,
  ParsedRunbook,
  ParsedStep,
  ReportMetadata,
  Scenario,
  SourceRange,
  Step,
  Trace,
  TraceEntry,
  TraceLabel,
  TraceOutcome,
} from "@graveyard-drill/engine";

describe("Public API smoke test", () => {
  it("constructs a ParsedRunbook via parseRunbook", () => {
    const text = "## Connect to replica\n\nCheck host.\n\n## Promote replica\n\nRun promotion.";
    const runbook: ParsedRunbook = parseRunbook(text);
    expect(runbook.revisionId).toBeTruthy();
    expect(runbook.steps.length).toBeGreaterThan(0);
  });

  it("constructs a Scenario literal", () => {
    const scenario: Scenario = {
      name: "nominal",
      availableResources: ["replica-host"],
      confirmedAssumptions: ["network-ok"],
    };
    expect(scenario.name).toBe("nominal");
  });

  it("constructs a Trace via runRehearsal", () => {
    const scenario: Scenario = {
      name: "test",
      availableResources: ["disk-ok"],
      confirmedAssumptions: [],
    };
    const steps: Step[] = [
      {
        id: "step-1",
        title: "Check disk",
        sourceLines: { startLine: 1, endLine: 3 },
        requiredDependencies: [{ name: "disk-ok", kind: "resource" as DependencyKind }],
      },
    ];
    const trace: Trace = runRehearsal(steps, scenario, "rev-test-001");
    expect(trace.outcome).toBe("completed");
    expect(trace.revisionId).toBe("rev-test-001");
    expect(trace.blockedAt).toBeNull();
  });

  it("generates a report string from a Trace", () => {
    const scenario: Scenario = { name: "test", availableResources: [], confirmedAssumptions: [] };
    const trace: Trace = runRehearsal([], scenario, "rev-smoke");
    const meta: ReportMetadata = {
      runbookTitle: "Smoke Test Runbook",
      scenarioName: "test",
      totalSteps: 0,
    };
    const report: string = generateReport(trace, meta);
    expect(typeof report).toBe("string");
    expect(report.length).toBeGreaterThan(0);
  });

  it("computeRevisionId returns a promise resolving to a hex string", async () => {
    const id = await computeRevisionId("test text");
    expect(id).toMatch(/^[0-9a-f]{32}$/);
  });

  it("computeRevisionIdSync returns a hex string", () => {
    const id = computeRevisionIdSync("test text");
    expect(id).toMatch(/^[0-9a-f]{16}$/);
  });

  it("all exported types can be used in type positions (compile check)", () => {
    // These are type-only assignments — if they don't compile, the test fails at build time
    const _sourceRange: SourceRange = { startLine: 1, endLine: 1 };
    const _kind: DependencyKind = "resource";
    const _dep: Dependency = { name: "x", kind: "assumption" };
    const _label: TraceLabel = "Simulated";
    const _outcome: TraceOutcome = "completed";
    const _entry: TraceEntry = { label: "Simulated", stepId: "step-1", stepTitle: "T" };
    const _parsedStep: ParsedStep = {
      id: "step-1",
      title: "T",
      sourceLines: { startLine: 1, endLine: 1 },
      bodyText: "body",
    };
    const _blockedAt: BlockedAt = {
      stepId: "step-1",
      sourceLines: { startLine: 1, endLine: 1 },
      missingDependencies: [],
    };
    expect(_sourceRange).toBeTruthy();
    expect(_kind).toBe("resource");
    expect(_dep).toBeTruthy();
    expect(_label).toBe("Simulated");
    expect(_outcome).toBe("completed");
    expect(_entry).toBeTruthy();
    expect(_parsedStep).toBeTruthy();
    expect(_blockedAt).toBeTruthy();
  });
});
