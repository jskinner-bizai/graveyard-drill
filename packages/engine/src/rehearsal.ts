// rehearsal.ts: deterministic rehearsal engine.
// Synchronous, pure, no side effects, never throws for valid input.

import type {
  BlockedAt,
  Dependency,
  Scenario,
  Step,
  Trace,
  TraceEntry,
  TraceStep,
} from "./model.js";

/** Returns true if the dependency is satisfied by the scenario. */
function isSatisfied(dep: Dependency, scenario: Scenario): boolean {
  if (dep.kind === "resource") {
    return scenario.availableResources.includes(dep.name);
  }
  return scenario.confirmedAssumptions.includes(dep.name);
}

/**
 * Run a deterministic rehearsal of the given steps against the scenario.
 * The revisionId is passed through verbatim to the returned Trace.
 * Never throws; a blocked step is a normal result.
 */
export function runRehearsal(
  steps: Step[],
  scenario: Scenario,
  revisionId: string,
): Trace {
  const entries: TraceEntry[] = [];

  // Every step of the run, reached or not, so a reader of the trace can name a step by
  // its position and its lines. It adds no decision to the rehearsal.
  const traceSteps: TraceStep[] = steps.map((s) => ({
    id: s.id,
    title: s.title,
    sourceLines: { startLine: s.sourceLines.startLine, endLine: s.sourceLines.endLine },
  }));
  for (const step of steps) {
    const satisfied = step.requiredDependencies.filter((d) =>
      isSatisfied(d, scenario),
    );
    const missing = step.requiredDependencies.filter(
      (d) => !isSatisfied(d, scenario),
    );

    // Emit entries for satisfied dependencies first
    for (const dep of satisfied) {
      if (dep.kind === "assumption") {
        entries.push({
          label: "Assumed",
          stepId: step.id,
          stepTitle: step.title,
          dependencyName: dep.name,
          dependencyKind: dep.kind,
        });
      } else {
        entries.push({
          label: "Observed",
          stepId: step.id,
          stepTitle: step.title,
          dependencyName: dep.name,
          dependencyKind: dep.kind,
        });
      }
    }

    if (missing.length > 0) {
      // Emit Unresolved entries for each missing dependency
      for (const m of missing) {
        entries.push({
          label: "Unresolved",
          stepId: step.id,
          stepTitle: step.title,
          dependencyName: m.name,
          dependencyKind: m.kind,
        });
      }

      const blockedAt: BlockedAt = {
        stepId: step.id,
        // Snapshot (US-4.6): new objects, so a later edit by the caller cannot change
        // the trace.
        sourceLines: {
          startLine: step.sourceLines.startLine,
          endLine: step.sourceLines.endLine,
        },
        missingDependencies: missing.map((m) => ({ name: m.name, kind: m.kind })),
      };

      return {
        revisionId,
        scenarioName: scenario.name,
        outcome: "blocked",
        entries,
        blockedAt,
        steps: traceSteps,
      };
    }

    // All deps satisfied: step is simulated
    entries.push({
      label: "Simulated",
      stepId: step.id,
      stepTitle: step.title,
    });
  }

  return {
    revisionId,
    scenarioName: scenario.name,
    outcome: "completed",
    entries,
    blockedAt: null,
    steps: traceSteps,
  };
}
