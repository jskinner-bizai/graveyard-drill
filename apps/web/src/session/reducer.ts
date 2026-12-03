// reducer.ts: pure SessionState reducer.
// No mutation of input state, no I/O, no DOM access.
//
// Every action has a precondition (US-W3.9). It lives in eligibility.ts, one function per
// action, which the screens use to enable their buttons too (US-W1.12). When it does not
// hold, the reducer returns the same state object.

import { parseRunbook, runRehearsal } from "@graveyard-drill/engine";
import type { Dependency, ParsedStep, ReportMetadata, Scenario, Step, Trace } from "@graveyard-drill/engine";
import { extractDependencies } from "../extractor/dependencyExtractor.js";
import {
  cacheFlushRaw,
  dbFailoverRaw,
  CACHE_FLUSH_SCENARIO,
  DB_FAILOVER_SCENARIO,
} from "../fixtures.js";
import type { Action, HistoryEntry, ReviewedStep, SessionState } from "./types.js";
import { getToggle, mapFromNames, pruneToNames, withToggle, withToggles } from "./toggles.js";
import type { ToggleMap } from "./toggles.js";
import {
  selectAllSteps,
  selectCurrentScenario,
  selectHasParse,
  selectOpenProposals,
  selectParsedText,
  selectRunbookTitle,
} from "./selectors.js";
import {
  canAcceptAll,
  canAcceptDependency,
  canAddDependency,
  canAdvanceToScenario,
  canMarkStepReviewed,
  canRemoveDependency,
  canRenameDependency,
  canReplay,
  canReturnToReview,
  canRunRehearsal,
  canSelectHistoryEntry,
  canSetScenarioName,
  canSetText,
  canSubmitImport,
  canToggle,
  needsParse,
} from "./eligibility.js";

export const initialState: SessionState = {
  stage: "import",
  rawText: "",
  parsed: null,
  parsedText: null,
  reviewedSteps: [],
  scenarioName: "unnamed scenario",
  scenarioResources: {},
  scenarioAssumptions: {},
  currentTrace: null,
  currentMeta: null,
  history: [],
  viewingRun: null,
};

// Normalise line endings so the editor, line numbers, and revision id all describe the
// same text. CRLF, lone CR, U+2028 (line separator) and U+2029 (paragraph separator)
// become LF, the same breaks the engine parser splits on (W3, engine US-1.8).
function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n|[\r\u2028\u2029]/g, "\n");
}

// Build a ReviewedStep from a ParsedStep.
function buildReviewedStep(parsed: ParsedStep): ReviewedStep {
  return {
    parsed,
    proposals: extractDependencies(parsed),
    confirmed: [],
    reviewed: false,
    discarded: [],
    confirmedLines: {},
  };
}

// A dependency is identified by kind and name together. The key is used for the
// confirmedLines map. Same format as dependencyKey in selectors.ts.
function depKey(dep: Dependency): string {
  return `${dep.kind}:${dep.name}`;
}

function sameDep(a: Dependency, b: Dependency): boolean {
  return a.name === b.name && a.kind === b.kind;
}

// Add a dependency to a list unless the same name and kind is already there.
function addDep(list: Dependency[], dep: Dependency): Dependency[] {
  return list.some((d) => sameDep(d, dep)) ? list : [...list, dep];
}

// Keep only the toggles whose name and kind is a confirmed dependency of some step in
// this revision. An open proposal is not a checkbox and is not run, so it keeps no
// toggle alive. Ticks belong to confirmed dependencies only (US-W3.7). This runs on
// remove, rename, ADVANCE_TO_SCENARIO, RUN_REHEARSAL and REPLAY, so a requirement that
// is first accepted after the scenario screen was opened or a run was made starts
// unchecked. SUBMIT_IMPORT is the one place a tick is carried over a name that is not
// confirmed yet, so that a name accepted again after an edit keeps its tick. A remove or
// rename that is refused prunes nothing (W4).
function pruneToggles(state: SessionState): SessionState {
  return {
    ...state,
    scenarioResources: pruneToNames(
      state.scenarioResources,
      collectConfirmedNames(state.reviewedSteps, "resource")
    ),
    scenarioAssumptions: pruneToNames(
      state.scenarioAssumptions,
      collectConfirmedNames(state.reviewedSteps, "assumption")
    ),
  };
}

// Merge scenario resource/assumption maps after a new parse.
// Keep existing names, add new names as false, drop names no longer present.
function mergeToggleMap(existing: ToggleMap, newNames: string[]): ToggleMap {
  return mapFromNames(existing, newNames);
}

// Replace one step, leaving every other step object as it is.
function withStep(
  state: SessionState,
  stepId: string,
  change: (rs: ReviewedStep) => ReviewedStep
): SessionState {
  return {
    ...state,
    reviewedSteps: state.reviewedSteps.map((rs) => (rs.parsed.id === stepId ? change(rs) : rs)),
  };
}

// Build a new HistoryEntry from the current state and the trace result.
function buildHistoryEntry(
  state: SessionState,
  steps: Step[],
  scenario: Scenario,
  trace: Trace
): HistoryEntry {
  const revisionId = state.parsed !== null ? state.parsed.revisionId : "";
  const runbookTitle = selectRunbookTitle(state);
  const meta: ReportMetadata = {
    runbookTitle,
    scenarioName: scenario.name,
    totalSteps: steps.length,
  };
  return {
    runNumber: state.history.length + 1,
    // The text the steps were parsed from, so the stored text parses to its own
    // revision id whatever the editor holds (US-W1.10).
    rawText: selectParsedText(state),
    revisionId,
    steps,
    scenario,
    trace,
    meta,
  };
}

// The sample scenario of the fixture whose text this is exactly, or null. A document
// that is not exactly a fixture text has no sample scenario (US-W3.4).
function sampleScenarioFor(rawText: string): Scenario | null {
  if (rawText === normalizeLineEndings(cacheFlushRaw)) return CACHE_FLUSH_SCENARIO;
  if (rawText === normalizeLineEndings(dbFailoverRaw)) return DB_FAILOVER_SCENARIO;
  return null;
}

// Apply the sample scenario of an unchanged fixture once per revision id in this
// session: its name, and a tick for each of its names that is a confirmed dependency.
// The revision id is remembered, so a tick the user removed afterwards is not put back.
function seedSampleScenario(state: SessionState): SessionState {
  if (!selectHasParse(state) || state.parsed === null) return state;
  const text = selectParsedText(state);
  const sample = sampleScenarioFor(text);
  if (sample === null) return state;
  const revisionId = parseRunbook(text).revisionId;
  // The review must be of this very text.
  if (revisionId !== state.parsed.revisionId) return state;
  const seeded = state.seededRevisionIds ?? [];
  if (seeded.includes(revisionId)) return state;
  const resources = new Set(collectConfirmedNames(state.reviewedSteps, "resource"));
  const assumptions = new Set(collectConfirmedNames(state.reviewedSteps, "assumption"));
  return {
    ...state,
    scenarioName: sample.name,
    scenarioResources: withToggles(
      state.scenarioResources,
      sample.availableResources.filter((n) => resources.has(n)),
      true
    ),
    scenarioAssumptions: withToggles(
      state.scenarioAssumptions,
      sample.confirmedAssumptions.filter((n) => assumptions.has(n)),
      true
    ),
    seededRevisionIds: [...seeded, revisionId],
  };
}

// Run the engine on the current confirmed steps. Ticks that are not confirmed
// dependencies are dropped first, so the scenario that is run and stored lists only
// names that are confirmed and ticked. The run is made from all steps of the revision
// (US-W3.9). The caller has checked canRunRehearsal or canReplay, so every step is
// reviewed and the editor text is the parsed text.
function runNow(state: SessionState): SessionState {
  if (state.parsed === null) return state;
  const pruned = pruneToggles(state);
  const steps = selectAllSteps(pruned);
  const scenario = selectCurrentScenario(pruned);
  const trace = runRehearsal(steps, scenario, state.parsed.revisionId);
  const entry = buildHistoryEntry(pruned, steps, scenario, trace);
  const history = [...pruned.history, entry];
  const stage = trace.outcome === "blocked" ? "dead-step" : "rehearsal";
  return {
    ...pruned,
    stage,
    currentTrace: trace,
    currentMeta: entry.meta,
    history,
    viewingRun: null,
  };
}

// Parse the editor text and start a review of it. This is SUBMIT_IMPORT without the
// stage check, so that RETURN_TO_REVIEW can do the same when there is no parse or the
// editor text is not the parsed text (US-W1.10, US-W1.11). A blank text changes nothing.
function parseEditorText(state: SessionState): SessionState {
  if (state.rawText.trim().length === 0) {
    return state;
  }
  const parsed = parseRunbook(state.rawText);

  // If the text has not changed since the last parse, keep the existing reviewedSteps.
  // A state of the older shape, with a parse and no parsed text, is not parsed (W1), so
  // its steps are never kept.
  let reviewedSteps: ReviewedStep[];
  if (
    !needsParse(state) &&
    state.parsed !== null &&
    state.parsed.revisionId === parsed.revisionId &&
    state.reviewedSteps.length > 0
  ) {
    reviewedSteps = state.reviewedSteps;
  } else {
    reviewedSteps = parsed.steps.map(buildReviewedStep);
  }

  // Collect dep names from both proposals and confirmed for toggle map seeding.
  const allResourceNames = collectNamesFromProposalsAndConfirmed(reviewedSteps, "resource");
  const allAssumptionNames = collectNamesFromProposalsAndConfirmed(reviewedSteps, "assumption");

  const scenarioResources = mergeToggleMap(state.scenarioResources, allResourceNames);
  const scenarioAssumptions = mergeToggleMap(state.scenarioAssumptions, allAssumptionNames);

  return {
    ...state,
    stage: "review",
    parsed,
    parsedText: state.rawText,
    reviewedSteps,
    scenarioResources,
    scenarioAssumptions,
  };
}

export function reduce(state: SessionState, action: Action): SessionState {
  switch (action.type) {
    case "SET_RAW_TEXT": {
      // Only on the import stage (US-W1.11), so the text and the parse cannot drift apart
      // anywhere else.
      if (!canSetText(state)) return state;
      return { ...state, rawText: normalizeLineEndings(action.text) };
    }

    case "LOAD_FIXTURE": {
      // Only on the import stage (US-W1.11), and only the text. The sample scenario
      // belongs to the fixture text, not to the button: it is applied by
      // ADVANCE_TO_SCENARIO when the text is still exactly the fixture (US-W3.4), so
      // replacing the text cannot carry it onto another document.
      if (!canSetText(state)) return state;
      const isCache = action.fixtureId === "cache-flush-drill";
      const rawText = normalizeLineEndings(isCache ? cacheFlushRaw : dbFailoverRaw);
      return { ...state, rawText };
    }

    case "SUBMIT_IMPORT": {
      // Only on the import stage with a text that is not blank (US-W3.9).
      if (!canSubmitImport(state)) return state;
      return parseEditorText(state);
    }

    case "ACCEPT_DEPENDENCY": {
      // Only an open proposal with that name and kind on that step (W5). Accept never
      // brings in a name of its own; ADD_DEPENDENCY is the way to add one by hand.
      if (!canAcceptDependency(state, action.stepId, action.dep)) return state;
      return withStep(state, action.stepId, (rs) => {
        // The proposal the dependency came from gives the source line (US-W2.5). When
        // the action carries the line of the row that was clicked and a proposal with
        // that name, kind and line exists, that line wins. Two identical declarations
        // on different lines are two rows, and the confirmed row shows the clicked one.
        const clicked =
          action.sourceLine === undefined
            ? undefined
            : rs.proposals.find((p) => sameDep(p, action.dep) && p.sourceLine === action.sourceLine);
        const from = clicked ?? rs.proposals.find((p) => sameDep(p, action.dep));
        const confirmedLines = { ...(rs.confirmedLines ?? {}) };
        if (from !== undefined) {
          confirmedLines[depKey(action.dep)] = from.sourceLine;
        }
        const dep: Dependency = { name: action.dep.name, kind: action.dep.kind };
        return { ...rs, confirmed: [...rs.confirmed, dep], confirmedLines };
      });
    }

    case "REMOVE_DEPENDENCY": {
      // A step that does not exist, or a dependency it does not hold, changes nothing and
      // prunes nothing (W4).
      if (!canRemoveDependency(state, action.stepId, action.dep)) return state;
      const next = withStep(state, action.stepId, (rs) => {
        const confirmedLines = { ...(rs.confirmedLines ?? {}) };
        delete confirmedLines[depKey(action.dep)];
        // A removed proposal stays discarded, so Accept all proposed does not bring it back.
        const wasProposed = rs.proposals.some((p) => sameDep(p, action.dep));
        const discarded = wasProposed ? addDep(rs.discarded ?? [], action.dep) : (rs.discarded ?? []);
        return {
          ...rs,
          confirmed: rs.confirmed.filter((d) => !sameDep(d, action.dep)),
          discarded,
          confirmedLines,
        };
      });
      return pruneToggles(next);
    }

    case "RENAME_DEPENDENCY": {
      // The name is trimmed where it enters. An empty name, the same name, a step that
      // does not exist or an old dependency it does not hold changes nothing (W4).
      if (!canRenameDependency(state, action.stepId, action.oldName, action.newDep)) return state;
      // The old dependency has the kind of the new one: a rename keeps the kind.
      const oldDep: Dependency = { name: action.oldName, kind: action.newDep.kind };
      const newDep: Dependency = { name: action.newDep.name.trim(), kind: action.newDep.kind };
      const next = withStep(state, action.stepId, (rs) => {
        // Replace the old entry, then drop a second copy if the new one already existed.
        const replaced = rs.confirmed.map((d) => (sameDep(d, oldDep) ? newDep : d));
        const confirmed: Dependency[] = [];
        for (const d of replaced) {
          if (!confirmed.some((c) => sameDep(c, d))) confirmed.push(d);
        }

        // The source line moves with the dependency.
        const confirmedLines = { ...(rs.confirmedLines ?? {}) };
        const line = confirmedLines[depKey(oldDep)];
        delete confirmedLines[depKey(oldDep)];
        if (line !== undefined && confirmedLines[depKey(newDep)] === undefined) {
          confirmedLines[depKey(newDep)] = line;
        }

        // A proposal that is renamed away is discarded, not open again.
        const wasProposed = rs.proposals.some((p) => sameDep(p, oldDep));
        const discarded = wasProposed ? addDep(rs.discarded ?? [], oldDep) : (rs.discarded ?? []);
        return { ...rs, confirmed, discarded, confirmedLines };
      });
      return pruneToggles(next);
    }

    case "ADD_DEPENDENCY": {
      // The only way to add a name by hand. The name is trimmed where it enters; an
      // empty name, a step that does not exist or a name the step holds adds nothing.
      if (!canAddDependency(state, action.stepId, action.dep)) return state;
      const dep: Dependency = { name: action.dep.name.trim(), kind: action.dep.kind };
      return withStep(state, action.stepId, (rs) => ({ ...rs, confirmed: [...rs.confirmed, dep] }));
    }

    case "MARK_STEP_REVIEWED": {
      if (!canMarkStepReviewed(state, action.stepId)) return state;
      return withStep(state, action.stepId, (rs) => ({ ...rs, reviewed: true }));
    }

    case "ACCEPT_ALL_PROPOSALS": {
      if (!canAcceptAll(state)) return state;
      const reviewedSteps = state.reviewedSteps.map((rs): ReviewedStep => {
        // Only open proposals are accepted. A proposal the user discarded stays out.
        const merged = [...rs.confirmed];
        const confirmedLines = { ...(rs.confirmedLines ?? {}) };
        for (const p of selectOpenProposals(rs)) {
          if (merged.some((d) => sameDep(d, p))) continue;
          merged.push({ name: p.name, kind: p.kind });
          confirmedLines[depKey(p)] = p.sourceLine;
        }
        return { ...rs, confirmed: merged, confirmedLines, reviewed: true };
      });
      return { ...state, reviewedSteps, stage: "review" };
    }

    case "ADVANCE_TO_SCENARIO": {
      // Only from the review stage, with a parse and its text, every step reviewed and
      // the editor text the parsed text: the condition that enables the button (US-W3.9).
      if (!canAdvanceToScenario(state)) return state;
      // The sample scenario of an unchanged fixture is applied once per revision, then
      // every tick that is not a confirmed dependency is dropped (US-W3.4, US-W3.7).
      return { ...pruneToggles(seedSampleScenario(state)), stage: "scenario" };
    }

    case "SET_SCENARIO_NAME": {
      if (!canSetScenarioName(state)) return state;
      return { ...state, scenarioName: action.name };
    }

    case "TOGGLE_RESOURCE": {
      if (!canToggle(state, action.name, "resource")) return state;
      return {
        ...state,
        scenarioResources: withToggle(
          state.scenarioResources,
          action.name,
          !getToggle(state.scenarioResources, action.name)
        ),
      };
    }

    case "TOGGLE_ASSUMPTION": {
      if (!canToggle(state, action.name, "assumption")) return state;
      return {
        ...state,
        scenarioAssumptions: withToggle(
          state.scenarioAssumptions,
          action.name,
          !getToggle(state.scenarioAssumptions, action.name)
        ),
      };
    }

    case "RUN_REHEARSAL": {
      // Only on the scenario stage, ready to run (US-W3.9).
      if (!canRunRehearsal(state)) return state;
      return runNow(state);
    }

    case "REPLAY": {
      // Only on a result stage, ready to run (US-W3.9).
      if (!canReplay(state)) return state;
      return runNow(state);
    }

    case "SELECT_HISTORY_ENTRY": {
      // A run number that is not in history returns state unchanged.
      if (!canSelectHistoryEntry(state, action.runNumber)) return state;
      // Selecting the latest entry is equivalent to viewing the latest run.
      const latestEntry = state.history[state.history.length - 1];
      const latestRunNumber = latestEntry !== undefined ? latestEntry.runNumber : null;
      if (latestRunNumber !== null && action.runNumber === latestRunNumber) {
        return { ...state, viewingRun: null };
      }
      return { ...state, viewingRun: action.runNumber };
    }

    case "RETURN_TO_IMPORT": {
      return {
        ...state,
        stage: "import",
        viewingRun: null,
      };
    }

    case "RETURN_TO_REVIEW": {
      // With no parse (or one of the older shape, W1), or an editor text that is not the
      // parsed text, this does what SUBMIT_IMPORT does, so the review is of the editor
      // text (US-W1.10, US-W1.11). A blank text then changes nothing.
      if (!canReturnToReview(state)) return state;
      if (needsParse(state)) {
        return { ...parseEditorText(state), viewingRun: null };
      }
      return {
        ...state,
        stage: "review",
        viewingRun: null,
      };
    }

    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

// Helper: collect names of confirmed dependencies of one kind, over all steps.
// Used to prune the toggle maps after a remove or a rename.
function collectConfirmedNames(
  reviewedSteps: ReviewedStep[],
  kind: "resource" | "assumption"
): string[] {
  const seen = new Set<string>();
  for (const rs of reviewedSteps) {
    for (const d of rs.confirmed) {
      if (d.kind === kind) {
        seen.add(d.name);
      }
    }
  }
  return Array.from(seen);
}

// Helper: collect dep names from both proposals AND confirmed in reviewed steps.
// Used when seeding toggle maps after SUBMIT_IMPORT.
function collectNamesFromProposalsAndConfirmed(
  reviewedSteps: ReviewedStep[],
  kind: "resource" | "assumption"
): string[] {
  const seen = new Set<string>();
  for (const rs of reviewedSteps) {
    for (const p of selectOpenProposals(rs)) {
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
