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
  reviewedSteps: ReviewedStep[];
  scenarioName: string;
  scenarioResources: Record<string, boolean>;
  scenarioAssumptions: Record<string, boolean>;
  currentTrace: Trace | null;
  currentMeta: ReportMetadata | null;
  history: HistoryEntry[];
  viewingRun: number | null;
}

export type FixtureId = "cache-flush-drill" | "db-failover-drill";

export type Action =
  | { type: "SET_RAW_TEXT"; text: string }
  | { type: "LOAD_FIXTURE"; fixtureId: FixtureId }
  | { type: "SUBMIT_IMPORT" }
  | { type: "ACCEPT_DEPENDENCY"; stepId: string; dep: Dependency }
  | { type: "REMOVE_DEPENDENCY"; stepId: string; dep: Dependency }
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
