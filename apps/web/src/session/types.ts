// types.ts: complete SessionState, Action, and related types for the web app.
// All engine types are imported from the engine package only.

import type {
  Dependency,
  DependencyKind,
  ParsedRunbook,
  ParsedStep,
  ReportMetadata,
  Scenario,
  Step,
  Trace,
} from "@graveyard-drill/engine";

export type { Dependency, DependencyKind, ParsedStep, Step };

export type Stage =
  | "import"
  | "review"
  | "scenario"
  | "rehearsal"
  | "dead-step"
  | "history";

export interface ProposedDependency {
  name: string;
  kind: DependencyKind;
  sourceLine: number;
}

export interface ReviewedStep {
  parsed: ParsedStep;
  proposals: ProposedDependency[];
  confirmed: Dependency[];
  reviewed: boolean;
  /**
   * Proposals the user removed or renamed away. Kept for the revision so that
   * "Accept all proposed" never brings them back. A proposal is open when it is
   * neither confirmed nor discarded. Absent means none.
   */
  discarded?: Dependency[];
  /**
   * Source line each confirmed dependency came from, keyed by "kind:name" (see
   * dependencyKey). A dependency added by hand has no entry. Absent means none.
   */
  confirmedLines?: Record<string, number>;
}

export interface HistoryEntry {
  runNumber: number;
  rawText: string;
  revisionId: string;
  steps: Step[];
  scenario: Scenario;
  trace: Trace;
  meta: ReportMetadata;
}

export interface SessionState {
  stage: Stage;
  rawText: string;
  parsed: ParsedRunbook | null;
  /**
   * The text that `parsed` and `reviewedSteps` were made from. The steps in the state
   * always belong to this text, so the review screen, its notes, the title and a history
   * entry read it and never a newer text in the editor (V1, US-W1.10). Not optional (W1):
   * null exactly when there is no parse. A state object with a parse and no string here
   * (the shape an older reducer produced) is treated as not parsed (selectHasParse).
   */
  parsedText: string | null;
  reviewedSteps: ReviewedStep[];
  scenarioName: string;
  scenarioResources: Record<string, boolean>;
  scenarioAssumptions: Record<string, boolean>;
  currentTrace: Trace | null;
  currentMeta: ReportMetadata | null;
  history: HistoryEntry[];
  viewingRun: number | null;
  /**
   * Revision ids whose fixture sample scenario has been applied in this session, so a
   * tick the user removed afterwards is not put back (US-W3.4). Absent means none.
   */
  seededRevisionIds?: string[];
}

export type FixtureId = "cache-flush-drill" | "db-failover-drill";

export type Action =
  | { type: "SET_RAW_TEXT"; text: string }
  | { type: "LOAD_FIXTURE"; fixtureId: FixtureId }
  | { type: "SUBMIT_IMPORT" }
  | { type: "ACCEPT_DEPENDENCY"; stepId: string; dep: Dependency; sourceLine?: number }
  | { type: "REMOVE_DEPENDENCY"; stepId: string; dep: Dependency }
  // The old dependency is the one named oldName with the kind of newDep: a rename keeps
  // the kind, so it cannot touch a dependency of the other kind that has the same name.
  | { type: "RENAME_DEPENDENCY"; stepId: string; oldName: string; newDep: Dependency }
  | { type: "ADD_DEPENDENCY"; stepId: string; dep: Dependency }
  | { type: "MARK_STEP_REVIEWED"; stepId: string }
  | { type: "ACCEPT_ALL_PROPOSALS" }
  | { type: "ADVANCE_TO_SCENARIO" }
  | { type: "SET_SCENARIO_NAME"; name: string }
  | { type: "TOGGLE_RESOURCE"; name: string }
  | { type: "TOGGLE_ASSUMPTION"; name: string }
  | { type: "RUN_REHEARSAL" }
  | { type: "REPLAY" }
  | { type: "SELECT_HISTORY_ENTRY"; runNumber: number }
  | { type: "RETURN_TO_IMPORT" }
  | { type: "RETURN_TO_REVIEW" };
