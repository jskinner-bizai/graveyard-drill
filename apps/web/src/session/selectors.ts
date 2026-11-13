// selectors.ts: pure derived-data selectors over SessionState.
// No side effects. No React imports.

import type { Scenario, Step, Trace } from "@graveyard-drill/engine";
import type { HistoryEntry, ReviewedStep, SessionState } from "./types.js";

export function selectReviewedSteps(state: SessionState): ReviewedStep[] {
  return state.reviewedSteps;
}

export function selectAllReviewed(state: SessionState): boolean {
  if (state.reviewedSteps.length === 0) return false;
  return state.reviewedSteps.every((rs) => rs.reviewed);
}

export function selectUnreviewedCount(state: SessionState): number {
  return state.reviewedSteps.filter((rs) => !rs.reviewed).length;
}

export function selectDependencyNames(
  state: SessionState
): { resources: string[]; assumptions: string[] } {
  const resources = new Set<string>();
  const assumptions = new Set<string>();
  for (const rs of state.reviewedSteps) {
    if (!rs.reviewed) continue;
    for (const dep of rs.confirmed) {
      if (dep.kind === "resource") {
        resources.add(dep.name);
      } else {
        assumptions.add(dep.name);
      }
    }
  }
  return {
    resources: Array.from(resources),
    assumptions: Array.from(assumptions),
  };
}

export function selectCurrentScenario(state: SessionState): Scenario {
  const availableResources: string[] = [];
  const confirmedAssumptions: string[] = [];

  for (const [name, toggled] of Object.entries(state.scenarioResources)) {
    if (toggled) {
      availableResources.push(name);
    }
  }
  for (const [name, toggled] of Object.entries(state.scenarioAssumptions)) {
    if (toggled) {
      confirmedAssumptions.push(name);
    }
  }

  const name =
    state.scenarioName.trim().length > 0
      ? state.scenarioName.trim()
      : "unnamed scenario";

  return { name, availableResources, confirmedAssumptions };
}

export function selectCurrentSteps(state: SessionState): Step[] {
  return state.reviewedSteps
    .filter((rs) => rs.reviewed)
    .map((rs) => ({
      id: rs.parsed.id,
      title: rs.parsed.title,
      sourceLines: rs.parsed.sourceLines,
      requiredDependencies: rs.confirmed,
    }));
}

export function selectCurrentTrace(state: SessionState): Trace | null {
  return state.currentTrace;
}

// Returns history newest-first. Does not mutate state.history.
export function selectHistory(state: SessionState): HistoryEntry[] {
  return state.history.slice().reverse();
}

/**
 * Derive the lantern target element id from the current state.
 * This value is NEVER stored in SessionState; it is computed fresh on every call.
 *
 * Lantern target table (from design.md):
 *   import    text empty                    -> textarea#runbook-input
 *   import    text present                  -> button#submit-import
 *   review    any step not reviewed         -> button#accept-all-proposals
 *   review    all steps reviewed            -> button#advance-to-scenario
 *   scenario  (any)                         -> button#run-rehearsal
 *   rehearsal completed, viewing latest     -> button#edit-runbook
 *   rehearsal blocked, viewing latest       -> button#view-dead-step
 *   dead-step (any)                         -> button#edit-runbook
 *   history   (any)                         -> button#edit-runbook
 */
export function selectLanternTarget(state: SessionState): string {
  switch (state.stage) {
    case "import": {
      if (state.rawText.trim().length === 0) {
        return "runbook-input";
      }
      return "submit-import";
    }

    case "review": {
      const allReviewed =
        state.reviewedSteps.length > 0 &&
        state.reviewedSteps.every((rs) => rs.reviewed);
      if (allReviewed) {
        return "advance-to-scenario";
      }
      return "accept-all-proposals";
    }

    case "scenario": {
      return "run-rehearsal";
    }

    case "rehearsal": {
      if (
        state.currentTrace !== null &&
        state.currentTrace.outcome === "blocked"
      ) {
        return "view-dead-step";
      }
      return "edit-runbook";
    }

    case "dead-step": {
      return "edit-runbook";
    }

    case "history": {
      return "edit-runbook";
    }

    default: {
      const _exhaustive: never = state.stage;
      return _exhaustive;
    }
  }
}
