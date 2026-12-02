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

// Shown in place of the revision id and step count while the text in the box differs
// from the text of the shown revision.
export function IMPORT_TEXT_CHANGED(revisionId: string): string {
  return `The text has changed since revision ${revisionId}. It will be read again on ${IMPORT_BTN_SUBMIT}.`;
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

// Shown when the parser found no step. Says what counts as one, in the parser's terms.
export const REVIEW_NO_STEPS =
  "No steps found. A step is a heading of level two or three (## or ###), or a list item at the left edge that starts with -, *, + or a number followed by a point or a closing bracket, as in 1. or 1). Lines inside code fences do not count.";
export const REVIEW_BTN_BACK = "Edit runbook";

// Step count shown on the review screen, near the revision (US-W1.6).
export function REVIEW_STEP_COUNT(n: number): string {
  return `${String(n)} step${n === 1 ? "" : "s"} parsed.`;
}

// Note on a step card for a line that starts with Required: but is not a valid
// declaration. Nothing is proposed from it.
export function REVIEW_MALFORMED_REQUIRED(line: number): string {
  return `Line ${String(line)} starts with Required: but is not a valid declaration, so nothing was proposed from it. Write each item as \`name\` (resource) or \`name\` (assumption), separated by commas, and nothing else on the line.`;
}

// Note on a step card for a line where Required: comes after a list marker or a quote
// marker. It is not read as a declaration, so nothing was proposed from it.
export function REVIEW_MARKED_REQUIRED(line: number): string {
  return `Line ${String(line)} has Required: after a list or quote marker, so it was not read as a declaration and nothing was proposed from it. Start the line with Required: and indent it with spaces if it belongs to a list item.`;
}

// Shown above the step list when a code fence is still open at the last line.
export function REVIEW_UNCLOSED_FENCE(line: number): string {
  return `The code fence opened on line ${String(line)} was never closed, so the lines after it to the end were read as code, and steps and Required lines in them were not read.`;
}

// Shown above the step list for a Required line before the first step (US-W2.2b). It says
// to write the declaration with no list or quote marker, so that following it never
// leads to the marker note.
export function REVIEW_BEFORE_FIRST_STEP_REQUIRED(line: number): string {
  return `Line ${String(line)} has Required: but comes before the first step, so it belongs to no step and nothing was proposed from it. Write the declaration under the heading or list item of the step that needs it, as its own line with no list or quote marker in front.`;
}

// Shown above the step list for a Required line inside a code fence (US-W2.2b).
export function REVIEW_FENCED_REQUIRED(line: number, openedAt: number): string {
  return `Line ${String(line)} has Required: but is inside the code fence opened on line ${String(openedAt)}, so it was read as code and nothing was proposed from it. If it is a real requirement, move it out of the fence.`;
}

// Heading above the full numbered runbook text on the review screen and on an earlier run.
export const SOURCE_DOCUMENT_HEADING = "Runbook text";

// Heading above the stored text of an earlier run: which run and which revision it is.
export function SOURCE_RUN_HEADING(runNumber: number, revisionId: string): string {
  return `Saved source of run ${String(runNumber)}, revision ${revisionId}`;
}

// Summary of the closed details element under the passage of an earlier blocked run.
export function SOURCE_FULL_TEXT_SUMMARY(runNumber: number, lineCount: number): string {
  return `Full saved text of run ${String(runNumber)} (${String(lineCount)} lines)`;
}

// The stable step id, as in "id step-33".
export function STEP_ID_TAG(stepId: string): string {
  return `id ${stepId}`;
}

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
// The engine report holds the same sentence. report.test.ts asserts the two are equal.
export const REHEARSAL_DISCLAIMER =
  "A passing rehearsal does not mean production is safe.";
export const REHEARSAL_BTN_REPLAY = "Replay";
export const REHEARSAL_REPLAY_PASS =
  "Replay passed. No missing dependencies found. A passing rehearsal does not mean production is safe.";

export const DEAD_HEADING = "This is where it stops.";

export function DEAD_STEP_DETAIL(
  stepNumber: number,
  title: string,
  start: number,
  end: number,
  n: number
): string {
  return `Step ${String(stepNumber)}, ${title} (lines ${String(start)}-${String(end)}), could not proceed. ${String(n)} missing ${n === 1 ? "dependency" : "dependencies"}.`;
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
export const REPORT_STATUS_COPY_FAILED = "Could not copy. The report can still be downloaded.";

export const LANTERN_ARIA = "Next action";
export const GHOST_ARIA_PREFIX = "Missing dependency:";
export const FOCUS_SKIP = "Skip to main content";

// Stage trail labels
export const STAGE_TRAIL_IMPORT = "Import";
export const STAGE_TRAIL_REVIEW = "Review";
export const STAGE_TRAIL_SCENARIO = "Scenario";
export const STAGE_TRAIL_REHEARSE = "Rehearse";

// Announcement strings for the live region
export function ANNOUNCE_BLOCKED(stepNumber: number, title: string, n: number): string {
  return `Rehearsal blocked at step ${String(stepNumber)}, ${title}. ${String(n)} missing ${n === 1 ? "dependency" : "dependencies"}.`;
}

export function ANNOUNCE_COMPLETED(n: number): string {
  return `Rehearsal completed. All ${String(n)} steps passed.`;
}

export const ANNOUNCE_COPIED = "Report copied to clipboard.";
export const ANNOUNCE_DOWNLOADED = "Report file downloaded.";
export const ANNOUNCE_COPY_FAILED = "Could not copy the report. It can still be downloaded.";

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
