// reducer.ts: pure SessionState reducer.
// No mutation of input state, no I/O, no DOM access.

import { parseRunbook, runRehearsal } from "@graveyard-drill/engine";
import type { Dependency, ParsedStep, ReportMetadata, Scenario, Step, Trace } from "@graveyard-drill/engine";
import { extractDependencies } from "../extractor/dependencyExtractor.js";
import type { Action, HistoryEntry, ReviewedStep, SessionState } from "./types.js";
import { selectCurrentScenario, selectCurrentSteps } from "./selectors.js";

export const initialState: SessionState = {
  stage: "import",
  rawText: "",
  parsed: null,
  reviewedSteps: [],
  scenarioName: "unnamed scenario",
  scenarioResources: {},
  scenarioAssumptions: {},
  currentTrace: null,
  currentMeta: null,
  history: [],
  viewingRun: null,
};

// Build a ReviewedStep from a ParsedStep.
function buildReviewedStep(parsed: ParsedStep): ReviewedStep {
  return {
    parsed,
    proposals: extractDependencies(parsed),
    confirmed: [],
    reviewed: false,
  };
}

// Merge scenario resource/assumption maps after a new parse.
// Keep existing names, add new names as false, drop names no longer present.
function mergeToggleMap(
  existing: Record<string, boolean>,
  newNames: string[]
): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  for (const name of newNames) {
    const existingVal = existing[name];
    result[name] = existingVal === true;
  }
  return result;
}

// Build a new HistoryEntry from the current state and the trace result.
function buildHistoryEntry(
  state: SessionState,
  steps: Step[],
  scenario: Scenario,
  trace: Trace
): HistoryEntry {
  const revisionId = state.parsed !== null ? state.parsed.revisionId : "";
  const meta: ReportMetadata = {
    runbookTitle:
      state.parsed !== null
        ? (state.parsed.steps[0]?.title ?? "Untitled")
        : "Untitled",
    scenarioName: scenario.name,
    totalSteps: steps.length,
  };
  return {
    runNumber: state.history.length + 1,
    rawText: state.rawText,
    revisionId,
    steps,
    scenario,
    trace,
    meta,
  };
}

export function reduce(state: SessionState, action: Action): SessionState {
  switch (action.type) {
    case "SET_RAW_TEXT": {
      return { ...state, rawText: action.text };
    }

    case "SUBMIT_IMPORT": {
      if (state.rawText.trim().length === 0) {
        return state;
      }
      const parsed = parseRunbook(state.rawText);
      const reviewedSteps = parsed.steps.map(buildReviewedStep);

      // Collect all dep names after building reviewed steps from proposals
      // (proposals not yet confirmed, but we seed the maps from confirmed once accepted)
      // On SUBMIT_IMPORT, seed from new proposals; maps will be updated on ACCEPT_ALL_PROPOSALS too.
      // For the resource/assumption maps: keep existing toggles for names still present.
      const allResourceNames = collectNamesFromProposalsAndConfirmed(reviewedSteps, "resource");
      const allAssumptionNames = collectNamesFromProposalsAndConfirmed(reviewedSteps, "assumption");

      const scenarioResources = mergeToggleMap(state.scenarioResources, allResourceNames);
      const scenarioAssumptions = mergeToggleMap(state.scenarioAssumptions, allAssumptionNames);

      return {
        ...state,
        stage: "review",
        parsed,
        reviewedSteps,
        scenarioResources,
        scenarioAssumptions,
      };
    }

    case "ACCEPT_DEPENDENCY": {
      const reviewedSteps = state.reviewedSteps.map((rs) => {
        if (rs.parsed.id !== action.stepId) return rs;
        // Check if already in confirmed
        const alreadyConfirmed = rs.confirmed.some(
          (d) => d.name === action.dep.name && d.kind === action.dep.kind
        );
        if (alreadyConfirmed) return rs;
        return { ...rs, confirmed: [...rs.confirmed, action.dep] };
      });
      return { ...state, reviewedSteps };
    }

    case "REMOVE_DEPENDENCY": {
      const reviewedSteps = state.reviewedSteps.map((rs) => {
        if (rs.parsed.id !== action.stepId) return rs;
        return {
          ...rs,
          confirmed: rs.confirmed.filter(
            (d) => !(d.name === action.dep.name && d.kind === action.dep.kind)
          ),
        };
      });
      return { ...state, reviewedSteps };
    }

    case "RENAME_DEPENDENCY": {
      const reviewedSteps = state.reviewedSteps.map((rs) => {
        if (rs.parsed.id !== action.stepId) return rs;
        return {
          ...rs,
          confirmed: rs.confirmed.map((d) =>
            d.name === action.oldName ? action.newDep : d
          ),
        };
      });
      return { ...state, reviewedSteps };
    }

    case "ADD_DEPENDENCY": {
      const reviewedSteps = state.reviewedSteps.map((rs) => {
        if (rs.parsed.id !== action.stepId) return rs;
        return { ...rs, confirmed: [...rs.confirmed, action.dep] };
      });
      return { ...state, reviewedSteps };
    }

    case "MARK_STEP_REVIEWED": {
      const reviewedSteps = state.reviewedSteps.map((rs) => {
        if (rs.parsed.id !== action.stepId) return rs;
        return { ...rs, reviewed: true };
      });
      return { ...state, reviewedSteps };
    }

    case "ACCEPT_ALL_PROPOSALS": {
      const reviewedSteps = state.reviewedSteps.map((rs): ReviewedStep => {
        const newDeps: Dependency[] = rs.proposals.map((p) => ({
          name: p.name,
          kind: p.kind,
        }));
        // Merge: keep existing confirmed, add proposals not already in confirmed
        const merged = [...rs.confirmed];
        for (const nd of newDeps) {
          const exists = merged.some((d) => d.name === nd.name && d.kind === nd.kind);
          if (!exists) {
            merged.push(nd);
          }
        }
        return { ...rs, confirmed: merged, reviewed: true };
      });
      return { ...state, reviewedSteps, stage: "review" };
    }

    case "ADVANCE_TO_SCENARIO": {
      return { ...state, stage: "scenario" };
    }

    case "SET_SCENARIO_NAME": {
      return { ...state, scenarioName: action.name };
    }

    case "TOGGLE_RESOURCE": {
      const current = state.scenarioResources[action.name];
      return {
        ...state,
        scenarioResources: {
          ...state.scenarioResources,
          [action.name]: !current,
        },
      };
    }

    case "TOGGLE_ASSUMPTION": {
      const current = state.scenarioAssumptions[action.name];
      return {
        ...state,
        scenarioAssumptions: {
          ...state.scenarioAssumptions,
          [action.name]: !current,
        },
      };
    }

    case "RUN_REHEARSAL": {
      if (state.parsed === null) return state;
      const steps = selectCurrentSteps(state);
      const scenario = selectCurrentScenario(state);
      const trace = runRehearsal(steps, scenario, state.parsed.revisionId);
      const entry = buildHistoryEntry(state, steps, scenario, trace);
      const meta = entry.meta;
      const history = [...state.history, entry];
      const stage = trace.outcome === "blocked" ? "dead-step" : "rehearsal";
      return {
        ...state,
        stage,
        currentTrace: trace,
        currentMeta: meta,
        history,
        viewingRun: null,
      };
    }

    case "REPLAY": {
      if (state.parsed === null) return state;
      const steps = selectCurrentSteps(state);
      const scenario = selectCurrentScenario(state);
      const trace = runRehearsal(steps, scenario, state.parsed.revisionId);
      const entry = buildHistoryEntry(state, steps, scenario, trace);
      const meta = entry.meta;
      const history = [...state.history, entry];
      const stage = trace.outcome === "blocked" ? "dead-step" : "rehearsal";
      return {
        ...state,
        stage,
        currentTrace: trace,
        currentMeta: meta,
        history,
        viewingRun: null,
      };
    }

    case "SELECT_HISTORY_ENTRY": {
      return { ...state, viewingRun: action.runNumber };
    }

    case "RETURN_TO_IMPORT": {
      return {
        ...state,
        stage: "import",
      };
    }

    case "RETURN_TO_REVIEW": {
      return {
        ...state,
        stage: "review",
      };
    }

    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

// Helper: collect dep names from both proposals AND confirmed in reviewed steps.
// Used when seeding toggle maps after SUBMIT_IMPORT.
function collectNamesFromProposalsAndConfirmed(
  reviewedSteps: ReviewedStep[],
  kind: "resource" | "assumption"
): string[] {
  const seen = new Set<string>();
  for (const rs of reviewedSteps) {
    for (const p of rs.proposals) {
      if (p.kind === kind) {
        seen.add(p.name);
      }
    }
    for (const d of rs.confirmed) {
      if (d.kind === kind) {
        seen.add(d.name);
      }
    }
  }
  return Array.from(seen);
}

