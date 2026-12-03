# Web Rehearsal: Design

Scope: `apps/web`. Vite + React + TypeScript strict. Depends on
`@graveyard-drill/engine`. No backend, no accounts, no runtime network requests.

All web code must compile under the flags set in the root `tsconfig.base.json`:
`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and
`noPropertyAccessFromIndexSignature`. Index signatures must be accessed with
bracket notation; optional properties must not be assigned `undefined` where the
property is declared absent rather than present-and-undefined.

---

## Directory layout

```
apps/web/
  index.html
  vite.config.ts
  tsconfig.json
  package.json
  src/
    main.tsx               React root, mounts <App />
    App.tsx                top-level shell: stage router, lantern context
    session/
      reducer.ts           pure SessionState reducer + action union
      selectors.ts         pure derived-data selectors (no React)
      types.ts             SessionState, Action, Stage, HistoryEntry types
    extractor/
      dependencyExtractor.ts   pure: scans ParsedStep.bodyText for Required: lines
    stages/
      ImportStage.tsx
      ReviewStage.tsx
      ScenarioStage.tsx
      RehearsalStage.tsx
      DeadStepStage.tsx
    components/
      LineGutter.tsx        1-based line numbers alongside document text
      TraceList.tsx         renders TraceEntry[] with label badges
      StepMarker.tsx        headstone-style step node
      GhostNode.tsx         missing-dependency ghost visual
      ThreadLine.tsx        SVG thread between step markers
      LanternBadge.tsx      lantern marker + aria-label
      Legend.tsx            four-label legend
      ReportPanel.tsx       export + copy controls
      RunHistory.tsx        run list used by both result screens
      SceneHeader.tsx       inline SVG graveyard header scene
      sceneGeometry.ts      numbers behind the header scene: stones, moon, tree, fence
      stonePath.ts          the one arched stone outline, shared by StepMarker and the scene
      walkPlan.ts           pure: the beat of every stone, thread and trace entry in the rehearsal walk
    styles/
      tokens.css            CSS custom properties: palette, type scale, spacing
      tokens.ts             TypeScript table of palette pairs; source of truth for contrast tests
      global.css            resets, font stacks, base layout
      reduced-motion.css    @media (prefers-reduced-motion: reduce) overrides
      walk.css              the rehearsal walk: four keyframes and the rules that use them
  public/
    favicon.svg             page icon, the one file outside the token files with raw colour values
  tests/
    session.test.ts         reducer + selectors, no DOM, plus the correct and replay case
    extractor.test.ts       property tests with fast-check
    contrast.test.ts        WCAG contrast ratio assertions against tokens.ts table
    ImportStage.test.tsx    @testing-library/react + jsdom
    ReviewStage.test.tsx
    ScenarioStage.test.tsx
    RehearsalStage.test.tsx
    DeadStepStage.test.tsx
    App.test.tsx            click-through of the full loop, lantern uniqueness per click
    report.test.ts          exported report: equals the engine report, the disclaimer is one line
                            equal to the copy.ts constant, no double hyphen dash
    lantern.test.ts         lantern invariant: exactly one action at a time
    properties.test.ts      fast-check: extractor + replay + history invariants
    smoke.test.ts           reducer-level full loop against cache-flush-drill fixture
    CorrectReplay.test.tsx  correct and replay through the rendered app: three runs, two
                            revisions, run 1 unchanged
    correctedRunbook.ts     the corrected cache flush text as one exported constant
    TraceList.test.tsx      every entry shows its own badge, title and dependency
    StepMarker.test.tsx     one class and one aria-label per state, hover and glow rules, size, one line label
    ThreadLine.test.tsx     one class per state, sagging thread, snapped thread with a gap and its title
    GhostNode.test.tsx      SVG ghost, real text for name and kind, hidden prefix, contrast rows
    LineGutter.test.tsx     line numbers, highlighted range, wrapping at spaces, left border
    SceneHeader.test.tsx    sibling header, decorative SVG, shared stones, tree, moon halo, fog, clearance
    ReportPanel.test.tsx    two buttons, no empty status element, status after Copy
    accessibility.test.tsx  skip link, focus on stage change, native controls, no dialogs,
                            live region, lantern label, text for state, reduced motion
    styleRules.test.ts      no raw colour outside token files, 13px floor, tokens.css in step
                            with tokens.ts
    readSource.ts           reads CSS and TSX source from disk with node:fs; Vitest returns an
                            empty string for CSS imported with ?raw
    walkPlan.test.ts        beat numbers, the 650ms beat, the 4 second cap
    walkCss.test.ts         walk.css rules: scoped under the walk class, fill mode backwards,
                            delay by calc, only paint properties, no timer in the source
    favicon.test.ts         favicon file, its colours copied from tokens.css, the link in index.html
```

---

## State model (`session/`)

All session state is a single plain object managed by a pure reducer. React components
read state via selectors and dispatch typed actions. No state lives inside components
except transient form field values.

### `SessionState`

```ts
type Stage =
  | "import"
  | "review"
  | "scenario"
  | "rehearsal"
  | "dead-step"
  | "history";

interface ProposedDependency {
  name: string;
  kind: DependencyKind;
  sourceLine: number;   // 1-based line within the document
}

interface ReviewedStep {
  parsed: ParsedStep;                // from the engine
  proposals: ProposedDependency[];   // produced by extractDependencies on SUBMIT_IMPORT
  confirmed: Dependency[];           // accepted dependencies (possibly empty)
  reviewed: boolean;                 // true once the user has acted on proposals
}

interface HistoryEntry {
  runNumber: number;           // 1-based, increments with every new run
  rawText: string;             // snapshot of the document text this run used
  revisionId: string;          // parseRunbook(rawText).revisionId for this run
  steps: Step[];               // the Step[] passed to runRehearsal for this run
  scenario: Scenario;          // the Scenario passed to runRehearsal for this run
  trace: Trace;                // the Trace returned by runRehearsal
  meta: ReportMetadata;        // metadata for generateReport
}

interface SessionState {
  stage: Stage;
  rawText: string;                   // current runbook text in the editor
  parsed: ParsedRunbook | null;      // result of parseRunbook(parsedText)
  parsedText: string | null;         // the text that was parsed; null exactly when there is no parse (W1)
  reviewedSteps: ReviewedStep[];     // parallel to parsed.steps
  scenarioName: string;
  scenarioResources: Record<string, boolean>;   // name -> toggled; persists across stage returns
  scenarioAssumptions: Record<string, boolean>; // name -> toggled; persists across stage returns
  currentTrace: Trace | null;
  currentMeta: ReportMetadata | null;
  history: HistoryEntry[];           // oldest first; append-only
  viewingRun: number | null;         // run number being viewed; null means the latest run
  seededRevisionIds?: string[];      // revisions whose fixture sample scenario was applied
}
```

`viewingRun` is the only field that records which history entry is selected. It holds
a run number. When `null`, the UI shows the most recently completed run.

### Actions

```ts
type Action =
  | { type: "SET_RAW_TEXT"; text: string }
  | { type: "LOAD_FIXTURE"; fixtureId: "cache-flush-drill" | "db-failover-drill" }
  | { type: "SUBMIT_IMPORT" }                        // triggers parseRunbook
  | { type: "ACCEPT_DEPENDENCY"; stepId: string; dep: Dependency }
  | { type: "REMOVE_DEPENDENCY"; stepId: string; dep: Dependency }
  | { type: "RENAME_DEPENDENCY"; stepId: string; oldName: string; newDep: Dependency }
  | { type: "ADD_DEPENDENCY"; stepId: string; dep: Dependency }
  | { type: "MARK_STEP_REVIEWED"; stepId: string }
  | { type: "ACCEPT_ALL_PROPOSALS" }                 // accepts every open proposal (not a discarded one), marks all reviewed
  | { type: "ADVANCE_TO_SCENARIO" }
  | { type: "SET_SCENARIO_NAME"; name: string }
  | { type: "TOGGLE_RESOURCE"; name: string }
  | { type: "TOGGLE_ASSUMPTION"; name: string }
  | { type: "RUN_REHEARSAL" }                        // triggers runRehearsal
  | { type: "REPLAY" }                               // reruns current scenario against current doc
  | { type: "SELECT_HISTORY_ENTRY"; runNumber: number }
  | { type: "RETURN_TO_IMPORT" }                     // keeps rawText as it is
  | { type: "RETURN_TO_REVIEW" };                    // parses the editor text first when it is not the parsed text
```

The reducer is a single `reduce(state: SessionState, action: Action): SessionState`
function that returns a new object without mutating the input. It calls engine
functions (`parseRunbook`, `runRehearsal`) directly as pure function calls; it never
triggers I/O or side effects. Report generation and file download are handled in
`ReportPanel.tsx` as event handlers, not in the reducer.

The initial state has `stage: "import"`, empty text, and empty history.

Scenario toggle maps (`scenarioResources`, `scenarioAssumptions`) survive
`RETURN_TO_IMPORT`, `RETURN_TO_REVIEW`, and a new `SUBMIT_IMPORT`. Ticks belong to
confirmed dependencies only. On `SUBMIT_IMPORT` the new map has one entry for every name
that is an open proposal or confirmed in the new import. A name that is in the current
map keeps its value, so after an edit the names accepted again keep their ticks, and a
name that is new starts unavailable or unconfirmed (value `false`). Names that no longer
appear are removed. This carry over is the only place a tick lives on a name that is not
confirmed yet. `ADVANCE_TO_SCENARIO`, `RUN_REHEARSAL` and `REPLAY` each first call
`pruneToggles`, which drops every entry whose name and kind is not a confirmed
dependency of some step at that moment. So a requirement that is first accepted after
the scenario screen was opened or a run was made starts unchecked. The scenario that is
built for the engine, stored in the history entry and written in the report
(`selectCurrentScenario`) lists only names that are confirmed on a reviewed step and
ticked. The maps are built and pruned in one pass over the names (`toggles.ts`), never
copied once per name.

`SET_RAW_TEXT` stores the text with CRLF, lone CR, U+2028 and U+2029 converted to LF
before storing (W3, engine US-1.8). This keeps the editor text, the line numbers, and the
revision id all consistent. It is accepted on the import stage only (W2).

`LOAD_FIXTURE` takes a `fixtureId` of `"cache-flush-drill"` or `"db-failover-drill"`.
It sets `rawText` to the fixture text (normalised to LF) and nothing else: no toggle and
no scenario name. The sample scenario belongs to the fixture text, not to the button.
`ADVANCE_TO_SCENARIO` applies it (`seedSampleScenario`) when the current text is exactly
the text of a fixture and the parsed revision is that text, and that revision id is not
in `seededRevisionIds`. Applying it sets `scenarioName` to the sample name, ticks each
sample name that is a confirmed dependency, and adds the revision id to
`seededRevisionIds`, an optional list on `SessionState`. A tick the user removed
afterwards is not put back, because the revision id is already there. A document that is
not exactly a fixture text is never seeded, whatever was loaded before it. This lets a
fixture rehearsal reach `RUN_REHEARSAL` in one click after `SUBMIT_IMPORT`,
`ACCEPT_ALL_PROPOSALS` and `ADVANCE_TO_SCENARIO`. After "Edit runbook", a changed step and
a second pass through review, the new revision is not a fixture, so nothing is seeded
and the earlier ticks, carried over by `SUBMIT_IMPORT`, are kept.

`SUBMIT_IMPORT` on a document whose text did not change since the last parse (same
revision id) keeps the existing `reviewedSteps` instead of discarding the review. This
lets the user return to import, make no changes, and submit again without losing work.

`RETURN_TO_IMPORT` and `RETURN_TO_REVIEW` both set `viewingRun` back to `null`.

### The parsed text and the action preconditions (fifth outside review, V1 and V2)

The reducer holds the invariant by itself, without leaning on which buttons the screens
show.

**Rule one: the steps in the state belong to the text they were parsed from.**
`SessionState.parsedText` keeps the text that `parseRunbook` read, next to `parsed` and
`reviewedSteps`. It is not optional (W1): its type is `string | null`, null exactly when
there is no parse. `SUBMIT_IMPORT` sets it to the editor text. `selectHasParse(state)` is
true when `parsed` is set and `parsedText` is a string. A state object with a parse and
no parsed text, the shape an older reducer produced, is treated as not parsed.
`selectParsedText(state)` returns the parsed text, or the empty string when there is no
parse: nothing falls back to the editor text. The review screen (the numbered text, the unclosed fence note and
`requiredLineNotes`), the title in `ReportMetadata`, `seedSampleScenario` and the
`rawText` of a history entry all read the parsed text, never `rawText`. Only the import
screen shows the editor text. `RETURN_TO_REVIEW`, when there is no parse or `rawText` is
not the parsed text, does what `SUBMIT_IMPORT` does (a blank text changes nothing), so
the review screen shows steps and proposals of the editor text. `ADVANCE_TO_SCENARIO`,
`RUN_REHEARSAL` and `REPLAY` change nothing while the two texts differ or there is no
parse.

**Rule three (W2): the editor text only changes on the import stage.** `SET_RAW_TEXT`
and `LOAD_FIXTURE` are refused on every other stage, so outside the import stage the
editor text is always the parsed text and every enabled button does something.

**Rule four (W2): one eligibility function per action.** `session/eligibility.ts`
exports a function per action (`canSetText`, `canSubmitImport`, `canAcceptDependency`,
`canRemoveDependency`, `canRenameDependency`, `canAddDependency`, `canMarkStepReviewed`,
`canAcceptAll`, `canAdvanceToScenario`, `canSetScenarioName`, `canToggle`, `canRunRehearsal`, `canReplay`,
`canSelectHistoryEntry`, `canReturnToReview`). The reducer returns the same state object
when the function says no, and each screen enables its button with the same function, so
an enabled button is one whose action the reducer accepts in that state.

**Rule two: every action has a precondition, and the reducer returns the same state
object when it does not hold.**

| Action | Stages it is allowed in | What else must hold |
|--------|-------------------------|---------------------|
| `SET_RAW_TEXT` | import | nothing (W2) |
| `LOAD_FIXTURE` | import | nothing (W2) |
| `SUBMIT_IMPORT` | import | the text is not blank |
| `ACCEPT_DEPENDENCY` | review | the step exists and has an open proposal with that name and kind (W5) |
| `REMOVE_DEPENDENCY` | review | the step exists and has that dependency confirmed (W4) |
| `RENAME_DEPENDENCY` | review | the step exists, has the old dependency confirmed, and the trimmed new name is not empty and not the same (W4) |
| `ADD_DEPENDENCY` | review | the step exists, the trimmed name is not empty and the step does not already hold it (W4, W5) |
| `MARK_STEP_REVIEWED` | review | the step exists and is not reviewed yet |
| `ACCEPT_ALL_PROPOSALS` | review | there is at least one step |
| `ADVANCE_TO_SCENARIO` | review | a parse exists, there is at least one step and every step is reviewed (the condition that enables "Start scenario"), and `rawText` is the parsed text |
| `SET_SCENARIO_NAME` | scenario | nothing |
| `TOGGLE_RESOURCE`, `TOGGLE_ASSUMPTION` | scenario | the name with that kind is confirmed on a reviewed step (US-W3.8) |
| `RUN_REHEARSAL` | scenario | a parse exists, every step is reviewed, and `rawText` is the parsed text |
| `REPLAY` | rehearsal, dead-step, history | the same three conditions as `RUN_REHEARSAL` |
| `SELECT_HISTORY_ENTRY` | any | the run number is in the history |
| `RETURN_TO_IMPORT` | any | nothing |
| `RETURN_TO_REVIEW` | any | with no parse, or an editor text that differs from the parsed text: as `SUBMIT_IMPORT`, and refused when the text is blank |

"A parse exists" means `selectHasParse`: `parsed` is set and `parsedText` is a string.
A dependency action that is refused, for a step id that does not exist or otherwise,
returns the same state object: no tick is pruned and no array is rebuilt (W4).

A run is made from all steps of the revision (`selectAllSteps`), never from the filtered
`selectCurrentSteps`. With every step reviewed the two are equal, so the filter cannot
drop a step whose requirement was not ticked. Each dispatch in `apps/web/src` matches
the table through the eligibility functions: Review steps, Accept all proposed, Start
scenario, Run rehearsal, Replay and Edit dependencies are disabled when the reducer
would refuse them, and the Add button of a step card is disabled while its name is
empty after trimming or already on the step.

`ACCEPT_ALL_PROPOSALS` accepts every open proposal in every `ReviewedStep` (a proposal
that is neither confirmed nor discarded, see `selectOpenProposals`), adds each to
`confirmed`, and sets `reviewed: true` on every step. A proposal the user discarded
stays out. This is the "three clicks" path: load fixture, accept all, run rehearsal.

`ReportMetadata.runbookTitle` is the text of the first level-one heading in the
document (a line starting with one hash and a space). When no H1 is present it falls
back to "Untitled runbook". The value is derived by `selectRunbookTitle(state)`, not
taken from the first step title.

`REPLAY` reruns `RUN_REHEARSAL` using the current `scenarioResources`,
`scenarioAssumptions`, and `reviewedSteps` without changing any stage or returning to
review. It is a shortcut available from the rehearsal and dead-step views.

`SELECT_HISTORY_ENTRY` sets `viewingRun` to the given `runNumber`. When the given
run number is the latest entry's run number, `viewingRun` is set to null (viewing
the latest is the default state). When the run number is not in history, the action
is ignored and state is returned unchanged.

The screen shown is determined by the viewed entry's outcome, not by `state.stage`
alone. When `viewingRun` is non-null and the viewed entry has `outcome: "blocked"`,
`App.tsx` renders `DeadStepStage`. When the viewed entry has `outcome: "completed"`,
`App.tsx` renders `RehearsalStage`. This allows navigating history without changing
the stage field.

Both `RehearsalStage` and `DeadStepStage` render a `RunHistory` component that lists
all history entries newest-first. Each entry is a button that dispatches
`SELECT_HISTORY_ENTRY`. The currently viewed entry is marked `aria-current="true"`.
The list is headed "Run history" (`HISTORY_HEADING`), which is true with one run or
many, and it is shown even when it holds only the current run, so that run stays
selectable (US-W6.3, US-W6.4).

When `state.viewingRun` is non-null, both result screens show a notice paragraph
(the `VIEWING_RUN_NOTICE` copy string) and a "Back to latest run" button (id
`back-to-latest`, the `VIEWING_BACK_TO_LATEST` copy string). Clicking it dispatches
`SELECT_HISTORY_ENTRY` with the latest run number, which the reducer resolves to
`viewingRun: null`.

The disclaimer (`REHEARSAL_DISCLAIMER`) is rendered once per screen, adjacent to the
outcome message, in `RehearsalStage`. In `DeadStepStage` it appears once below the
trace list. It is not rendered inside `ReportPanel`.

### Selectors (`selectors.ts`)

```ts
// Pure functions over SessionState. No side effects.

selectRunbookTitle(state): string            // first H1 heading in rawText, or "Untitled runbook"
selectReviewedSteps(state): ReviewedStep[]
selectAllReviewed(state): boolean         // true when every step is reviewed
selectUnreviewedCount(state): number      // number of steps not yet reviewed
selectDependencyNames(state): { resources: string[]; assumptions: string[] }
selectCurrentScenario(state): Scenario
selectCurrentSteps(state): Step[]         // all reviewed steps as Step[]
selectAllSteps(state): Step[]             // every step of the revision as Step[]; what a run uses
selectParsedText(state): string           // the text that was parsed, else ""; never rawText
selectHasParse(state): boolean            // parsed is set and parsedText is a string
selectCurrentTrace(state): Trace | null
selectHistory(state): HistoryEntry[]      // newest first
selectViewedEntry(state): HistoryEntry | null  // entry for viewingRun, or latest, or null
selectLanternTarget(state): string        // derived, never stored in state
```

`selectCurrentSteps` includes only entries where `reviewed === true`, mapping each
`confirmed` array to `requiredDependencies`.

`selectViewedEntry` returns the entry whose `runNumber` equals `state.viewingRun`, or
the latest entry when `viewingRun` is null, or null when history is empty. It is used
by `RehearsalStage` and `DeadStepStage` to retrieve the entry being displayed.

`selectLanternTarget` is the sole source of truth for which element carries the
lantern. It must never be stored in `SessionState`. Its return value is derived fresh
from the current state on every render. The lantern target for every stage and
sub-state is defined in the table below.

#### Lantern target table

| Stage | Sub-state | Lantern target element id |
|-------|-----------|--------------------------|
| import | text area empty | textarea#runbook-input |
| import | text present, not yet submitted | button#submit-import |
| import | text present, submitted (parse done) | button#submit-import |
| review | one or more steps not reviewed | button#accept-all-proposals |
| review | all steps reviewed | button#advance-to-scenario |
| scenario | (any) | button#run-rehearsal |
| rehearsal (completed) | viewing latest run | button#edit-runbook |
| dead-step | (any) | button#edit-runbook |
| history (viewing an earlier run) | (any) | button#edit-runbook |

A blocked run always advances directly to the dead-step stage. The rehearsal stage
only appears when the outcome is `"completed"`. `selectLanternTarget` returns
`"edit-runbook"` for the rehearsal stage without branching on outcome.

---

## Dependency extractor (`extractor/dependencyExtractor.ts`)

```ts
interface ProposedDependency {
  name: string;
  kind: DependencyKind;
  sourceLine: number;   // 1-based line within the document
}

function extractDependencies(step: ParsedStep): ProposedDependency[]
```

Algorithm:

1. Split `step.bodyText` into lines. The first line of `bodyText` is at
   `step.sourceLines.startLine`; add the offset when recording `sourceLine`. Lines that
   `fencedLineFlags` marks are skipped.
2. A line is a declaration candidate when it matches
   `^H*Required:` followed by at least one horizontal white space character H, case
   insensitive. H is the horizontal white space class of US-W2.2: space, tab, no-break
   space (U+00A0) and the other Unicode space separators (U+1680, U+2000 to U+200A,
   U+202F, U+205F, U+3000). The indentation before the word is H too, so a pasted
   no-break space is indentation. The rest of the line is the declaration text.
3. The declaration text is read as a whole, left to right, never with a global search:
   one or more items, each `` `name` `` then optional horizontal white space then
   `(resource)` or `(assumption)`, separated by commas with optional white space, and
   one optional full stop at the end with nothing after it. Any other text, a stray
   comma, a missing kind or a name that is empty once trimmed makes the whole line
   invalid, and nothing is proposed from it.
4. The name is trimmed. Two items on one line with the same trimmed name and kind are
   one item. Emit `{ name, kind, sourceLine }` for each item.
5. Only emit names where `step.bodyText.includes(name)` is true (belt-and-suspenders
   guard).
6. Return proposals in document order. Identical declarations on different lines stay
   two proposals, one per line, so "Accept" can carry the line of the clicked row.
7. `findMalformedRequiredLines` returns the lines that start with `Required:` (after
   optional horizontal white space, the class H of step 2) outside a fence and fail step 3. `findMarkedRequiredLines`
   returns the lines where `Required:` comes after a list marker or a quote marker.
   They are not declarations. `StepCard` shows a note for each, in line order.

A `Required:` line inside a code span that runs over several lines is still a
declaration (deliberate, US-W2.2a): reading spans across lines could hide a real
requirement, and blocking is the safe side.

This function is pure. It takes a `ParsedStep` and returns an array. It never reads
the DOM, never calls the engine, and never infers names beyond what is literally in the
text.

---

## Application flow

```
[Import stage]
  User pastes text or loads fixture
       |
       v SUBMIT_IMPORT
  parseRunbook(rawText)  ->  parsed: ParsedRunbook
  extractDependencies per step  ->  proposals per ReviewedStep
  scenarioResources / scenarioAssumptions: existing names kept, new names start false
       |
       v
[Review stage]
  User accepts / removes / renames / adds deps per step (inline forms, no modals)
  "Accept all proposed" marks all reviewed in one action
  "Start scenario" enabled only when every step is reviewed
  Count of unreviewed steps shown
       |
       v ADVANCE_TO_SCENARIO
[Scenario stage]
  Unique dep names listed; toggles pre-populated from persisted map
  User toggles resources / assumptions; names scenario
       |
       v RUN_REHEARSAL
  runRehearsal(steps, scenario, revisionId)  ->  Trace
  New HistoryEntry appended (runNumber, rawText snapshot, revisionId, steps, scenario, trace, meta)
       |
       +-- outcome "blocked" --> [Dead-step stage]
       |
       +-- outcome "completed" --> [Rehearsal trace view]
       |
  REPLAY (from rehearsal or dead-step):
  Reruns with current scenario and steps, appends new HistoryEntry
       |
       v RETURN_TO_IMPORT or RETURN_TO_REVIEW
[Correct and replay: back to Import or Review, history preserved]
```

---

## Visual design: Graveyard at Night

This section is normative for the costume-contest judging category. Every specification
here is a testable criterion or a design contract. Implementors must not substitute
decorative alternatives that hide meaning.

### Palette

```
--color-bg            #0a0c0f    Background (near-black)
--color-surface       #12161c    Card and panel surface
--color-surface-raised #1a2029   Elevated surface (tooltips, raised cards)
--color-border        #2a3340    Subtle border / headstone fill
--color-border-strong #3d4f61    Prominent border

--color-text-primary  #d6dce6    Main text
--color-text-secondary #8a9bb0   Secondary text
--color-text-dim      #6e8296    Dim / metadata (lightened for contrast compliance; see note)

--color-thread        #3d6b8c    Satisfied thread (muted teal)
--color-thread-active #6ab0d8    Active / lit thread
--color-lantern       #e8c97a    Lantern amber
--color-lantern-glow  rgba(232,201,122,0.18)   Lantern ambient glow

--color-observed      #6ab0d8    Observed label (teal)
--color-assumed       #a78bd4    Assumed label (lavender)
--color-simulated     #7cbf8e    Simulated label (sage)
--color-unresolved    #c46f6f    Unresolved label (muted red)

--color-ghost-fill    rgba(180,200,220,0.07)   Ghost node interior
--color-ghost-border  rgba(180,200,220,0.35)   Ghost node outline
--color-ghost-text    #8a9bb0    Ghost label text

--color-headstone     #2a3340    Step marker fill
--color-headstone-top #3d4f61    Step marker top edge
```

#### Derived tokens

These are defined in `tokens.css` and mirrored in `DERIVED_TOKENS` in `tokens.ts`;
`styleRules.test.ts` checks that the two files agree. No raw colour value (hex,
`rgb()`, `rgba()`, `hsl()`) appears anywhere in `apps/web/src` outside `tokens.css` and
`tokens.ts`; that test checks it too, over every `.css`, `.ts` and `.tsx` file.

```
--color-moon-fill            rgba(232, 201, 122, 0.18)  Moon halo, inner stop (no text on it)
--color-moon-disc            rgba(232, 201, 122, 0.42)  Moon disc (no text on it)
--color-moon-halo-clear      rgba(232, 201, 122, 0)     Moon halo, outer stop
--color-lantern-glow-strong  rgba(232, 201, 122, 0.4)   Peak of the lantern pulse (a shadow, no text on it)
--color-fog-clear            rgba(180, 200, 220, 0)     Fog gradient stops
--color-fog-mist             rgba(180, 200, 220, 0.14)  Centre of a fog band
--color-fog-mist-faint       rgba(180, 200, 220, 0.08)  Centre of the fainter blob in a band
--color-sky-top              #070b14    Top of the page sky gradient
--color-sky-horizon          #10161f    Lowest sky colour, about 240px down the page
--color-ground               #0d1117    Ground in the header scene and the page foot (no text on it)
--color-observed-tint        #1d2833    Trace badge background (observed at 12% over surface)
--color-assumed-tint         #242432    (assumed at 12% over surface)
--color-simulated-tint       #1f2a2a    (simulated at 12% over surface)
--color-unresolved-tint      #1d1b21    (unresolved at 6% over surface)
--color-unresolved-highlight #261b1d    Highlighted source lines (unresolved at 15% over bg)
```

The unresolved badge tint uses 6% instead of 12% because the label colour on a 12%
tint drops to about 4.4:1. The tints that sit behind text, the sky colours, and the fog
at its brightest point have rows in `PALETTE_PAIRS`: text-primary, text-secondary and
text-dim on `--color-sky-top` and `--color-sky-horizon` (page text sits on the sky
gradient), and text-primary and text-secondary on the fog peak (`#272f3a`, the fog mist
at 14% over the horizon colour). The fog bands sit low in the scene and the name sits
above them, so the row is a floor, not a measured overlap. The moon, the lantern glow
and the ground have no text on them, so they have no row. The fog bands never overlap
each other, so the peak is a single band.

#### Contrast ratios (WCAG formula, all values verified)

Ratios listed as: on bg (#0a0c0f) / on surface (#12161c) / on raised (#1a2029) / on headstone (#2a3340).

| Token | on bg | on surface | on raised | on headstone |
|-------|-------|------------|-----------|--------------|
| text-primary #d6dce6 | 14.21 | 13.17 | 11.88 | 9.26 |
| text-secondary #8a9bb0 | 6.90 | 6.39 | 5.77 | 4.49 |
| text-dim #6e8296 | approx 4.5 | approx 4.2 | approx 3.8 | approx 2.9 |
| thread-active #6ab0d8 | 8.22 | 7.62 | 6.87 | 5.36 |
| lantern #e8c97a | 12.18 | 11.29 | 10.19 | 7.94 |
| assumed #a78bd4 | 6.79 | 6.30 | 5.68 | 4.43 |
| simulated #7cbf8e | 9.05 | 8.38 | 7.56 | 5.89 |
| unresolved #c46f6f | 5.46 | 5.06 | 4.56 | 3.55 |
| thread #3d6b8c (graphic) | 3.43 | 3.18 | 2.87 | 2.24 |

Notes:
- `text-dim` was originally `#566677` (ratios 3.32 / 3.08 / 2.78 / 2.16), which
  fails AA for small text everywhere. It has been lightened to `#6e8296` to reach
  approximately 4.5 on the main background. Use `text-dim` only for interface
  metadata text at 13px or larger on `--color-bg` or `--color-surface`. Do not use
  it on `--color-surface-raised` for small text.
- Line numbers and revision ids use `--color-text-secondary` (not `text-dim`)
  because they are rendered at small sizes (13px) and must pass AA on every surface.
- `text-secondary` on `--color-headstone` is 4.49, which is marginally below 4.5. Do
  not use `text-secondary` as text colour on headstone fill for body-size text. Use
  `text-primary` on headstones instead.
- `assumed #a78bd4` on headstone is 4.43. Do not use `assumed` as text on headstones.
- `unresolved #c46f6f` on headstone is 3.55. Do not use `unresolved` as text on
  headstones.
- Text placed on headstone fill must use `text-primary #d6dce6` (9.26) or
  `lantern #e8c97a` (7.94) to reach 4.5.
- `thread #3d6b8c` is a meaningful graphic (the satisfied-thread line). It must reach
  3:1 on every surface it is drawn on. It passes on bg (3.43) and surface (3.18) but
  fails on raised (2.87) and headstone (2.24). Do not draw thread lines directly over
  raised or headstone surfaces without increasing stroke opacity or switching to
  `thread-active`.
- No colour-only state. Each label colour is paired with its text name.

#### Contrast unit test

A file `apps/web/src/styles/tokens.ts` exports a `PALETTE_PAIRS` table: an array of
`{ fg: string; bg: string; label: string; minRatio: number }`. The table covers every
foreground/background combination listed in the ratios table above. The CSS custom
properties in `tokens.css` must be generated from or checked against this table (a
comment in `tokens.css` referencing `tokens.ts` is sufficient; they must stay in
sync).

A test file `apps/web/tests/contrast.test.ts` imports `PALETTE_PAIRS` and exports a
pure `wcagRatio(hex1: string, hex2: string): number` function. For every row in
`PALETTE_PAIRS` the test asserts `wcagRatio(row.fg, row.bg) >= row.minRatio`. This
test runs as part of `npm test` and is the authoritative check for palette compliance.

### Type scale

Three system font stacks are used. No web fonts are loaded.

```css
--font-heading: "Iowan Old Style", "Palatino Linotype", "Book Antiqua",
                Georgia, serif;
  /* Headings: reads like carved stone. */

--font-ui: system-ui, sans-serif;
  /* Interface text, labels, buttons. */

--font-mono: ui-monospace, "Cascadia Code", "Fira Mono", Menlo, monospace;
  /* Runbook text, line numbers, revision ids, dependency names. */
```

The minimum text size is 13px anywhere in the app. No text is rendered smaller.
`global.css` raises form controls and `small`, `sub`, `sup` to the floor with
`max(..., var(--text-sm))`, every other font size is a type token, and
`styleRules.test.ts` checks both.

```
--text-sm:    0.8125rem  / 13px   line-height 1.5   (line numbers, secondary labels)
--text-base:  0.9375rem  / 15px   line-height 1.6   (body, interface prose)
--text-lg:    1.125rem   / 18px   line-height 1.4   (step titles)
--text-xl:    1.375rem   / 22px   line-height 1.3   (stage headings)
--text-2xl:   1.75rem    / 28px   line-height 1.2   (scene title in header)
```

Body and interface text use `--font-ui` at `--text-base`. Runbook text, line numbers,
revision ids, and dependency names use `--font-mono` at `--text-sm` or `--text-base`.
Stage headings use `--font-heading` at `--text-xl` or `--text-2xl`.

### Spacing scale

```
--space-1: 0.25rem   4px
--space-2: 0.5rem    8px
--space-3: 0.75rem   12px
--space-4: 1rem      16px
--space-5: 1.25rem   20px
--space-6: 1.5rem    24px
--space-8: 2rem      32px
--space-10: 2.5rem   40px
--space-12: 3rem     48px
```

### Layout

Single-column primary content area, max-width 860px, centered, horizontal padding
`--space-4` on narrow viewports, `--space-8` from 640px up. The left gutter (line
numbers) is a fixed-width column of 48px. On viewports below 640px the layout
collapses to full-width with no gutter padding. All stages share the same shell.

The main content column uses CSS grid or flex. No tables are used for layout.

---

## Scene: Graveyard at Night

The page has a sense of place. The scene is not purely decorative; it frames the
product identity and the graveyard metaphor without hiding any functional state.

### Page: sky and ground

The page is part of the scene, so the content reads as standing in it.

- Sky: `body` paints a vertical gradient from `--color-sky-top` at 0 through
  `--color-sky-horizon` at 240px to `--color-bg` at 900px, over a `--color-bg` base. It
  does not repeat. Page text sits on this gradient, so its rows in `PALETTE_PAIRS` are
  the contrast proof.
- Layout: `body` is a flex column with a minimum height of the viewport. `#root` grows
  (`flex: 1 0 auto`) so the ground strip is always at the foot of the page, never
  floating mid-screen on a short page.
- Ground strip: `body::after`, 88px tall, empty, decorative, no pointer events. It
  repeats the header fence: two rails (2px, `--color-border-strong`), a row of pickets
  4px wide every 14px in front of the ground line, a ground line in `--color-border`,
  and `--color-ground` below it. It spans the full viewport width, so it carries the
  fence line past the edges of the 860px content column.
- `main` keeps `--space-12` of padding at the bottom so the last control never touches
  the strip.

### Header scene (`SceneHeader.tsx`)

An inline SVG block at the top of the page, `aria-hidden="true"`. All content inside
is decorative and must not carry any functional state.

Dimensions: the width of the content column, 200px tall from 640px up, and 110px tall
below 640px. The view box is 800 by 200 with `preserveAspectRatio="xMaxYMax slice"`, so
a narrow screen keeps the right side (moon and tree) and crops the left. The SVG has no
background of its own: the page sky shows through, so the scene has no seam.

All geometry (stone positions and sizes, the moon, the tree limbs, the picket path) is
in `components/sceneGeometry.ts`, and the shared stone outline is in
`components/stonePath.ts`. Colours are set by `SceneHeader.css` classes from tokens, not
by attributes. Structure, back to front:

1. A `<defs>` block with the shared stone `<path id="scene-stone">`, which is the same
   outline `StepMarker` draws (`STONE_PATH`), and a `<radialGradient>` for the moon halo
   from `--color-moon-fill` to `--color-moon-halo-clear`.
2. The moon: a halo circle (radius 56, filled with the gradient) under a disc (radius
   22, fill `--color-moon-disc`, stroke `--color-lantern` at opacity 0.5). It sits at
   x 640, y 56, so the halo starts at x 584.
3. A faint back row of five stones (opacity 0.55).
4. A bare tree on the right: eight limbs as stroked paths, one trunk and seven branches,
   stroke `--color-headstone`, round caps, every coordinate at x 702 or more.
5. A front row of thirteen stones, each a `<use>` of the shared outline with a
   transform that scales it to its own width (22 to 32) and height (34 to 70), so the
   heights vary. Fill `--color-headstone`, stroke `--color-headstone-top`, a
   non-scaling 1.5px stroke, as on `StepMarker`. One stone leans 7 degrees about the
   middle of its base. One stone has a small cross on top (a 20px high path in the same
   colours).
6. The ground: a `--color-ground` rectangle from y 176 to the bottom, with a
   `--color-border` ground line at y 176.
7. The fence in front of the ground line: two rails at y 158 and y 168 in
   `--color-border-strong`, and pointed pickets 4px wide every 14px, drawn last.

Clearance rule, checked by `SceneHeader.test.tsx` from the geometry: no stone or cross
rises above y 88 (the name and tagline occupy about y 24 to 77), and the moon halo and
every tree limb stay at x 570 or more (at 640px wide the tagline ends near x 562).
Nothing dark ever sits behind the text.

The SVG carries no text and no `<title>`. It is `focusable="false"` and
`aria-hidden="true"`.

The product name and tagline are a sibling `<header>` element of the SVG. The name is
an `<h1>` in `--font-heading` at `--text-2xl`, `--color-text-primary`. The tagline is a
`<p>` in `--font-ui` at `--text-sm`, `--color-text-secondary`, directly below it.

- From 640px up, the header is placed over the top left of the scene: 48px from the left
  and `--space-6` from the top, where the clearance rule above keeps every silhouette
  out from behind it.
- Below 640px, the scene becomes a column. The header sits above the SVG in normal flow
  (padding `--space-4` above, `--space-2` below), so the text never overlaps the
  silhouettes on a narrow screen.

Why the text is not in the SVG: the SVG is scaled to fit the page, so text inside it
shrinks with the scene and falls below the 13px floor on narrow screens. Text in the
header element uses the type tokens and stays at a fixed size.

### Fog layer

Two bands of fog sit over the lower part of the header scene, under the name and
tagline. They are plain `<div>` elements, `aria-hidden="true"`, `pointer-events: none`,
and each is the scene width times two.

- Each band paints two soft radial blobs (`--color-fog-mist` and
  `--color-fog-mist-faint`, fading to `--color-fog-clear`) on a tile that is half the
  band wide, repeated across. Each blob fits inside its tile, so the tiles meet without
  a seam. The mist alpha is 0.14 at the centre, which is visible on the sky, where the
  old 0.04 was not.
- `.scene-header__fog--low`: bottom 0, 76px tall, `animation: fog-drift-left 70s linear
  infinite`.
- `.scene-header__fog--high`: bottom 68px, 60px tall, `animation: fog-drift-right 95s
  linear infinite`. The two bands do not overlap, so the brightest fog is one band.
- Below 640px the bands are 44px and 36px tall, so they stay inside the shorter SVG.

```css
@keyframes fog-drift-left {
  from { transform: translateX(0); }
  to   { transform: translateX(-50%); }
}

@keyframes fog-drift-right {
  from { transform: translateX(-50%); }
  to   { transform: translateX(0); }
}
```

Moving a band by 50% of its own width is exactly one tile, so each loop is seamless and
the two bands move in opposite directions.

Under `prefers-reduced-motion: reduce` the global rule sets `animation: none` on every
element, so both bands stand still at their start position and stay visible.

### Rehearsal path (vertical graveyard layout)

When the app is in the `rehearsal` or `dead-step` stage, the trace is shown as a
vertical path through the graveyard. One headstone per step, the thread running between
them, lit up to the last step that passed, broken and frayed at the dead step, dashed
and dim after it.

#### Path column

The result screens use a two column grid, `.graveyard-layout`: a 136px path column and
a flexible result column, with a `--space-6` gap, from 900px up. Below 900px it is one
column. 136px holds the stone at its designed 48 by 64 size with "Blocked here." (about
90px of 13px text) on one line below it. The stone SVG is `flex: none` at 48 by 64 and
never shrinks. The marker is centred in the column and may grow to fit its label, and
the label is `white-space: nowrap`. Each step (stone plus the thread below it) is a
centred column, so the thread sits under the middle of the stone.

#### Headstone shapes (SVG)

Each headstone is an inline SVG element, approximately 48px wide and 64px tall at
desktop. The shapes below use `currentColor` so the fill and stroke are controlled by
CSS.

Default headstone (arch-top rectangle):
```svg
<svg width="48" height="64" viewBox="0 0 48 64" aria-hidden="true">
  <path d="M6,64 V24 Q6,6 24,6 Q42,6 42,24 V64 Z"
        fill="var(--color-headstone)" stroke="var(--color-headstone-top)"
        stroke-width="2"/>
</svg>
```

Passed headstone (green top border):
```svg
<!-- Same path, stroke changed to var(--color-simulated) -->
```

Blocked headstone with crack (SVG crack overlay):
```svg
<svg width="48" height="64" viewBox="0 0 48 64" aria-hidden="true">
  <path d="M6,64 V24 Q6,6 24,6 Q42,6 42,24 V64 Z"
        fill="var(--color-headstone)" stroke="var(--color-unresolved)"
        stroke-width="2"/>
  <!-- Crack: a jagged lightning-bolt path drawn in unresolved colour -->
  <path d="M24,10 L20,28 L26,28 L18,52"
        stroke="var(--color-unresolved)" stroke-width="1.5"
        fill="none" opacity="0.7"/>
</svg>
```
Visible text below: "Blocked here." in `--color-text-primary` on `--color-headstone`.

Not-reached headstone (dimmed, dashed border):
```svg
<!-- Same arch path, fill var(--color-ghost-fill),
     stroke var(--color-ghost-border), opacity 0.5 -->
```
Visible text below: "Not reached" in `--color-text-secondary`.

The step index number (1-based) is rendered as an SVG `<text>` element centred inside
the headstone shape, using `--font-mono --text-sm --color-text-primary`. On the
blocked headstone the number uses `--color-lantern`.

A step that is "not reached" is not a ghost. Ghost means only: a missing dependency,
rendered as a `GhostNode` floating beside the dead-step headstone.

#### Thread segments (SVG)

Thread lines connect adjacent headstones. Each thread is one SVG, 24 by 44, centred
under the stone above it, with `aria-hidden="true"`. The state is a class on the
wrapper (`thread-line--pending`, `--satisfied`, `--broken`, `--dashed-dim`), and
`ThreadLine.css` turns it into colour and dashes. A thread hangs, so it is drawn as a
slightly sagging curve (`M12,0 Q16,22 12,44`, a 4 unit bow), not a straight line. Stroke
width 2, round caps.

States:
- Pending: stroke `--color-border`, stroke-dasharray `4 4`.
- Satisfied: stroke `--color-thread-active`, solid. `--color-thread` must not be
  used directly on raised or headstone surfaces (see contrast note above).
- Broken (blocked transition): a thread that has visibly snapped. An upper strand runs
  from the top to y 12 and a lower strand from the bottom to y 32. Each ends in three
  frayed strands (1.5 wide) that fan out by up to 4 units, the upper ones ending at
  y 19 at the lowest and the lower ones at y 25 at the highest, so a gap of at least 6
  units stays open between the two frayed ends. Stroke `--color-unresolved` for all of
  it. The SVG keeps a `<title>` that reads "Blocked transition".
- Dashed / dim (after the blocked step): stroke `--color-border`, stroke-dasharray
  `4 4`, opacity 0.4.

Reduced-motion: dasharray animation removed; broken variant still renders statically.

#### Lantern

The lantern is an inline SVG icon drawn adjacent to the primary action button.
Dimensions: 14px wide, 18px tall. Structure:
- A rectangular lantern body: `<rect x="2" y="4" width="10" height="12" rx="2"
  fill="var(--color-lantern-glow)" stroke="var(--color-lantern)" stroke-width="1.5"/>`.
- A bail (handle) at the top: `<path d="M5,4 Q7,1 9,4" stroke="var(--color-lantern)"
  stroke-width="1.5" fill="none"/>`.
- A light glow: `<circle cx="7" cy="10" r="2.5" fill="var(--color-lantern)"
  opacity="0.6"/>`.

The lantern badge button also carries `data-lantern="true"`. A CSS rule on
`[data-lantern="true"]` gives that one element a soft lantern glow that pulses slowly:
`box-shadow: 0 0 6px 0 var(--color-lantern-glow)` at rest, and an `animation:
lantern-pulse 4s ease-in-out infinite alternate` that grows it to `0 0 18px 3px
var(--color-lantern-glow-strong)`. The glow is a box shadow, so it never covers the
focus outline. The icon inside carries a small drop shadow in the same colour. The
accessible label is "Next action" (not "Next step", to avoid confusion with runbook
steps).

```css
@keyframes lantern-pulse {
  from { box-shadow: 0 0 6px 0 var(--color-lantern-glow); }
  to   { box-shadow: 0 0 18px 3px var(--color-lantern-glow-strong); }
}
```

Under `prefers-reduced-motion: reduce` the pulse stops and the resting glow stays, so
the next action is still marked.

---

## Rehearsal walk

Both result screens (completed and dead step) show the run as a walk when a run that
was just produced is shown. The idea of the product is a walk along a path that stops
where the thread breaks, so the screen shows it. The walk is CSS only: no timers, no
state machine, no script animation, and no new reducer state. `selectors.ts`,
`reducer.ts` and `types.ts` are unchanged.

### Beats

One beat is 650ms (`WALK_BEAT_MS`). The whole walk is capped at 4000ms
(`WALK_CAP_MS`). `planWalk(stepCount, blockedIdx)` in `components/walkPlan.ts` is pure
and returns the beat of every element:

```
beats    = number of beat slots the walk takes
beatMs   = max(1, min(650, floor(4000 / beats)))     so beatMs * beats <= 4000
```

With n steps and, for a blocked run, k the 0-based index of the blocked step:

| Element | Completed run | Blocked run |
|---------|---------------|-------------|
| Stone i | beat i | beat i for i up to k, beat k+2 for the stones after the blocked one |
| Thread below stone i | beat i+1 (with the stone under it) | beat i+1 for i below k, beat k+1 for the snapped thread, beat k+2 after it |
| Trace entries of step i | beat i | beat i (the entries of the blocked step are at beat k) |
| Crack and "Blocked here." label | none | beat k+1 (the stone beat plus one) |
| Frayed ends of the snapped thread | none | half a beat after the thread starts |
| Outcome message | beat n | none |
| Dead step panel and ghost nodes | none | beat k+2 |
| Result heading (`REHEARSAL_HEADING` or `DEAD_HEADING`) | beat n, with the outcome message | beat k+2, with the dead step panel |
| Total beats | n + 1 | k + 3 |

The result heading uses the same beat as the outcome message or the dead step panel,
which is `plan.tailStep`. It has no beat of its own and no new plan field. The walk
reaches its last stone, the snap has drawn and the panel lands in that beat, so the
heading, the snap and the panel arrive together. Before that beat the heading is not
visible, so the screen does not state the ending (This is where it stops.) while the
stones are still lighting.

A 12 step completed runbook has 13 beats, so the beat is 307ms and the walk takes 3.99
seconds. A 4 step runbook blocked at step 3 has 5 beats at 650ms, 3.25 seconds.

### How it is built

- Every animated element carries its beat as a number custom property in its style
  attribute: `--walk-step: 3`. It is a number, not a colour and not a time. The stage
  root carries `--walk-beat: 650ms` (the length of one beat). `walkStepStyle` and
  `walkBeatStyle` in `walkPlan.ts` build both.
- `styles/walk.css` has four keyframes, `walk-stone`, `walk-draw`, `walk-thread` and
  `walk-fade`. Each has only a `from` block, so the animation ends on the element's
  resting style. Every `animation` declaration uses fill mode `backwards` and takes its
  duration from `--walk-beat`. Every `animation-delay` is
  `calc(var(--walk-step) * var(--walk-beat))`, with `+ 1` or `+ 0.5` inside the first
  factor for the crack, the "Blocked here." label and the frayed ends.
- The resting style of every element is its final state, in the component's own CSS.
  The keyframes animate from the not yet reached look to it: `walk-stone` from the plain
  headstone colours (`--color-headstone`, `--color-headstone-top`), `walk-draw` from a
  hidden crack (`stroke-dashoffset: 1` on a `pathLength="1"` path), `walk-thread` from
  a clip that hides the thread from the bottom up so it grows downward, `walk-fade`
  from opacity 0. The threads after the blocked stone fade in instead of drawing. No
  new colour is introduced: `walk.css` uses two existing tokens and no colour literal.
- Every rule in `walk.css` is scoped under `.graveyard-walk`. With the class absent, the
  stage shows its final state at once and the custom properties are inert.
- Only paint properties change (`fill`, `stroke`, `opacity`, `stroke-dashoffset`,
  `clip-path`). Nothing sets `display`, `visibility`, `pointer-events` or `tabindex`,
  so nothing becomes unreachable by keyboard while it fades in. No control sits inside
  an animated element.
- Everything is in the DOM from the first render. The text, the aria labels, the
  live region announcement and the focus move to the stage heading happen at once and
  do not wait for the walk.
- The result heading (the `h2` with class `stage-heading`) takes part in the walk the
  same way the outcome message does: class `walk-in`, `--walk-step` set to
  `plan.tailStep` through `walkStepStyle`. Only what is seen is delayed, never what is
  rendered. The heading is never unmounted, hidden with `display` or `visibility`, or
  given `aria-hidden`, and its text is the same from the first render. It is an `h2`
  that `App` focuses on a stage change, and opacity does not stop an element from
  taking focus or from being read, so the focus move and the live region work as
  before. The heading is keyed by run number like the other animated parts, so a
  Replay on the same stage starts its fade again. `App` finds the heading after the
  commit, so the new element is the one that receives focus.
- With no walk (the class `graveyard-walk` is absent: an earlier run opened from the
  history, a return to the latest run, or no new run) no rule applies to the heading
  and it is there at once. Under `prefers-reduced-motion: reduce` the global rule sets
  `animation: none !important`, so the heading is there at once as well.
- Known limit: while the heading is fading in, the focus outline on it fades with it,
  because both are drawn at the element's opacity. The outline is fully there when the
  walk ends, and the heading text is already in the accessibility tree.
- Under `prefers-reduced-motion: reduce` the global rule in `reduced-motion.css` sets
  `animation: none !important` on every element, so there is no walk and the final state
  shows immediately. `walk.css` has no `!important`, and `accessibility.test.tsx` names
  the four new keyframes.

### When it plays: the decision

The walk plays for the latest run when it is first shown. It does not play again when
the user opens an earlier run from the history or comes back to the latest one.

Decision: `App` keeps two pieces of local state, `seenRun` (the history length last
rendered) and `walkRun` (the run number whose walk is live). It derives them during
render, with no effect and no timer:

- when the history length changes (a new run, including Replay), `walkRun` becomes the
  new run number;
- when `viewingRun` is non-null (an earlier run is open), `walkRun` is cleared.

`App` passes `walk = walkRun === latestRun && viewingRun === null` to `RehearsalStage`
and `DeadStepStage`, which add the class `graveyard-walk` to their root. Returning to
the latest run finds `walkRun` cleared, so the class stays off and nothing replays.

Why not component local state: `App` swaps `DeadStepStage` and `RehearsalStage` by the
outcome of the viewed run, so opening a completed run from a blocked one unmounts one
stage and mounts the other. Local state in a stage would reset on that swap and the walk
would play again on the way back. State in `App` outlives the swap.

A Replay on the same stage needs a fresh walk, and the class on the root does not
change between run 1 and run 2. The animated parts (the result heading, the path
column, the trace list, the outcome message, the dead step panel and the ghost block)
are keyed by run number,
so a new run remounts them and their animations start again. The history list, the
report panel and the buttons are not keyed, so the button the user clicked keeps keyboard
focus.

### Tests

jsdom does not run CSS animations. Tests check the classes, the custom properties, the
DOM order and the CSS text, not timing: `walkPlan.test.ts`, `walkCss.test.ts`,
`DeadStepStage.test.tsx`, `RehearsalStage.test.tsx`, `StepMarker.test.tsx`,
`ThreadLine.test.tsx`, `TraceList.test.tsx`, `App.test.tsx` and `accessibility.test.tsx`.

---

## Small screen and screen text rules

- Trace list at narrow widths: below 560px (`max-width: 559px`) a trace entry wraps, and
  the dependency tag takes a full row (`flex: 0 0 100%`) under the title. The title
  keeps `flex: 1` and `min-width: 0`, so it has the whole row next to the label chip and
  wraps at spaces. Above 560px the tag stays next to the title. The tag may break a long
  name (`overflow-wrap: anywhere`).
- Review screen: a dependency group label (`Proposed`, `Confirmed`) shows only when the
  group holds at least one dependency. The `Proposed` group lists the proposals that are
  not yet confirmed, so after "Accept all proposed" a step card shows no `Proposed`
  label above `Confirmed`.
- Import screen: the line under the text box shows the revision id and the step count
  of the last parsed text only while the text in the box is the text of that revision.
  The revision id is a hash of the document text, so the screen compares the id of
  `parseRunbook(state.rawText)` (a pure engine call, the same one the reducer makes)
  with `state.parsed.revisionId`. When they differ it shows `IMPORT_TEXT_CHANGED` in
  place of both. No reducer or selector changes.
- Dead step sentence and live region sentence: both take the 1-based step number (see
  the announcement strings).

### Favicon

`apps/web/public/favicon.svg` is a small arched headstone in the night colours, linked
from `index.html` (`<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`) so
the browser stops asking for `/favicon.ico`. A favicon cannot read CSS variables, so
this one file may hold raw colour values, copied from `tokens.css`: `--color-bg`,
`--color-headstone`, `--color-headstone-top` and `--color-lantern`. It lives in `public`,
outside `src`, so `styleRules.test.ts` stays strict for everything under `src`.
`favicon.test.ts` checks that every colour in the file appears in `tokens.css`.

---

## Component specifications

### StepMarker

A rectangular element with rounded top corners resembling a headstone. 48px wide,
64px tall at desktop. Uses the headstone SVG shapes defined above. The step index
number is in `--text-sm` bold in `--font-mono`, centered. The element has
`role="img"` and the aria-label "Step N: [title]", with the state word appended in
parentheses for every state except default. It is not interactive, so it is not
focusable and has no focus style.

All colour comes from CSS classes, never from inline attributes. The element carries
`step-marker` and one class per state, `step-marker--default`, `--completed`,
`--blocked`, `--not-reached` and `--current`. The stone path carries
`step-marker__stone` and its outline comes from `STONE_PATH` in
`components/stonePath.ts`, which the header scene reuses for its silhouettes.

Size: the stone SVG is 48 by 64 and `flex: none`, so it never shrinks. The marker has
`min-width: 48px` and no fixed width, so it grows to fit its label. The label under the
stone ("Blocked here." or "Not reached") is `white-space: nowrap`, on one line. The
path column is 136px wide to hold both (see Path column above).

States:
- Default: headstone colours above. On hover the border brightens to
  `--color-thread-active`.
- Completed (Simulated in trace): border becomes `--color-simulated`. The aria-label
  ends with "(passed)". The label already carries the state, so there is no separate
  hidden "Passed" span.
- Blocked: headstone uses blocked variant with crack SVG; border becomes
  `--color-unresolved`; visible text "Blocked here." below the stone; aria-label
  ends with "(blocked)".
- Not reached: headstone uses not-reached variant; fill `--color-ghost-fill`; the
  stone is drawn at opacity 0.5 (the number and the label text stay at full strength
  so they keep their contrast); visible text "Not reached" below the stone; aria-label
  ends with "(not reached)". This state is distinct from ghost. Ghost is a GhostNode
  (missing dependency), not a StepMarker state.
- Current (lantern rests here): border becomes `--color-lantern`, and a faint glow
  `filter: drop-shadow(0 0 8px var(--color-lantern-glow))` on the SVG. A
  `box-shadow` would draw a rectangle around an arch-shaped stone, so the glow is a
  drop shadow. The aria-label ends with "(current)". No screen passes this state
  today; it is covered by `StepMarker.test.tsx`.

Hover on completed, blocked and current keeps the state colour and thickens the
border from 2 to 3. Turning those borders teal on hover would hide the state.

### ThreadLine

Implemented as described in the rehearsal path section above: a 24 by 44 SVG, a
slightly sagging curve, one class per state on the wrapper, stroke width 2px. All SVG
content is `aria-hidden="true"`. The broken state is a snapped thread, two strands with
frayed ends and a gap, in `--color-unresolved`, and it keeps the `<title>` "Blocked
transition" for screen readers that read SVG titles. Every state is 44px tall, so the
column does not change height between states.

### GhostNode

A missing dependency drawn as a small ghost, used in the dead-step panel. It is an
inline-flex row: an SVG ghost on the left, the text on the right.

- The ghost is a 36 by 44 SVG, `aria-hidden="true"`: a rounded head (two curves) and a
  wavy hem (four curves) as one outline, fill `--color-ghost-fill`, stroke
  `--color-ghost-border` at 2px, with two small eyes in the border colour. The SVG has no
  text. The old dashed chip, its box and its padding are gone.
- The text is real HTML, not SVG text: the dependency name in `--font-mono` at
  `--text-sm` in `--color-text-primary`, and the kind, in parentheses, in
  `--color-text-secondary`. Both sit on the page, with no background of their own, so
  their contrast is the text-primary and text-secondary rows on `--color-bg` and the sky
  tokens. The text wraps if a name is long.
- A visually hidden span with "Missing dependency:" comes first in the text, so screen
  readers announce what it is.

Animation: the whole ghost drifts up 5px and back over 5s, `ease-in-out`, `alternate`,
`infinite`.

```css
@keyframes ghost-drift {
  from { transform: translateY(0); }
  to   { transform: translateY(-5px); }
}
```

Reduced-motion: `animation: none` from the global rule, the ghost stays static.

### LanternBadge

A small inline element rendered adjacent to the primary action button. It is the SVG
lantern icon described above. Next to it, a visually hidden `<span>` reads
"Next action".

The containing button also receives `data-lantern="true"`. The glow and its slow pulse
are one CSS rule on that attribute (see Lantern above), so they sit on the one element
that carries it.

Only one element in the DOM carries `data-lantern="true"` at any time.

When the lantern is on the runbook text area, the lantern icon and the hidden
"Next action" text sit in the visible label above the text area, which is the
text area's accessible name. The text area has no `aria-label` of its own.

### Legend

A compact row (or column on narrow viewports) of four labelled swatches, one per
trace label. Each swatch is a 12x12px square in the label colour, followed by the
label name in `--text-sm`. Used both in the trace view and in the dead-step panel.

Aria: `role="list"`, each item is `role="listitem"`.

### LineGutter

A fixed-width column to the left of document text, rendering 1-based line numbers
in `--text-sm` `--font-mono` `--color-text-secondary` (not `text-dim`; line numbers
are small text and must pass 4.5:1 on the surface they appear on). When a source range
is highlighted (dead-step view), the lines within the range receive background
`--color-unresolved-highlight` and a 3px left border in `--color-unresolved`, and the
line numbers change to `--color-unresolved`. Every row reserves the same 3px border
(transparent when plain), so highlighted and plain rows stay aligned. The tint alone is
not enough to see the range, so the border marks it as well.
Aria: the highlighted region is wrapped in a `<mark>` or equivalent element with
`aria-label` "Source passage, lines N to M".

Long lines wrap at spaces (`white-space: pre-wrap`, `overflow-wrap: break-word`,
`word-break: normal`). A word breaks mid-word only when that one word is wider than the
row. The text cell has `min-width: 0` so it can shrink. The line number cell uses the
row's line height and the row aligns to the top, so the number sits on the first row of
a wrapped line.

When viewing a historical run, the source passage is taken from `entry.rawText`, not
from the current `state.rawText`.

### Step id

Every place that shows a step id (`STEP_ID_TAG`, "id step-33") gives the element the
class `step-id`. One rule in `global.css` sets what it looks like: `--font-mono` at
`--text-sm`, `--color-text-secondary`, wrapping anywhere for a long id. The pair is
text-secondary on `--color-surface`, which is a row in `PALETTE_PAIRS` (floor 6.0), so
the contrast is in the table. `--color-text-dim` is not used: its row on the surface
colour has a floor of 4.0, under AA. The review card and the dead step panel add their
own class for spacing only (`review-step__id`, `dead-step-stage__step-id`), so the two
look alike. On the dead step panel the id is a `<p>` on its own line directly under the
step title and above the sentence, and it is the smallest text in the panel. A test
reads every `.tsx` file under `src` and fails when an element that renders a step id
lacks the class.

### Stored source of an earlier run

When an earlier completed run is open, `RehearsalStage` shows the text that run was
made from, under the viewing notice. It is `LineGutter` with no highlight, so the
numbered gutter, the mono text and the wrapping at spaces are the ones the dead step
passage has, and no markup is repeated. The block has the surface, border, radius and
padding of `.dead-step-stage__source` (`--color-bg`, `--color-border`, 4px,
`--space-3`). It stops at about 24 lines: `max-height` is 24 rows at the LineGutter line
height of 1.5 plus the padding, and `overflow: auto` scrolls inside the block, so the
trace below stays reachable. The block is a keyboard tab stop (`tabindex="0"`) with
`role="region"` and `aria-labelledby` pointing at its heading, so a keyboard user can
reach it and scroll it with the arrow keys, and a screen reader names it. The visible
heading is `SOURCE_RUN_HEADING` in `copy.ts`: "Saved source of run 1, revision
a1b2c3d4". The revision is the first 8 characters, as in the run history, and the run
number is the viewed run. The review screen keeps its own heading, "Runbook text".

### Classes need a rule

Every static class name in a `className` in `src` has a rule in some `.css` file under
`src`, or the class is removed. `resultScreenStyles.test.tsx` reads the real files and
fails with the list of undefined names.

### TraceList

An ordered list (`<ol>`) of trace entries. Each item contains:
- A label badge: a `<span>` with `data-label="[Observed|Assumed|Simulated|Unresolved]"`,
  coloured by the CSS rule matching the data attribute, and containing the label text.
- The step title.
- Optionally the dependency name and kind, in parentheses ("(resource: name)").

The component takes `entries` and an optional `walkSteps` (one beat number per entry, put
on each item as `--walk-step`, see Rehearsal walk). It renders every entry it is given, each with its
own badge, title and dependency, and it does not interpret them. The engine emits no
entries for steps after the blocked step, so there is nothing to dim. A blocked step
that has a satisfied dependency before the missing one, or two missing dependencies,
shows one badge per entry (for example Observed then Unresolved, or Unresolved twice).
"Not reached" is shown by the StepMarker of each later step, not by the trace list.

The list is not a table; it is a styled `<ol>` for correct screen reader announcement.

### RunHistory placement

`RunHistory` sits inside the result column (`.graveyard-layout__detail`), after the
report panel, on both result screens. It shares the left edge of the result content
and is not indented differently from it. It no longer sits below the grid at the page
edge. Its top margin is 0 because the column's own gap spaces it. No text changes.

### Completed run

A completed run reads as calm and finished.

- Every stone shows the passed state (border `--color-simulated`) and every thread is
  satisfied (`--color-thread-active`). Nothing on the path is red.
- The outcome message is the largest text on the screen: `--font-heading` at
  `--text-xl`, in `--color-simulated` on `--color-simulated-tint`, with a 4px left
  border in `--color-simulated`. The contrast row is simulated on simulated-tint.
- The disclaimer stays below it, small and italic, so the outcome is read first.
- The legend still lists all four labels, including Unresolved with its red swatch. It
  is a key to the trace, not a state, and it keeps its text. It is the only red on the
  screen. It is kept so the labels in the trace stay decodable.
- The lantern glow rests on Edit runbook, as before.

### ReportPanel

A `<section>` containing two buttons: "Export report" and "Copy report". Below the
buttons, a status `<p>` shows "Copied." or "Downloaded." for three seconds after each
action. The `<p>` is rendered only while it has a message, so an idle panel has no
empty element. It has no live-region role of its own: `ReportPanel` calls `onAnnounce`
and the live region in `App` speaks the message once. The panel does not render the
disclaimer. Each result screen renders `REHEARSAL_DISCLAIMER` once, next to the
outcome, so it is always visible before the user exports. The exported report text is
built by `buildReportText` in `apps/web/src/report.ts`, which returns
`generateReport(entry.trace, entry.meta)` from the engine and adds nothing to it. The
web holds no second copy of the report wording. The title ("Graveyard Drill: Rehearsal
Report", with a colon) and the disclaimer sentence are in
`packages/engine/src/report.ts`. The sentence is on one line of its own, and the text
has no double hyphen dashes. `copy.ts` keeps `REHEARSAL_DISCLAIMER` for the screens,
and `report.test.ts` asserts that the report has a line equal to that constant, so the
two cannot drift apart. What the web adds is the file name (`reportFileName`), the
`Blob` and the clipboard call.

---

## Interface copy

All strings listed here are the definitive English-language interface copy. No
exclamation marks. No em dashes. Use short sentences. The voice is plain and a little
dry: a tired, kind on-call engineer, not a product page.

| ID | String |
|----|--------|
| IMPORT_HEADING | "Paste a runbook or load a fixture." |
| IMPORT_EMPTY_STATE | "Nothing here yet. Paste a Markdown runbook above, or load one of the fixtures." |
| IMPORT_TEXTAREA_LABEL | "Runbook text" |
| IMPORT_BTN_SUBMIT | "Review steps" |
| IMPORT_BTN_CACHE | "Load cache-flush-drill" |
| IMPORT_BTN_DB | "Load db-failover-drill" |
| IMPORT_REVISION | "Revision: {revisionId}" |
| IMPORT_STEP_COUNT | "{n} step{s} found." |
| IMPORT_TEXT_CHANGED | "The text has changed since revision {revisionId}. It will be read again on Review steps." |
| REVIEW_HEADING | "Review steps and dependencies." |
| REVIEW_STEP_LABEL | "Step {n}: {title} (lines {start}-{end})" |
| REVIEW_PROPOSED | "Proposed" |
| REVIEW_CONFIRMED | "Confirmed" |
| REVIEW_BTN_ACCEPT | "Accept" |
| REVIEW_BTN_REMOVE | "Remove" |
| REVIEW_BTN_RENAME | "Rename" |
| REVIEW_BTN_ADD | "Add dependency" |
| REVIEW_BTN_MARK_DONE | "Mark reviewed" |
| REVIEW_BTN_ACCEPT_ALL | "Accept all proposed" |
| REVIEW_BTN_NEXT | "Start scenario" |
| REVIEW_UNREVIEWED | "Not yet reviewed." |
| REVIEW_WAITING_COUNT | "{n} step{s} still waiting." |
| REVIEW_DEP_NAME_LABEL | "Dependency name" |
| REVIEW_DEP_NAME_PLACEHOLDER | "dependency-name" |
| REVIEW_DEP_NEW_NAME_LABEL | "New dependency name" |
| REVIEW_DEP_KIND_LABEL | "Dependency kind" |
| REVIEW_DEP_KIND_OPTION_RESOURCE | "resource" |
| REVIEW_DEP_KIND_OPTION_ASSUMPTION | "assumption" |
| REVIEW_DEP_KIND_SELECTOR_LABEL | "Kind" |
| REVIEW_BTN_SAVE | "Save" |
| REVIEW_BTN_CANCEL | "Cancel" |
| REVIEW_RENAME_ARIA | "Rename {name}" |
| SCENARIO_HEADING | "Name the scenario and mark what is available." |
| SCENARIO_NAME_LABEL | "Scenario name" |
| SCENARIO_RESOURCES_HEADING | "Resources" |
| SCENARIO_ASSUMPTIONS_HEADING | "Assumptions" |
| SCENARIO_BTN_RUN | "Run rehearsal" |
| SCENARIO_NO_DEPS | "No dependencies declared. All steps have empty dependency lists." |
| REHEARSAL_HEADING | "Rehearsal trace" |
| REHEARSAL_COMPLETED | "All steps completed. No missing dependencies found." |
| REHEARSAL_BLOCKED | "Rehearsal stopped. See the blocked step below." |
| REHEARSAL_DISCLAIMER | "A passing rehearsal does not mean production is safe." |
| REHEARSAL_BTN_REPLAY | "Replay" |
| REHEARSAL_REPLAY_PASS | "Replay passed. No missing dependencies found. A passing rehearsal does not mean production is safe." |
| SOURCE_RUN_HEADING | "Saved source of run {n}, revision {revisionId}" |
| REHEARSAL_NO_DATA | "No rehearsal data." |
| DEAD_HEADING | "This is where it stops." |
| DEAD_STEP_DETAIL | "Step {n}, {title} (lines {start}-{end}), could not proceed. {m} missing {dependency or dependencies}." |
| DEAD_MISSING_HEADING | "Missing dependencies" |
| DEAD_BTN_EDIT_RUNBOOK | "Edit runbook" |
| DEAD_BTN_EDIT_DEPS | "Edit dependencies" |
| DEAD_BTN_REPLAY | "Replay" |
| DEAD_NO_DATA | "No blocked step data." |
| HISTORY_HEADING | "Run history" |
| HISTORY_ENTRY | "Run {runNumber}: revision {revisionId}, scenario {scenario}, outcome {outcome}" |
| HISTORY_CURRENT | "(current)" |
| HISTORY_OLDER | "(earlier)" |
| REPORT_BTN_EXPORT | "Export report" |
| REPORT_BTN_COPY | "Copy report" |
| REPORT_STATUS_COPIED | "Copied." |
| REPORT_STATUS_DOWNLOADED | "Downloaded." |
| LANTERN_ARIA | "Next action" |
| GHOST_ARIA_PREFIX | "Missing dependency:" |
| FOCUS_SKIP | "Skip to main content" |
| STAGE_TRAIL_IMPORT | "Import" |
| STAGE_TRAIL_REVIEW | "Review" |
| STAGE_TRAIL_SCENARIO | "Scenario" |
| STAGE_TRAIL_REHEARSE | "Rehearse" |
| APP_NAV_LABEL | "Stage progress" |
| APP_REVISION_LABEL | "Revision" |
| APP_REVISION_BAR | "{APP_REVISION_LABEL}: {revisionId}" |
| SCENE_PRODUCT_NAME | "Graveyard Drill" |
| SCENE_TAGLINE | "Find the dead step before the real outage." |
| NOT_REACHED | "Not reached" |
| BLOCKED_HERE | "Blocked here." |
| BLOCKED_TRANSITION_TITLE | "Blocked transition" |
| TRACE_LABEL_OBSERVED | "Observed" |
| TRACE_LABEL_ASSUMED | "Assumed" |
| TRACE_LABEL_SIMULATED | "Simulated" |
| TRACE_LABEL_UNRESOLVED | "Unresolved" |
| STEP_STATE_BLOCKED | "blocked" |
| STEP_STATE_NOT_REACHED | "not reached" |
| STEP_STATE_PASSED | "passed" |
| STEP_STATE_CURRENT | "current" |
| STEP_MARKER_ARIA | "Step {n}: {title}" and, when the state is not default, "Step {n}: {title} ({state})" |
| DEP_KIND_TAG | "({kind})" |
| TRACE_DEP | "({kind}: {name})" |
| REVIEW_SOURCE_LINE | "line {n}" |
| LINE_GUTTER_ARIA | "Source passage, lines {start} to {end}" |
| VIEWING_RUN_NOTICE | "Viewing run {n}, an earlier run. The runbook text shown here is the snapshot from that run." |
| VIEWING_BACK_TO_LATEST | "Back to latest run" |

Added on 2026-12-02 (T-W23): `REVIEW_NO_STEPS` ("No steps found. A step is a heading of
level two or three (## or ###), or a list item at the left edge that starts with -, *,
+ or a number and a point. Lines inside code fences do not count."), `REVIEW_BTN_BACK`
("Edit runbook"), `SOURCE_DOCUMENT_HEADING` ("Runbook text"), `STEP_ID_TAG` ("id
{stepId}"), `REPORT_STATUS_COPY_FAILED` ("Could not copy. The report can still be
downloaded."), `ANNOUNCE_COPY_FAILED` ("Could not copy the report. It can still be
downloaded.").

Added on 2026-12-02 (T-W25): `REVIEW_MARKED_REQUIRED` ("Line {n} has Required: after a
list or quote marker, so it was not read as a declaration and nothing was proposed from
it. Start the line with Required: and indent it with spaces if it belongs to a list
item."), `REVIEW_UNCLOSED_FENCE` ("The code fence opened on line {n} was never closed, so
the lines after it to the end were read as code, and steps and Required lines in them
were not read."). The opening line itself is not called code: it can be a list item that
is a step (T-W27 V6, T-W28 W8).

Added on 2026-12-02 (T-W26): `REVIEW_BEFORE_FIRST_STEP_REQUIRED` ("Line {n} has
Required: but comes before the first step, so it belongs to no step and nothing was
proposed from it. Write the declaration under the heading or list item of the step that
needs it, as its own line with no list or quote marker in front."; the wording since T-W27
V5, so following it never leads to the marker note), `REVIEW_FENCED_REQUIRED` ("Line {n}
has Required: but is inside the code fence opened on line {m}, so it was read as code and
nothing was proposed from it. If it is a real requirement, move it out of the fence.").

The wording of the exported report (title, field names, headings, the three disclaimer
sentences) is not in this table. It lives in `packages/engine/src/report.ts` only.

Two user-visible strings live outside `copy.ts` because they are data, not interface
copy: the `<title>` in `index.html` (static HTML cannot import a module) and the
sample scenario names in `fixtures.ts`, which appear in the scenario name field only
when a fixture is loaded.

---

## Announcement strings (live region)

These are injected into a `role="status"` or `role="alert"` live region.

| Condition | Text |
|-----------|------|
| Rehearsal blocked | "Rehearsal blocked at step {n}, {title}. {m} missing {dependency or dependencies}." |
| Rehearsal completed | "Rehearsal completed. All {n} steps passed." |
| Report copied | "Report copied to clipboard." |
| Report downloaded | "Report file downloaded." |

The corresponding copy constants are `ANNOUNCE_BLOCKED`, `ANNOUNCE_COMPLETED`,
`ANNOUNCE_COPIED`, and `ANNOUNCE_DOWNLOADED`.

`DEAD_STEP_DETAIL` and `ANNOUNCE_BLOCKED` take the 1-based step number as their first
argument. The callers (`DeadStepStage` and `RehearsalStage`) pass the index of the
blocked step in the run's `steps` array plus one. The number is not derived from the
step id, because the id is derived from the source line.

---

## Fixture sample scenarios

These are applied by `ADVANCE_TO_SCENARIO` when the document is exactly the text of the
corresponding fixture, once per revision id in a session (not when the fixture button is
pressed). They are defined as constants in the web app, not in the engine.

### cache-flush-drill sample scenario

```ts
const CACHE_FLUSH_SCENARIO = {
  name: "solo-night-shift",
  availableResources: ["cache-host-reachable", "app-read-only-mode"],
  confirmedAssumptions: ["ops-team-notified"],
};
```

The scenario contains no `cache-flush-permission`, so the rehearsal blocks at
"Obtain flush permission from the on-call lead" with one missing dependency,
`cache-flush-permission` (resource). The fixture text does not say this. The
runbook has no sample scenario section and no note about where it will stop; the
visitor finds the dead step by running it. The fixture names no real product: its
two commands use a made up tool, `cryptctl`.

### Correct and replay on this fixture

The corrected text used by `session.test.ts` and `CorrectReplay.test.tsx` is the
fixture with two changes, kept as one exported constant in
`apps/web/tests/correctedRunbook.ts` (not a third fixture). Step three becomes
"Authorise the flush" and requires `ops-team-notified` (assumption) and
`second-reader-named` (assumption). The last line of step four becomes
`Required: cache-host-reachable (resource), second-reader-named (assumption)`, with
the names in backticks. Run 1 blocks at the old step three. Run 2 uses the corrected
text and blocks at "Authorise the flush" on `second-reader-named` alone, because a
name that is new after an edit starts unconfirmed (US-W3.7). Run 3 confirms that name
and completes against the same revision as run 2. Run 1 keeps its own document
snapshot, blocked step and entries.

### db-failover-drill sample scenario

```ts
const DB_FAILOVER_SCENARIO = {
  name: "full-failover",
  availableResources: [
    "replica-host-reachable",
    "primary-host-unresponsive",
    "replication-lag-below-threshold",
  ],
  confirmedAssumptions: ["ops-team-paged", "maintenance-window-active"],
};
```

All dependencies satisfied; rehearsal completes.

---

## Properties for fast-check tests

The following invariants are stated formally so that tests in `properties.test.ts`
can encode them as `fc.property` calls.

### PW-1 Extractor name containment

For any `ParsedStep`, every name proposed by `extractDependencies` is a substring
of `step.bodyText`.

```
forAll(parsedStep) =>
  extractDependencies(step).every(p => step.bodyText.includes(p.name))
```

### PW-2 History immutability

For any sequence of reducer actions, after the reducer handles one more action, every
earlier `HistoryEntry` in `state.history` is deeply equal to what it was before that
action, and the list never gets shorter.

```
forAll(sessionState, action) =>
  let before = state.history.map(deepCopy);
  let after = reduce(state, action).history;
  after.length >= before.length
  AND for every index i < before.length: deepEqual(after[i], before[i])
```

### PW-3 History revision binding

For every `HistoryEntry` in `state.history`, `entry.trace.revisionId` equals
`entry.revisionId` and equals `parseRunbook(entry.rawText).revisionId`.

```
forAll(historyEntry) =>
  entry.trace.revisionId === entry.revisionId
  AND entry.trace.revisionId === parseRunbook(entry.rawText).revisionId
```

(`ParsedStep` has no `revisionId` field; the binding is stated at the level of
`ParsedRunbook` via `parseRunbook(entry.rawText).revisionId`.)

### PW-4 Report determinism

The exported report string is a pure function of the history entry: building it twice
from the same entry gives the same string, and it is the string the engine produces
for that entry's trace and metadata.

```
forAll(historyEntry) =>
  buildReportText(entry) === buildReportText(entry)
  AND buildReportText(entry) === generateReport(entry.trace, entry.meta)
```

### PW-5 Lantern uniqueness

At any point, `selectLanternTarget(state)` returns a non-empty string that matches
exactly one element id in the logical component tree derived from that state.

(Tested by enumerating all stages and all stage transitions and asserting the count
of elements with `data-lantern="true"` is exactly 1 in each rendered tree.)

---

## Accessibility implementation notes

- A skip-navigation link "Skip to main content" is the first focusable element.
- Focus is managed programmatically on stage transitions: when the stage changes, or
  when a new run is added on the same stage (Replay), `App` moves focus to the stage
  heading (`.stage-heading`, given `tabindex="-1"`). The first render is left alone so
  the skip link stays the first tab stop. Selecting a run in the history list moves
  focus to the heading of the result screen that is then shown (the focus key includes
  `viewingRun`), because the result component can be swapped (dead step to completed)
  and unmount the button that was clicked.
- There are no modal dialogs. Rename and add-dependency are inline forms inside the
  step card. No focus-trap logic is needed.
- The live region for rehearsal outcome is a `<div role="status" aria-live="polite"
  aria-atomic="true">` placed early in the DOM and updated via React state, not
  innerHTML injection. Its content is one child node keyed by an announcement counter,
  so an identical sentence (a Replay with the same outcome) still replaces the node and
  is announced again.
- All custom interactive elements that are not native `<button>` or `<input>` elements
  carry appropriate `role`, `aria-label`, `aria-expanded`, and `aria-pressed` attributes.
- Colour contrast of focus rings: `outline: 2px solid var(--color-lantern)` on a dark
  background gives 12.18:1 for the focus indicator; meets WCAG 2.1 SC 1.4.11.

---

## Outside review corrections (2026-12-02, T-W23)

**Dependency identity.** A dependency is identified by name and kind together
everywhere: `ACCEPT_DEPENDENCY`, `REMOVE_DEPENDENCY`, `RENAME_DEPENDENCY`, the scenario
toggles. `RENAME_DEPENDENCY` carries `oldName` and `newDep`; the old dependency is the
one with `oldName` and `newDep.kind`, so a rename keeps the kind and cannot touch the
other kind. If the step already holds `newDep`, the renamed entry merges into it.

**Proposal dispositions.** `ReviewedStep` gains `discarded` (proposals the user removed
or renamed away, kept for the revision) and `confirmedLines` (a map from `kind:name` to
the source line a confirmed dependency came from). An open proposal is one that is
neither confirmed nor discarded (`selectOpenProposals`). `ACCEPT_ALL_PROPOSALS` accepts
open proposals only. `REMOVE_DEPENDENCY` and `RENAME_DEPENDENCY` add the old
dependency to `discarded` when it matches a proposal. Both fields are optional in the
type so a hand-built `ReviewedStep` still types; the reducer reads them with a default.
`selectConfirmedLine(step, dep)` returns the line or null, and the confirmed row shows
it with `REVIEW_SOURCE_LINE`.

**Scenario toggles.** Superseded by "Toggle ticks (S1)" below: after remove and rename
the reducer drops every toggle whose name and kind is not a confirmed dependency of some
step. An open proposal keeps no toggle alive. A name that comes back starts unchecked.

**Fences.** `src/fences.ts` exports `fencedLineFlags(lines)`, one boolean per line,
true for the opening line, the lines inside and the closing line of a fence. It uses
the parser rule. The extractor skips flagged lines and `selectRunbookTitle` skips
flagged lines.

**Revision bar.** `selectRevisionBar(state)` returns the id for the bar or null: on a
result stage the viewed entry's `revisionId`; on the import stage null while the text
in the box does not hash to the parsed revision (`selectTextChanged`); otherwise the
parsed revision.

**Source text.** `LineGutter` with no highlight renders the whole text with line
numbers. The review screen renders it for `state.rawText` under `SOURCE_DOCUMENT_HEADING`.
The completed result screen renders it for `entry.rawText` while an earlier run is
viewed.

**Zero steps.** When `reviewedSteps` is empty the review screen shows `REVIEW_NO_STEPS`
and a `REVIEW_BTN_BACK` button (id `review-back`) that dispatches `RETURN_TO_IMPORT`.
`selectLanternTarget` returns `review-back` for the review stage with no steps. The
lantern table row: review, no steps, `button#review-back`.

**Step id.** Decision: the step id is shown. The step card header is followed by a
`STEP_ID_TAG` span, and the dead step panel shows the same tag under the step title.
The report does not contain it.

**Report file name.** `graveyard-drill-run-{runNumber}-{scenario}-{revisionId}.txt`.

**Copy failure.** `ReportPanel` wraps the clipboard call in try and catch, and a
rejected promise takes the same path. The status and the announcement say
`REPORT_STATUS_COPY_FAILED`.

**History tags.** `HISTORY_CURRENT` goes to the highest run number, `HISTORY_OLDER` to
the rest. `aria-current="true"` marks the viewed run only.

**Contrast.** New token `--color-primary-hover` (`#38627f`) replaces `--color-thread`
as the primary button hover background. Text `#d6dce6` on `#38627f` is about 4.7 to 1.
New rows in `PALETTE_PAIRS`: text-primary on primary-hover, text-primary on
border-strong (the primary button at rest), and bg on lantern (the skip link on focus).

**Long names.** `.review-step__dep-name` and `.scenario-stage__checkbox-row` get
`min-width: 0` and `overflow-wrap: anywhere`; the checkbox row text is a wrapping span.

### Second outside review, 2026-12-02 (R1 to R12)

**Fence opener (R1).** `fences.ts` and the engine `parseFenceOpen` share one rule. A
backtick opener is three or more backticks with no other backtick on the rest of the
line (CommonMark 4.5). A tilde opener is three or more tildes with anything after. A
code span line therefore opens no fence and the extractor still reads the `Required:`
line after it. Extended in the third review: see "Fences (S4, S5, S6)" below.

**Rename draft (R2).** `StepCard` keeps `renaming: Dependency | null`, the name and
kind the form was opened on. The form shows on the confirmed row that equals it. Save
looks that dependency up again in `rs.confirmed`; when it is gone the form closes and
nothing is dispatched. No other pending state in the stage components is an index: the
add form holds a text value and a kind choice.

**Toggle retention (R3).** `pruneToggles` collects names from confirmed dependencies
only, over every step. `SUBMIT_IMPORT` still seeds the map from open proposals and
confirmed names, so a name accepted again after an edit keeps its tick. Which actions
call `pruneToggles` is in "Toggle ticks (S1)" below.

**Earlier blocked run (R4).** In `DeadStepStage`, when `state.viewingRun` is not null,
a `details` element (class `dead-step-stage__full-text`, closed by default) follows the
highlighted passage. Its summary is `SOURCE_FULL_TEXT_SUMMARY` and its body is
`LineGutter` with no highlight over `entry.rawText`. The latest run renders no such
element.

**Declaration (R5).** `dependencyExtractor.ts` parses the text after `Required:` as
items separated by commas with an optional last full stop. `findMalformedRequiredLines`
returns the document lines that start with `Required:` outside a fence and fail that
parse. `StepCard` shows `REVIEW_MALFORMED_REQUIRED(line)` in a `review-step__note`
paragraph for each.

**Accept carries the line (R7).** `ACCEPT_DEPENDENCY` has an optional `sourceLine`. The
reducer uses the proposal with that name, kind and line when it exists, else the first
match. Accept all keeps the first.

**Report feedback (R10).** `ReportPanel` stores `{ run, text }`, shows the text only
while `run` is the viewed run, and drops a clipboard answer when the viewed run changed
or the panel is gone. The timeout is a ref, cleared on a new action, on a run change
and on unmount.

**Toggle keys (R11).** `session/toggles.ts` has `getToggle` (own property check),
`withToggle` (defines an own property), `mapFromNames` and `pruneToNames`. Every read,
write and prune of the two maps goes through it. The maps stay `Record<string, boolean>`.

**Step count (R12).** `ReviewStage` shows `REVIEW_STEP_COUNT` under its heading, from
`state.reviewedSteps.length`. `REVIEW_NO_STEPS` names the `1)` marker.

### Third outside review, 2026-12-02 (S1 to S13)

The invariant: a run may end in "All steps completed" only if every confirmed
requirement of the current revision was ticked by the user, or came from the sample
scenario of an unchanged fixture, and was visible as ticked on the scenario screen. And
text the app could not read as the author meant must never vanish silently. These are
rules, not single cases.

**Toggle ticks (S1).** Ticks belong to confirmed dependencies only. `pruneToggles`
runs on remove, rename, `ADVANCE_TO_SCENARIO`, `RUN_REHEARSAL` and `REPLAY` (the last
two through `runNow`, which prunes before it builds the steps and the scenario).
`SUBMIT_IMPORT` is unchanged and carries ticks over names that are open proposals or
confirmed, so names accepted again after an edit keep their ticks. `selectCurrentScenario`
lists a name only when it is ticked and confirmed on a reviewed step, so the scenario in
the history entry and the report cannot list a name the user never confirmed.

**Fixture sample scenario (S2).** `LOAD_FIXTURE` sets the text only. `seedSampleScenario`
runs inside `ADVANCE_TO_SCENARIO`: the text must equal a fixture text exactly, the
parsed revision must be that text, and the revision id must not be in
`seededRevisionIds`. Then the sample name and the ticks for its confirmed names are
applied and the id is remembered.

**Trimmed names (S3).** The extractor trims the text inside the backticks and rejects a
name that is empty after trimming. Items with the same trimmed name and kind on one line
are one item. The add form and the rename form trim, and so do `ADD_DEPENDENCY` and
`RENAME_DEPENDENCY` in the reducer. The rename form closes without a dispatch when the
trimmed value equals the original name, and the reducer returns the state unchanged for
a rename to the same name and kind.

**Fences (S4, S5, S6).** A closing fence line is `^ {0,N}c{len,}[ \t]*$`: the fence
character at least as many times as the opener, N leading spaces at most (3, or the
marker width plus 3 for a block opened after a list marker), then spaces and tabs only.
`\s` is not used, so a no-break space or a form feed after the fence characters is not
a closer. A fence can open after a top level list marker (`[-*+]` or digits with `.` or
`)`, then spaces or tabs); the rule for the text after the marker is the opener rule.
The line is still a step. `fences.ts` exports `fencedLineFlags` and
`unclosedFenceLine(lines)`, which returns the 1-based number of the line that opened a
fence still open at the last line, or null. `ReviewStage` shows
`REVIEW_UNCLOSED_FENCE(line)` in a `review-stage__fence-note` paragraph under the step
count and above the step list.

**Required line separators (S7).** Horizontal white space in a Required line is the
class space, tab, U+00A0, U+1680, U+2000 to U+200A, U+202F, U+205F and U+3000. Fence
padding stays strict (S4).

**Indented and marked Required lines (S8).** A Required line may be indented with
spaces or tabs and is read as a declaration. `findMarkedRequiredLines` returns lines
where `Required:` follows a list marker or a quote marker; `StepCard` shows
`REVIEW_MARKED_REQUIRED(line)` for each, merged with the malformed notes in line order.

**Multi-line code span (S9).** Decision: no change in code. A Required line that starts
a line outside a fence counts even inside a code span that spans lines. It errs on the
side of blocking. The README says to put examples in a fence.

**Report feedback (S10).** `ReportPanel` keeps `latestAction`, a ref counter. Copy and
export each take the next value; a clipboard answer is used only when its value is still
the latest, the viewed run is the one that asked, and the panel is mounted. The cleanup
of the effect keyed on the run number takes a value too, so an answer started before a
view change stays ignored when the same run comes back.

**One pass (S11).** `toggles.ts` creates the output map once and defines each own
property once (`mapFromNames`, `pruneToNames`, `withToggles`). `withToggle` copies once
and is used for a single name.

**Spec text (S12, S13).** The extractor algorithm, the toggle paragraphs and the
Accept all paragraph above, and the T-W10 sub-step in `tasks.md`, now say what
`requirements.md` says. US-W1.6 decides where the step count shows: the import screen
after a parse and the review screen, not saved runs.

### Fourth outside review, 2026-12-02 (U1 to U8)

The rule behind this round: every Required line is accounted for (US-W2.2b). Text the
app does not read must be named, so a requirement cannot go missing and let the run
complete.

**Required line notes (U1).** `extractor/requiredLines.ts` exports
`requiredLineNotes(text, steps)`. It splits the text into lines and tests each with
`REQUIRED_LINE_RE`: horizontal white space, then any number of list markers (followed by
horizontal white space) and quote markers (with optional horizontal white space), then
`Required:` in any letter case. For each match it gives at most one note, in this order:

1. The line is inside a fence by the document wide scan (`fenceOpenerLines` in
   `fences.ts`): reason `fenced`, with `openedAt`, the line that opened the fence.
2. The line is before the start line of the first step, or there is no step: reason
   `before-first-step`.
3. A marker comes before `Required:`: reason `marked`, with the step id.
4. The line is not a valid declaration (`isValidDeclarationLine`, shared with the
   extractor): reason `malformed`, with the step id.

A valid declaration line in a step gets no note: the extractor proposes its items with
that source line. `fenced` and `before-first-step` notes carry no step id and show above
the step list, after the unclosed fence note, also when no step was found. `marked` and
`malformed` notes show on their step card in line order. Each reason has its own
function in `copy.ts`. `findMalformedRequiredLines` and `findMarkedRequiredLines` stay as
thin per step helpers over the same tests. The per step fence scan of the extractor and
the document scan agree because every step starts at a line outside a fence with no list
item open before it (a heading resets the list item, a list item sets a new one).

**Computed once (U6).** `ReviewStage` computes the notes with `useMemo` keyed on
`state.rawText` and `state.parsed`, and passes each `StepCard` its own notes as a prop.
Typing in the add form re-renders the card and does not scan anything. The same line
dedupe in `parseDeclaration` uses a `Set` of `kind:name` keys.

**List item fences (U2).** `fences.ts` and the engine `parser.ts` share one scanner rule.
Widths are columns with tab stops of four. The scanner keeps the content column of the
current top level list item. A line that is not blank and starts left of it, or a step
heading, ends the item. A bound fence opens after the marker or on a continuation line
indented zero to three columns from the content column, and its closer may be indented
up to the content column plus three. A bound fence also ends without a closer at a line
that is not blank and starts left of the content column; that line is read as if no
fence were open.

**Heading indent (U3).** The engine heading pattern and the web title pattern accept up
to three leading spaces. The step heading pattern in `fences.ts` (used to end a list
item) is the engine one.

**Prefix white space (U4).** The extractor indentation and the marker patterns use the
horizontal white space class of S7, so a no-break space before `Required:` is
indentation and a hyphen with a no-break space is a marker for the note.

**Toggles (U7).** `TOGGLE_RESOURCE` and `TOGGLE_ASSUMPTION` return the state unchanged
unless the stage is `scenario` and the name with that kind is a confirmed dependency of a
reviewed step, the same set the scenario screen shows as checkboxes.

**Spec text (U8).** The `LOAD_FIXTURE`, `ACCEPT_ALL_PROPOSALS` and test sub-steps of
T-W3 and T-W5 in `tasks.md`, and the action comment above, say what `requirements.md`
says.

---

## Build configuration

`apps/web/vite.config.ts`:

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    outDir: "dist",
    sourcemap: true,
  },
  server: {
    fs: {
      allow: ["../.."],   // allow serving from workspace root (for fixture raw imports)
    },
  },
  test: {
    environment: "jsdom",
    alias: {
      "@graveyard-drill/engine": path.resolve(
        __dirname,
        "../../packages/engine/src/index.ts"
      ),
    },
  },
});
```

`apps/web/tsconfig.json` extends the root `tsconfig.base.json`, adds
`"moduleResolution": "bundler"`, `"jsx": "react-jsx"`, strict mode,
and includes `src` and `tests`.

`apps/web/package.json` scripts:

```json
{
  "scripts": {
    "dev":       "vite",
    "build":     "tsc --noEmit && vite build",
    "typecheck": "tsc --noEmit",
    "test":      "vitest run"
  }
}
```

The fixture raw imports in source (from `apps/web/src`, the fixtures folder is three
levels up):

```ts
import cacheFlushRaw from "../../../fixtures/cache-flush-drill.md?raw";
import dbFailoverRaw from "../../../fixtures/db-failover-drill.md?raw";
```

Add `/// <reference types="vite/client" />` to the file or to a `vite-env.d.ts`
declaration file so that the `?raw` suffix typechecks under strict mode.

No network request is made at runtime.

---

## What this design does not do

- No server-side rendering.
- No local-storage persistence between page loads (the session is in-memory only).
- No drag-and-drop file upload in this spec (paste and load-fixture are sufficient).
- No internationalisation (English only for now).
- No undo/redo beyond the history list (which is append-only, not an undo stack).
- No modal dialogs anywhere in the app.
