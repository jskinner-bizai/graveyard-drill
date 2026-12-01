// copy.ts: all user-facing interface strings for Graveyard Drill.
// No string literals for user-facing text should appear inside components.
// All strings match the copy table in design.md.

export const IMPORT_HEADING = "Paste a runbook or load a fixture.";
export const IMPORT_EMPTY_STATE =
  "Nothing here yet. Paste a Markdown runbook above, or load one of the fixtures.";
export const IMPORT_TEXTAREA_LABEL = "Runbook text";
export const IMPORT_BTN_SUBMIT = "Review steps";
export const IMPORT_BTN_CACHE = "Load cache-flush-drill";
export const IMPORT_BTN_DB = "Load db-failover-drill";

export function IMPORT_REVISION(revisionId: string): string {
  return `Revision: ${revisionId}`;
}

export function IMPORT_STEP_COUNT(n: number): string {
  return `${String(n)} step${n === 1 ? "" : "s"} found.`;
}

export const REVIEW_HEADING = "Review steps and dependencies.";

export function REVIEW_STEP_LABEL(n: number, title: string, start: number, end: number): string {
  return `Step ${String(n)}: ${title} (lines ${String(start)}-${String(end)})`;
}

export const REVIEW_PROPOSED = "Proposed";
export const REVIEW_CONFIRMED = "Confirmed";
export const REVIEW_BTN_ACCEPT = "Accept";
export const REVIEW_BTN_REMOVE = "Remove";
export const REVIEW_BTN_RENAME = "Rename";
export const REVIEW_BTN_ADD = "Add dependency";
export const REVIEW_BTN_MARK_DONE = "Mark reviewed";
export const REVIEW_BTN_ACCEPT_ALL = "Accept all proposed";
export const REVIEW_BTN_NEXT = "Start scenario";
export const REVIEW_UNREVIEWED = "Not yet reviewed.";

export function REVIEW_WAITING_COUNT(n: number): string {
  return `${String(n)} step${n === 1 ? "" : "s"} still waiting.`;
}

export const SCENARIO_HEADING = "Name the scenario and mark what is available.";
export const SCENARIO_NAME_LABEL = "Scenario name";
export const SCENARIO_RESOURCES_HEADING = "Resources";
export const SCENARIO_ASSUMPTIONS_HEADING = "Assumptions";
export const SCENARIO_BTN_RUN = "Run rehearsal";

export const REHEARSAL_HEADING = "Rehearsal trace";
export const REHEARSAL_COMPLETED = "All steps completed. No missing dependencies found.";
export const REHEARSAL_BLOCKED = "Rehearsal stopped. See the blocked step below.";
export const REHEARSAL_DISCLAIMER =
  "A passing rehearsal does not mean production is safe.";
export const REHEARSAL_BTN_REPLAY = "Replay";
export const REHEARSAL_REPLAY_PASS =
  "Replay passed. No missing dependencies found. A passing rehearsal does not mean production is safe.";

export const DEAD_HEADING = "This is where it stops.";

export function DEAD_STEP_DETAIL(title: string, start: number, end: number, n: number): string {
  return `Step ${title} (lines ${String(start)}-${String(end)}) could not proceed. ${String(n)} missing ${n === 1 ? "dependency" : "dependencies"}.`;
}

export const DEAD_MISSING_HEADING = "Missing dependencies";
export const DEAD_BTN_EDIT_RUNBOOK = "Edit runbook";
export const DEAD_BTN_EDIT_DEPS = "Edit dependencies";
export const DEAD_BTN_REPLAY = "Replay";

export const HISTORY_HEADING = "Run history";

export function HISTORY_ENTRY(
  runNumber: number,
  revisionId: string,
  scenario: string,
  outcome: string
): string {
  return `Run ${String(runNumber)}: revision ${revisionId}, scenario ${scenario}, outcome ${outcome}`;
}

export const HISTORY_CURRENT = "(current)";
export const HISTORY_OLDER = "(earlier)";

export const REPORT_BTN_EXPORT = "Export report";
export const REPORT_BTN_COPY = "Copy report";
export const REPORT_STATUS_COPIED = "Copied.";
export const REPORT_STATUS_DOWNLOADED = "Downloaded.";

// Text of the exported report file. The disclaimer sentence is REHEARSAL_DISCLAIMER,
// so the screen and the file cannot drift apart. Each sentence sits on its own line.
export const REPORT_TITLE = "Graveyard Drill: Rehearsal Report";
export const REPORT_FIELD_RUNBOOK = "Runbook";
export const REPORT_FIELD_SCENARIO = "Scenario";
export const REPORT_FIELD_REVISION = "Revision";
export const REPORT_FIELD_STEPS = "Steps";
export const REPORT_FIELD_STEP = "Step";
export const REPORT_FIELD_TITLE = "Title";
export const REPORT_FIELD_LINES = "Lines";
export const REPORT_FIELD_MISSING = "Missing";
export const REPORT_HEADING_TRACE = "Trace:";
export const REPORT_HEADING_BLOCKED = "Blocked:";
export const REPORT_HEADING_OUTCOME = "Outcome:";
export const REPORT_HEADING_DISCLAIMER = "Disclaimer:";
export const REPORT_SIMULATION_NOTE = "This report describes a simulation only.";
export const REPORT_VERIFY_NOTE =
  "Verify assumptions against the real environment before acting on this runbook.";

export const LANTERN_ARIA = "Next action";
export const GHOST_ARIA_PREFIX = "Missing dependency:";
export const FOCUS_SKIP = "Skip to main content";

// Stage trail labels
export const STAGE_TRAIL_IMPORT = "Import";
export const STAGE_TRAIL_REVIEW = "Review";
export const STAGE_TRAIL_SCENARIO = "Scenario";
export const STAGE_TRAIL_REHEARSE = "Rehearse";

// Announcement strings for the live region
export function ANNOUNCE_BLOCKED(title: string, n: number): string {
  return `Rehearsal blocked at step ${title}. ${String(n)} missing ${n === 1 ? "dependency" : "dependencies"}.`;
}

export function ANNOUNCE_COMPLETED(n: number): string {
  return `Rehearsal completed. All ${String(n)} steps passed.`;
}

export const ANNOUNCE_COPIED = "Report copied to clipboard.";
export const ANNOUNCE_DOWNLOADED = "Report file downloaded.";

export const NOT_REACHED = "Not reached";
export const BLOCKED_HERE = "Blocked here.";
export const BLOCKED_TRANSITION_TITLE = "Blocked transition";

// The four trace labels, as shown in the legend.
export const TRACE_LABEL_OBSERVED = "Observed";
export const TRACE_LABEL_ASSUMED = "Assumed";
export const TRACE_LABEL_SIMULATED = "Simulated";
export const TRACE_LABEL_UNRESOLVED = "Unresolved";

// StepMarker state words, used inside the aria-label.
export const STEP_STATE_BLOCKED = "blocked";
export const STEP_STATE_NOT_REACHED = "not reached";
export const STEP_STATE_PASSED = "passed";
export const STEP_STATE_CURRENT = "current";

// StepMarker aria-label. stateLabel is null for the default state.
export function STEP_MARKER_ARIA(index: number, title: string, stateLabel: string | null): string {
  const base = `Step ${String(index)}: ${title}`;
  return stateLabel === null ? base : `${base} (${stateLabel})`;
}

// Dependency kind tag, as in "(resource)".
export function DEP_KIND_TAG(kind: string): string {
  return `(${kind})`;
}

// Trace entry dependency, as in "(resource: cache-host-reachable)".
export function TRACE_DEP(kind: string, name: string): string {
  return `(${kind}: ${name})`;
}

// Source line of a proposed dependency, as in "line 12".
export function REVIEW_SOURCE_LINE(n: number): string {
  return `line ${String(n)}`;
}

// App shell strings
export const APP_NAV_LABEL = "Stage progress";
export const APP_REVISION_LABEL = "Revision";

export function APP_REVISION_BAR(revisionId: string): string {
  return `${APP_REVISION_LABEL}: ${revisionId}`;
}

// SceneHeader strings
export const SCENE_PRODUCT_NAME = "Graveyard Drill";
export const SCENE_TAGLINE = "Find the dead step before the real outage.";

// DeadStepStage strings
export const DEAD_NO_DATA = "No blocked step data.";

// RehearsalStage strings
export const REHEARSAL_NO_DATA = "No rehearsal data.";

// ScenarioStage strings
export const SCENARIO_NO_DEPS =
  "No dependencies declared. All steps have empty dependency lists.";

// ReviewStage inline form strings
export const REVIEW_DEP_NAME_LABEL = "Dependency name";
export const REVIEW_DEP_NAME_PLACEHOLDER = "dependency-name";
export const REVIEW_DEP_NEW_NAME_LABEL = "New dependency name";
export const REVIEW_DEP_KIND_LABEL = "Dependency kind";

export const REVIEW_DEP_KIND_OPTION_RESOURCE = "resource";
export const REVIEW_DEP_KIND_OPTION_ASSUMPTION = "assumption";
export const REVIEW_DEP_KIND_SELECTOR_LABEL = "Kind";
export const REVIEW_BTN_SAVE = "Save";
export const REVIEW_BTN_CANCEL = "Cancel";

export function REVIEW_RENAME_ARIA(name: string): string {
  return `Rename ${name}`;
}

// LineGutter aria-label
export function LINE_GUTTER_ARIA(start: number, end: number): string {
  return `Source passage, lines ${String(start)} to ${String(end)}`;
}

// History viewing notice
export function VIEWING_RUN_NOTICE(n: number): string {
  return `Viewing run ${String(n)}, an earlier run. The runbook text shown here is the snapshot from that run.`;
}
export const VIEWING_BACK_TO_LATEST = "Back to latest run";
