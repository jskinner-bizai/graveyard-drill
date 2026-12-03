// selectors.ts: pure derived-data selectors over SessionState.
// No side effects. No React imports.

import type { Dependency, Scenario, Step, Trace } from "@graveyard-drill/engine";
import { parseRunbook } from "@graveyard-drill/engine";
import { fencedLineFlags } from "../fences.js";
import type { HistoryEntry, ProposedDependency, ReviewedStep, SessionState } from "./types.js";

// Matches a level-one ATX heading: up to three leading spaces (as in CommonMark and the
// engine step headings, US-W1.9), one hash, white space, then the title text.
const H1_RE = /^ {0,3}#\s+(.+)$/;

/** Key of a dependency in maps: kind and name together, so the two kinds never mix. */
export function dependencyKey(dep: Dependency): string {
  return `${dep.kind}:${dep.name}`;
}

function sameDependency(a: Dependency, b: Dependency): boolean {
  return a.name === b.name && a.kind === b.kind;
}

/**
 * Proposals the user has not yet decided: neither confirmed nor discarded.
 * Pure: reads only the step.
 */
export function selectOpenProposals(rs: ReviewedStep): ProposedDependency[] {
  const discarded = rs.discarded ?? [];
  return rs.proposals.filter(
    (p) => !rs.confirmed.some((d) => sameDependency(d, p)) && !discarded.some((d) => sameDependency(d, p))
  );
}

/** Source line a confirmed dependency came from, or null when it was added by hand. */
export function selectConfirmedLine(rs: ReviewedStep, dep: Dependency): number | null {
  const line = rs.confirmedLines?.[dependencyKey(dep)];
  return line === undefined ? null : line;
}

/**
 * True when the state has a parse and the text it was parsed from (W1). A state object
 * with a parse and no parsed text, the shape an older reducer produced, is not parsed:
 * its steps cannot be tied to a text, so nothing runs from them.
 */
export function selectHasParse(state: SessionState): boolean {
  return state.parsed !== null && typeof state.parsedText === "string";
}

/**
 * The text the parsed steps were made from (US-W1.10). The review screen, its notes, the
 * title and the history entry read this, never a newer text in the editor. A state that
 * is not parsed has no parsed text, so this is the empty string: nothing falls back to
 * the editor text (W1).
 */
export function selectParsedText(state: SessionState): string {
  return selectHasParse(state) ? (state.parsedText ?? "") : "";
}

/**
 * Derive the runbook title from the first level-one heading that is outside a fenced
 * code block of the parsed text. Falls back to "Untitled runbook" when none is found.
 * Pure: reads only the parsed text.
 */
export function selectRunbookTitle(state: SessionState): string {
  const lines = selectParsedText(state).split("\n");
  const fenced = fencedLineFlags(lines);
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i] === true) continue;
    const match = H1_RE.exec(lines[i] ?? "");
    if (match !== null) {
      const title = match[1]?.trim() ?? "";
      return title.length > 0 ? title : "Untitled runbook";
    }
  }
  return "Untitled runbook";
}

/**
 * True when the text in the import box is not the text of the parsed revision.
 * The revision id is a hash of the text, so parsing the text again answers it.
 */
export function selectTextChanged(state: SessionState): boolean {
  return state.parsed !== null && parseRunbook(state.rawText).revisionId !== state.parsed.revisionId;
}

/**
 * The revision id for the bar at the top of the page, or null when no bar shows.
 * A result screen shows the viewed run's revision. The import screen shows nothing
 * while its text differs from the parsed revision. Other screens show the parsed one.
 */
export function selectRevisionBar(state: SessionState): string | null {
  if (state.stage === "rehearsal" || state.stage === "dead-step" || state.stage === "history") {
    const viewed = selectViewedEntry(state);
    if (viewed !== null) return viewed.revisionId;
  }
  if (state.parsed === null || !selectHasParse(state)) return null;
  if (state.stage === "import" && selectTextChanged(state)) return null;
  return state.parsed.revisionId;
}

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

  // The scenario lists only names that are ticked and are a confirmed dependency of
  // some reviewed step, the same names the scenario screen shows as checkboxes and the
  // run uses (US-W3.7). A tick for any other name is not part of the scenario.
  const confirmedResources = new Set<string>();
  const confirmedAssumptionNames = new Set<string>();
  for (const rs of state.reviewedSteps) {
    if (!rs.reviewed) continue;
    for (const dep of rs.confirmed) {
      (dep.kind === "resource" ? confirmedResources : confirmedAssumptionNames).add(dep.name);
    }
  }

  for (const [name, toggled] of Object.entries(state.scenarioResources)) {
    if (toggled && confirmedResources.has(name)) {
      availableResources.push(name);
    }
  }
  for (const [name, toggled] of Object.entries(state.scenarioAssumptions)) {
    if (toggled && confirmedAssumptionNames.has(name)) {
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

/**
 * Every step of the revision as a Step, reviewed or not. A run is made from this, never
 * from a filtered subset (US-W3.9), so a step cannot drop out of a run and leave its
 * requirement unchecked. The reducer lets a run happen only when every step is reviewed.
 */
export function selectAllSteps(state: SessionState): Step[] {
  return state.reviewedSteps.map((rs) => ({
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
 * Returns the entry whose runNumber equals viewingRun, or the latest entry when
 * viewingRun is null, or null when history is empty.
 * Pure: no side effects.
 */
export function selectViewedEntry(state: SessionState): HistoryEntry | null {
  if (state.viewingRun !== null) {
    return state.history.find((e) => e.runNumber === state.viewingRun) ?? null;
  }
  if (state.history.length > 0) {
    return state.history[state.history.length - 1] ?? null;
  }
  return null;
}

/**
 * Derive the lantern target element id from the current state.
 * This value is NEVER stored in SessionState; it is computed fresh on every call.
 *
 * Lantern target table (from design.md):
 *   import    text empty                    -> textarea#runbook-input
 *   import    text present                  -> button#submit-import
 *   review    no steps found               -> button#review-back
 *   review    any step not reviewed         -> button#accept-all-proposals
 *   review    all steps reviewed            -> button#advance-to-scenario
 *   scenario  (any)                         -> button#run-rehearsal
 *   rehearsal (any)                         -> button#edit-runbook
 *   dead-step (any)                         -> button#edit-runbook
 *   history   (any)                         -> button#edit-runbook
 *
 * Note: a blocked run always goes to dead-step stage, so rehearsal stage always
 * shows a completed outcome. The lantern always points to edit-runbook there.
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
      // No step found: the only useful action is the way back to the editor.
      if (state.reviewedSteps.length === 0) {
        return "review-back";
      }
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
