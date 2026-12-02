// model.ts: all shared types for Graveyard Drill engine.
// Re-exported as the public surface via src/index.ts.

// ============================================================
// Source location
// ============================================================

/** 1-based line numbers, inclusive on both ends. */
export interface SourceRange {
  startLine: number;
  endLine: number;
}

// ============================================================
// Dependency
// ============================================================

export type DependencyKind = "resource" | "assumption";

export interface Dependency {
  name: string;
  kind: DependencyKind;
}

// ============================================================
// Step
// ============================================================

/** A step as it comes out of the parser. */
export interface ParsedStep {
  id: string;        // "step-<startLine>", stable per revision
  title: string;     // extracted heading or list item text
  sourceLines: SourceRange;
  bodyText: string;  // raw Markdown prose, never executed
}

/** A step once the user has reviewed and confirmed its dependencies. */
export interface Step {
  id: string;
  title: string;
  sourceLines: SourceRange;
  requiredDependencies: Dependency[];
}

// ============================================================
// Runbook
// ============================================================

export interface ParsedRunbook {
  revisionId: string;  // deterministic hash of raw document text
  steps: ParsedStep[];
}

// ============================================================
// Scenario
// ============================================================

export interface Scenario {
  name: string;
  availableResources: string[];    // names of resources that exist
  confirmedAssumptions: string[];  // names of assumptions the user vouches for
}

// ============================================================
// Trace label
// ============================================================

export type TraceLabel = "Observed" | "Assumed" | "Simulated" | "Unresolved";

// ============================================================
// Trace entry
// ============================================================

/** One event in the rehearsal timeline. */
export interface TraceEntry {
  label: TraceLabel;
  stepId: string;
  stepTitle: string;
  dependencyName?: string;  // present for Observed / Assumed / Unresolved entries
  dependencyKind?: DependencyKind;
}

// ============================================================
// Blocked location
// ============================================================

export interface BlockedAt {
  stepId: string;
  sourceLines: SourceRange;
  missingDependencies: Dependency[];
}

// ============================================================
// Trace
// ============================================================

/**
 * The part of a step a trace needs to name it: its id, its title and its source lines.
 * Carried on the trace so a reader of the trace alone (the report) can say
 * "Step 3, Title (lines 33-39)" without the document.
 */
export interface TraceStep {
  id: string;
  title: string;
  sourceLines: SourceRange;
}

export type TraceOutcome = "completed" | "blocked";

export interface Trace {
  revisionId: string;
  scenarioName: string;
  outcome: TraceOutcome;
  entries: TraceEntry[];
  blockedAt: BlockedAt | null;  // null iff outcome === "completed"
  /**
   * Every step of the run, in document order, whether it was reached or not. The step
   * number in the report is the position in this list plus one. Always set by
   * runRehearsal. Optional only so that a trace built by hand, without it, still types.
   */
  steps?: TraceStep[];
}

// ============================================================
// Report metadata
// ============================================================

export interface ReportMetadata {
  runbookTitle: string;
  scenarioName: string;
  totalSteps: number;
}
