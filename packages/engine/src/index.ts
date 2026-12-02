// index.ts: public API barrel for @graveyard-drill/engine.
// Only exports types and functions that callers need.

// Types
export type {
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
  TraceStep,
} from "./model.js";

// Hash utilities
export { computeRevisionId, computeRevisionIdSync } from "./hash.js";

// Parser
export { parseRunbook } from "./parser.js";

// Rehearsal engine
export { runRehearsal } from "./rehearsal.js";

// Report generator
export { generateReport } from "./report.js";
