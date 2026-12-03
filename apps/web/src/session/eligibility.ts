// eligibility.ts: one function per action that says whether the reducer accepts it in a
// state (US-W1.12, W2). The reducer returns the same state object when the answer is no,
// and the screens enable a button with the same function, so an enabled button is always
// one whose action does something. Pure, no React, no DOM.

import type { Dependency, DependencyKind } from "@graveyard-drill/engine";
import { selectAllReviewed, selectHasParse, selectOpenProposals, selectParsedText } from "./selectors.js";
import type { ReviewedStep, SessionState } from "./types.js";

function sameDep(a: Dependency, b: Dependency): boolean {
  return a.name === b.name && a.kind === b.kind;
}

function stepOf(state: SessionState, stepId: string): ReviewedStep | undefined {
  return state.reviewedSteps.find((rs) => rs.parsed.id === stepId);
}

function isBlank(text: string): boolean {
  return text.trim().length === 0;
}

/** SET_RAW_TEXT and LOAD_FIXTURE: the editor text only changes on the import stage. */
export function canSetText(state: SessionState): boolean {
  return state.stage === "import";
}

/** SUBMIT_IMPORT: on the import stage with a text that is not blank. */
export function canSubmitImport(state: SessionState): boolean {
  return state.stage === "import" && !isBlank(state.rawText);
}

/**
 * True when the editor text has to be parsed before a review of it can be shown: there is
 * no parse (or only one of the older shape, W1), or the editor text is not the parsed text.
 */
export function needsParse(state: SessionState): boolean {
  return !selectHasParse(state) || selectParsedText(state) !== state.rawText;
}

/** RETURN_TO_REVIEW: refused only when it would have to parse a blank text. */
export function canReturnToReview(state: SessionState): boolean {
  return !needsParse(state) || !isBlank(state.rawText);
}

/** ACCEPT_DEPENDENCY: an open proposal with that name and kind exists on that step (W5). */
export function canAcceptDependency(state: SessionState, stepId: string, dep: Dependency): boolean {
  if (state.stage !== "review") return false;
  const rs = stepOf(state, stepId);
  return rs !== undefined && selectOpenProposals(rs).some((p) => sameDep(p, dep));
}

/** REMOVE_DEPENDENCY: the step exists and has that dependency confirmed (W4). */
export function canRemoveDependency(state: SessionState, stepId: string, dep: Dependency): boolean {
  if (state.stage !== "review") return false;
  const rs = stepOf(state, stepId);
  return rs !== undefined && rs.confirmed.some((d) => sameDep(d, dep));
}

/**
 * RENAME_DEPENDENCY: the step exists and has the old dependency (oldName with the kind of
 * newDep) confirmed, and the trimmed new name is not empty and not the same (W4).
 */
export function canRenameDependency(
  state: SessionState,
  stepId: string,
  oldName: string,
  newDep: Dependency
): boolean {
  const newName = newDep.name.trim();
  if (newName.length === 0 || newName === oldName) return false;
  return canRemoveDependency(state, stepId, { name: oldName, kind: newDep.kind });
}

/**
 * ADD_DEPENDENCY: the only way to add a name by hand. The step exists, the trimmed name is
 * not empty, and the step does not already hold that name and kind (W4, W5).
 */
export function canAddDependency(state: SessionState, stepId: string, dep: Dependency): boolean {
  if (state.stage !== "review") return false;
  const name = dep.name.trim();
  if (name.length === 0) return false;
  const rs = stepOf(state, stepId);
  return rs !== undefined && !rs.confirmed.some((d) => sameDep(d, { name, kind: dep.kind }));
}

/** MARK_STEP_REVIEWED: the step exists and is not reviewed yet. */
export function canMarkStepReviewed(state: SessionState, stepId: string): boolean {
  if (state.stage !== "review") return false;
  const rs = stepOf(state, stepId);
  return rs !== undefined && !rs.reviewed;
}

/** ACCEPT_ALL_PROPOSALS: on the review stage with at least one step. */
export function canAcceptAll(state: SessionState): boolean {
  return state.stage === "review" && state.reviewedSteps.length > 0;
}

// The three conditions every run starts from (US-W3.9, W1): a parse with its text exists,
// every step of it is reviewed, and the editor text is the text that was parsed.
function runReady(state: SessionState): boolean {
  return selectHasParse(state) && selectAllReviewed(state) && selectParsedText(state) === state.rawText;
}

/** ADVANCE_TO_SCENARIO: from the review stage, ready to run. */
export function canAdvanceToScenario(state: SessionState): boolean {
  return state.stage === "review" && runReady(state);
}

/** SET_SCENARIO_NAME: on the scenario stage. */
export function canSetScenarioName(state: SessionState): boolean {
  return state.stage === "scenario";
}

/**
 * TOGGLE_RESOURCE and TOGGLE_ASSUMPTION (US-W3.8): on the scenario stage, for a name and
 * kind that is a confirmed dependency of a reviewed step, the set the screen shows.
 */
export function canToggle(state: SessionState, name: string, kind: DependencyKind): boolean {
  if (state.stage !== "scenario") return false;
  return state.reviewedSteps.some(
    (rs) => rs.reviewed && rs.confirmed.some((d) => d.name === name && d.kind === kind)
  );
}

/** RUN_REHEARSAL: on the scenario stage, ready to run. */
export function canRunRehearsal(state: SessionState): boolean {
  return state.stage === "scenario" && runReady(state);
}

/** REPLAY: on a result stage, ready to run. */
export function canReplay(state: SessionState): boolean {
  const onResult = state.stage === "rehearsal" || state.stage === "dead-step" || state.stage === "history";
  return onResult && runReady(state);
}

/** SELECT_HISTORY_ENTRY: the run number is in the history. */
export function canSelectHistoryEntry(state: SessionState, runNumber: number): boolean {
  return state.history.some((e) => e.runNumber === runNumber);
}
