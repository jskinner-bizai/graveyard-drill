# Web Rehearsal: Tasks

Scope: `apps/web` only. The engine (`packages/engine`) is not modified.
Reference IDs map to requirements in `requirements.md`.

Tasks are ordered so that pure modules and their tests come first, then React
components, then the visual layer, then the accessibility pass. Each task should
compile and its tests pass before the next begins. All checkboxes start unticked.

All web code must compile under the flags set in the root `tsconfig.base.json`:
`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and
`noPropertyAccessFromIndexSignature`. Index signatures must be accessed with bracket
notation; optional properties must not be assigned `undefined` where the property is
declared absent rather than present-and-undefined.

---

## T-W1 Scaffold the web app package

**Refs:** US-W10.1, US-W10.2, US-W10.3, US-W10.4, US-W10.5
**Goal:** create the `apps/web` skeleton so subsequent tasks have a place to land.

- [x] Create `apps/web/package.json` with `"name": "@graveyard-drill/web"`,
  `"private": true`, `"type": "module"`, and scripts `dev`, `build`, `typecheck`,
  `test` exactly as specified in `design.md`. Add dependencies: `react@18.3`,
  `react-dom@18.3`, `@graveyard-drill/engine` (workspace ref). Add dev-dependencies
  with exact versions: `vite@6`, `@vitejs/plugin-react@4`, `typescript@5.7.3`,
  `vitest@2.1.9`, `fast-check@3.23.2`, `jsdom@25`,
  `@testing-library/react@16`, `@testing-library/user-event@14`,
  `@testing-library/jest-dom@6`, `@types/react@18.3`, `@types/react-dom@18.3`.
- [x] Create `apps/web/tsconfig.json` extending the root `tsconfig.base.json`,
  adding `"moduleResolution": "bundler"`, `"jsx": "react-jsx"`, strict mode,
  paths covering `src` and `tests`. The root base already sets
  `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and
  `noPropertyAccessFromIndexSignature`; do not override them.
- [x] Create `apps/web/vite.config.ts` with `base: "./"`, the React plugin,
  `build.sourcemap: true`, `server.fs.allow: ["../.."]`, and the Vitest config
  block: `test.environment: "jsdom"` and an alias mapping
  `@graveyard-drill/engine` to `../../packages/engine/src/index.ts`, exactly as
  specified in `design.md`.
- [x] Create `apps/web/src/vite-env.d.ts` containing
  `/// <reference types="vite/client" />` so that `?raw` imports typecheck.
- [x] Create `apps/web/index.html` with a `<div id="root">` and a `<script
  type="module" src="./src/main.tsx">`.
- [x] Create `apps/web/src/main.tsx` that renders `<App />` into `#root` with
  `ReactDOM.createRoot`.
- [x] Create `apps/web/src/App.tsx` as a stub that returns `<p>Graveyard Drill</p>`.
- [x] Create `apps/web/src/styles/tokens.css` and `apps/web/src/styles/global.css` as
  empty files; `main.tsx` imports both.
- [x] Create `apps/web/src/styles/reduced-motion.css` as an empty file; `global.css`
  imports it.
- [x] Create `apps/web/tests/` directory (empty placeholder test not required yet).
- [x] Verify: `npm run typecheck -w apps/web` exits 0.

---

## T-W2 Session types (`session/types.ts`)

**Refs:** US-W1 through US-W7, design `SessionState`
**Goal:** define the complete state shape and action union so all other modules import
from one place.

- [x] Create `apps/web/src/session/types.ts` with the exact types from `design.md`:
  `Stage`, `ProposedDependency`, `ReviewedStep` (including `proposals:
  ProposedDependency[]`), `HistoryEntry` (with `runNumber`, `rawText`, `revisionId`,
  `steps`, `scenario`, `trace`, `meta`), `SessionState` (with `viewingRun: number |
  null`), `Action` (including `ACCEPT_ALL_PROPOSALS`, `REPLAY`, and
  `SELECT_HISTORY_ENTRY` with `runNumber: number`).
- [x] Import types from `@graveyard-drill/engine` only (no relative engine imports).
- [x] Export all types; no class instances, no functions.
- [x] Verify: `npm run typecheck -w apps/web` exits 0.

---

## T-W3 Session reducer (`session/reducer.ts`)

**Refs:** US-W1 through US-W7, design Actions section
**Goal:** implement the pure reducer that handles every action.

- [x] Create `apps/web/src/session/reducer.ts`.
- [x] Implement `initialState: SessionState` with `stage: "import"`, empty text,
  empty history, and `viewingRun: null`.
- [x] Implement `reduce(state: SessionState, action: Action): SessionState` covering
  every action type in the union. The function MUST be pure: no mutation of input,
  no I/O, no DOM access.
- [x] On `SET_RAW_TEXT`: store the text with CRLF, lone CR, U+2028 and U+2029 converted
  to LF. Only on the import stage (US-W1.11).
- [x] On `LOAD_FIXTURE`: on the import stage only (US-W1.11), set `rawText` to the
  matching fixture text (normalised to LF)
  and nothing else. The scenario name and the toggle maps are not touched. The sample
  scenario is applied by `ADVANCE_TO_SCENARIO` when the text is still exactly a fixture
  text and its revision id was not seeded before (US-W3.4).
- [x] On `SUBMIT_IMPORT`: call `parseRunbook(state.rawText)` from the engine; set
  `parsed`; when the revision id is the same as the previous parse, keep the existing
  `reviewedSteps`; otherwise call `extractDependencies` for each step to build fresh
  `reviewedSteps` with `reviewed: false`, `confirmed: []`, and `proposals` from the
  extractor; advance `stage` to `"review"`. Merge existing `scenarioResources` and
  `scenarioAssumptions`: keep existing names, add new names as `false`, drop names
  no longer present.
- [x] On `ACCEPT_ALL_PROPOSALS`: for every `ReviewedStep`, move every open proposal
  (not confirmed, not discarded) into `confirmed` (as `Dependency` objects) and set
  `reviewed: true`. A discarded proposal stays out (US-W2.4). Advance stage to
  `"review"` (stays in review; user can still inspect before running).
- [x] On `RUN_REHEARSAL` and on `REPLAY`: call `runRehearsal` with
  `selectAllSteps(state)` (every step of the revision, never the filtered
  `selectCurrentSteps`, US-W3.9), `selectCurrentScenario(state)`, and
  `state.parsed.revisionId`; build a new `HistoryEntry` with
  `runNumber: state.history.length + 1`, `rawText: selectParsedText(state)` (the parsed
  text, never the editor text, US-W1.10),
  `revisionId: state.parsed.revisionId`, `steps`, `scenario`, `trace`, `meta`;
  append the entry to `history`; set `viewingRun: null`; advance `stage` to
  `"rehearsal"` or `"dead-step"` depending on `trace.outcome`.
- [x] On `SELECT_HISTORY_ENTRY`: set `viewingRun` to the given `runNumber`.
- [x] On `RETURN_TO_IMPORT`: set `stage: "import"`, set `viewingRun: null`, keep `rawText`, `history`,
  `scenarioResources`, and `scenarioAssumptions` intact.
- [x] On `RETURN_TO_REVIEW`: set `stage: "review"`, set `viewingRun: null`, keep `history`,
  `scenarioResources`, and `scenarioAssumptions` intact. Keep `reviewedSteps` only when
  a parse exists and the editor text is the parsed text; otherwise parse the editor text
  as `SUBMIT_IMPORT` does, and change nothing when it is blank (US-W1.10, US-W1.11).
- [x] Do NOT deduplicate history entries by revision id. Every call to `RUN_REHEARSAL`
  or `REPLAY` appends a new entry.
- [x] Verify: `npm run typecheck -w apps/web` exits 0.

---

## T-W4 Selectors (`session/selectors.ts`)

**Refs:** design `Selectors` section, US-W8.5
**Goal:** implement the pure derived-data selectors.

- [x] Create `apps/web/src/session/selectors.ts`.
- [x] Implement all selectors listed in `design.md` as named exports, including
  `selectRunbookTitle` (first H1 heading in rawText, or "Untitled runbook").
- [x] `selectCurrentSteps` must only include `ReviewedStep` entries where
  `reviewed === true`, mapping them to `Step` with `confirmed` as
  `requiredDependencies`.
- [x] `selectDependencyNames` must derive unique resource and assumption names from
  all reviewed steps' `confirmed` arrays.
- [x] `selectCurrentScenario` must build a `Scenario` from `scenarioName`,
  `scenarioResources`, and `scenarioAssumptions`.
- [x] `selectLanternTarget` must derive the lantern target from the current stage and
  state using the lookup table in `design.md`. It MUST NOT read or write
  `state.lanternTarget` (there is no such field). The result is derived fresh on every
  call.
- [x] `selectHistory` must return `state.history` newest-first (reverse a copy, do not
  mutate).
- [x] `selectUnreviewedCount` must return the count of `ReviewedStep` entries where
  `reviewed === false`.
- [x] Verify: `npm run typecheck -w apps/web` exits 0.

---

## T-W5 Reducer and selector unit tests (`tests/session.test.ts`)

**Refs:** US-W1 through US-W7, PW-2, PW-3, PW-4, PW-5
**Goal:** test state transitions without touching the DOM.

- [x] Create `apps/web/tests/session.test.ts` using Vitest.
- [x] Test `LOAD_FIXTURE cache-flush-drill`: verify rawText is set and the scenario name
  and toggle maps are untouched; `ADVANCE_TO_SCENARIO` on the unchanged text seeds them
  (US-W3.4); full path LOAD_FIXTURE, SUBMIT_IMPORT, ACCEPT_ALL_PROPOSALS,
  ADVANCE_TO_SCENARIO, RUN_REHEARSAL ends `stage: "dead-step"` blocked at the step
  titled "Obtain flush permission" with `cache-flush-permission` missing.
- [x] Test `LOAD_FIXTURE db-failover-drill`: same path ends `stage: "rehearsal"` with
  `outcome: "completed"`.
- [x] Test `SET_RAW_TEXT` normalises CRLF to LF and lone CR to LF.
- [x] Test `SUBMIT_IMPORT` on unchanged text keeps existing `reviewedSteps` reference.
- [x] Test `RETURN_TO_IMPORT` sets `viewingRun` to null.
- [x] Test `RETURN_TO_REVIEW` sets `viewingRun` to null.
- [x] Test `selectRunbookTitle` returns the first H1 heading, or "Untitled runbook".
- [x] Test `SUBMIT_IMPORT`: verify `stage` advances to `"review"`, `parsed` is
  non-null, `reviewedSteps` length matches `parsed.steps.length`, each `reviewedStep`
  has a `proposals` array.
- [x] Test `ACCEPT_ALL_PROPOSALS`: verify every step becomes `reviewed: true` and
  every open proposal is in `confirmed`. A discarded proposal is not accepted.
- [x] Test `MARK_STEP_REVIEWED`: verify `reviewed` flips to `true` on the right step.
- [x] Test `RUN_REHEARSAL` with all deps satisfied: verify `stage` becomes
  `"rehearsal"`, `currentTrace.outcome` is `"completed"`, `history` has one entry
  with `runNumber: 1`, and `entry.rawText` equals the submitted text.
- [x] Test `RUN_REHEARSAL` with a missing dep: verify `stage` becomes `"dead-step"`,
  `currentTrace.outcome` is `"blocked"`, `history` has one entry.
- [x] Test that two `RUN_REHEARSAL` calls produce two history entries even when the
  revision id is the same (same document, different scenario). Assert the first entry
  is deeply equal to what it was after the first call (PW-2 / US-W6.2).
- [x] Test `REPLAY`: verify it appends a new history entry without changing any
  reviewed steps or scenario settings.
- [x] Test `SELECT_HISTORY_ENTRY`: verify `viewingRun` is set to the given run number.
- [x] Test `RETURN_TO_IMPORT`: verify `stage` is `"import"`, `history` is unchanged,
  scenario maps are preserved.
- [x] Test scenario toggle persistence: after `RETURN_TO_IMPORT` and a new
  `SUBMIT_IMPORT`, previously toggled names that still exist in the new parsed steps
  keep their values; new names start `false`.
- [x] Test `selectHistory` returns entries newest-first.
- [x] Test `selectCurrentSteps` excludes unreviewed steps.
- [x] Test `selectLanternTarget` returns a non-empty string in every stage.
- [x] Test `selectUnreviewedCount` returns the correct count before and after review.
- [x] Verify: `npm test -w apps/web` exits 0.

---

## T-W6 Dependency extractor (`extractor/dependencyExtractor.ts`)

**Refs:** US-W2.2, US-W2.3, PW-1
**Goal:** implement the pure dependency extractor and cover it with property tests.

- [x] Create `apps/web/src/extractor/dependencyExtractor.ts`.
- [x] Implement `extractDependencies(step: ParsedStep): ProposedDependency[]` as
  specified in `design.md` (the whole declaration line is read left to right, never
  with a global search; see T-W24 R5 and T-W25 S3, S7, S8). Import `ParsedStep` and
  `DependencyKind` from `@graveyard-drill/engine`.
- [x] The function MUST be pure. No DOM access, no engine side effects.
- [x] Export `ProposedDependency` type and `extractDependencies` function.
- [x] Create `apps/web/tests/extractor.test.ts` with Vitest and fast-check:
  - Unit test against the cache-flush-drill fixture text: "Check current cache hit rate"
    step must yield exactly one proposal `{ name: "cache-host-reachable", kind:
    "resource" }`.
  - Unit test: "Enable read-only mode" step yields two proposals in document order.
  - Unit test: "Obtain flush permission" step yields one proposal for
    `cache-flush-permission`.
  - Unit test: a step with no `Required:` line yields an empty array.
  - Unit test: a `Required:` line with no backtick tokens yields an empty array.
  - Property PW-1: `fc.property(arbitraryParsedStep(), step =>
    extractDependencies(step).every(p => step.bodyText.includes(p.name)))`.
    Use at least 100 runs.
- [x] Verify: `npm test -w apps/web` exits 0.

---

## T-W7 Contrast unit test (`tests/contrast.test.ts`) and palette source of truth

**Refs:** US-W9.2, US-W9.9, design palette section
**Goal:** automate WCAG contrast checking so the palette is verified by the test run.

- [x] Create `apps/web/src/styles/tokens.ts` exporting `PALETTE_PAIRS`, an array of
  `{ fg: string; bg: string; label: string; minRatio: number }`. Include every
  foreground/background combination from the contrast table in `design.md`.
- [x] Add a comment in `apps/web/src/styles/tokens.css` referencing `tokens.ts` as
  the source of truth so the two stay in sync.
- [x] Create `apps/web/tests/contrast.test.ts`:
  - Export a pure `wcagRatio(hex1: string, hex2: string): number` function that
    implements the WCAG 2.1 relative luminance formula.
  - For every row in `PALETTE_PAIRS`, assert `wcagRatio(row.fg, row.bg) >= row.minRatio`.
  - This test has no DOM dependency and runs with Vitest directly.
- [x] Verify: `npm test -w apps/web` exits 0.

---

## T-W8 Fast-check web properties (`tests/properties.test.ts`)

**Refs:** PW-1, PW-2, PW-3, PW-4, PW-5
**Goal:** encode the five invariants from `design.md` as fast-check properties.

- [x] Create `apps/web/tests/properties.test.ts`.
- [x] Define reusable fast-check arbitraries for `ParsedStep`, `ReviewedStep`,
  `Dependency`, `Step`, `Scenario`, `Trace`, and `ReportMetadata`.
- [x] PW-1 (extractor name containment): covered here as a second independent
  property test (in addition to the unit test in T-W6).
- [x] PW-2 (history immutability): for any `SessionState` and any `Action`, after
  `reduce(state, action)`, assert every earlier entry in the new `history` is deeply
  equal to the corresponding entry in the original `history`, and the list is not
  shorter.
- [x] PW-3 (history revision binding): for any `HistoryEntry` produced by the
  reducer, assert `entry.trace.revisionId === entry.revisionId` and
  `entry.trace.revisionId === parseRunbook(entry.rawText).revisionId`.
- [x] PW-4 (report equality): `buildReportText(entry)` returns the same string on two
  calls with the same entry, and it equals `generateReport(entry.trace, entry.meta)`
  from the engine.
- [x] PW-5 (lantern uniqueness): for each `Stage` value with a matching
  `SessionState`, `selectLanternTarget` returns a non-empty, non-null string.
  (Full DOM assertion of exactly-one is deferred to the integration test in T-W13.)
- [x] Verify: `npm test -w apps/web` exits 0.

---

## T-W9 Import stage (`stages/ImportStage.tsx`)

**Refs:** US-W1.1, US-W1.2, US-W1.3, US-W1.4, US-W1.5, US-W1.6, US-W1.7, US-W10.6
**Goal:** implement the first stage component.

- [x] Create `apps/web/src/stages/ImportStage.tsx`.
- [x] Props: `dispatch: (a: Action) => void; state: SessionState`.
- [x] Render the heading, text area, and three buttons using the copy strings from
  `design.md`: `IMPORT_HEADING`, `IMPORT_EMPTY_STATE` (shown when text is empty),
  `IMPORT_BTN_SUBMIT`, `IMPORT_BTN_CACHE`, `IMPORT_BTN_DB`.
- [x] Clicking a fixture button dispatches `LOAD_FIXTURE` with the corresponding
  `fixtureId`. No network request.
- [x] Show `IMPORT_REVISION` and `IMPORT_STEP_COUNT` when `state.parsed` is non-null
  and the stage is still `"import"`.
- [x] The text area is labelled by a visible `<label>` containing
  `IMPORT_TEXTAREA_LABEL` (the lantern badge sits inside it when the lantern is on
  the text area), so it has no `aria-label` of its own.
- [x] "Review steps" button (id `submit-import`) dispatches `SUBMIT_IMPORT`; it is
  disabled when the text area is empty.
- [ ] Create `apps/web/tests/ImportStage.test.tsx` using `@testing-library/react`:
  - Renders the text area and both fixture buttons.
  - Clicking "Load cache-flush-drill" dispatches LOAD_FIXTURE (spy on dispatch).
  - Clicking "Review steps" dispatches `SUBMIT_IMPORT` (spy on dispatch).
  - "Review steps" is disabled when the text area is empty.
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W10 Review stage (`stages/ReviewStage.tsx`)

**Refs:** US-W2.1, US-W2.2, US-W2.3, US-W2.4, US-W2.5, US-W2.6, US-W2.7, US-W2.8, US-W2.9
**Goal:** implement the dependency review component.

- [x] Create `apps/web/src/stages/ReviewStage.tsx`.
- [x] Props: `dispatch: (a: Action) => void; state: SessionState`.
- [x] Show the unreviewed step count using `REVIEW_WAITING_COUNT` copy.
- [x] Render an "Accept all proposed" button (id `accept-all-proposals`) that
  dispatches `ACCEPT_ALL_PROPOSALS`. This button is the lantern target when any
  step is unreviewed.
- [x] For each `ReviewedStep` in `state.reviewedSteps`, render:
  - The step label using `REVIEW_STEP_LABEL` copy.
  - Each open proposal (from `step.proposals`, neither confirmed nor discarded) with an
    Accept button. Remove is on a confirmed dependency, not on an open row.
  - Each confirmed dependency with a Remove button and an inline Rename form (not a
    modal dialog).
  - An "Add dependency" inline form (name input + kind selector, not a modal dialog).
  - A "Mark reviewed" button; once clicked the step shows `REVIEW_CONFIRMED`.
- [x] "Start scenario" button (id `advance-to-scenario`) dispatches
  `ADVANCE_TO_SCENARIO` and is disabled until `selectAllReviewed(state)` is true.
- [x] Unreviewed steps show `REVIEW_UNREVIEWED` text.
- [x] Create `apps/web/tests/ReviewStage.test.tsx`:
  - All steps from a fixture render.
  - Unreviewed count is shown.
  - Accepting a proposal adds it to confirmed list in the UI.
  - Removing a confirmed dependency removes it.
  - "Accept all proposed" dispatches `ACCEPT_ALL_PROPOSALS`.
  - "Start scenario" is disabled until all steps are marked reviewed.
  - After all steps are reviewed, "Start scenario" is enabled.
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W11 Scenario stage (`stages/ScenarioStage.tsx`)

**Refs:** US-W3.1, US-W3.2, US-W3.3, US-W3.4, US-W3.5, US-W3.6, US-W3.7
**Goal:** implement the scenario definition component.

- [x] Create `apps/web/src/stages/ScenarioStage.tsx`.
- [x] Props: `dispatch: (a: Action) => void; state: SessionState`.
- [x] Derive resource and assumption names via `selectDependencyNames(state)`.
- [x] Render two checkbox groups, one for resources and one for assumptions, using the
  `SCENARIO_RESOURCES_HEADING` and `SCENARIO_ASSUMPTIONS_HEADING` copy strings.
  Checkbox states are sourced from `state.scenarioResources` and
  `state.scenarioAssumptions`.
- [x] Render a text field for the scenario name, using `SCENARIO_NAME_LABEL`.
- [x] "Run rehearsal" button (id `run-rehearsal`) dispatches `RUN_REHEARSAL` and is
  enabled whenever there is at least one reviewed step.
- [x] The sample scenario of a fixture is applied by `ADVANCE_TO_SCENARIO` when the
  text is exactly the fixture text, once per revision (T-W25), not by `LOAD_FIXTURE`.
- [x] Create `apps/web/tests/ScenarioStage.test.tsx`:
  - All dependency names from reviewed steps appear as checkboxes.
  - Toggling a resource checkbox dispatches `TOGGLE_RESOURCE`.
  - "Run rehearsal" is enabled when there is at least one reviewed step.
  - Pre-population works for cache-flush-drill fixture.
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W12 Rehearsal stage and dead-step stage

**Refs:** US-W4.1 through US-W5.8, US-W6.3, US-W7.4, US-W7.5
**Goal:** implement the trace view and the dead-step panel.

- [x] Create `apps/web/src/stages/RehearsalStage.tsx`.
  - Props: `dispatch: (a: Action) => void; state: SessionState; onAnnounce: (msg: string) => void`.
  - Use `selectViewedEntry(state)` to retrieve the entry being displayed.
  - Render the trace heading and outcome message using `REHEARSAL_HEADING`,
    `REHEARSAL_COMPLETED` or `REHEARSAL_BLOCKED` copy.
  - Render `<TraceList>` with the viewed entry's trace entries. Steps after the blocked step
    are shown as "Not reached" (not "ghost").
  - Render `<Legend>`.
  - Show `REHEARSAL_DISCLAIMER` once, near the outcome message, not inside `ReportPanel`.
  - Show `<ReportPanel>` when the viewed entry exists.
  - Inject the outcome announcement text into the live region via `onAnnounce` when
    the stage mounts (keyed on the entry's run number so it fires once per new run).
  - Show a "Replay" button that dispatches `REPLAY`.
  - Show an "Edit runbook" button (id `edit-runbook`) that dispatches `RETURN_TO_IMPORT`,
    with the lantern badge when it is the lantern target.
  - When `state.viewingRun` is non-null, show the `VIEWING_RUN_NOTICE` paragraph and
    a "Back to latest run" button (id `back-to-latest`). The back button dispatches
    `SELECT_HISTORY_ENTRY` with the latest run number.
  - Render `<RunHistory>` showing all entries newest-first from `selectHistory(state)`.
    Each entry button dispatches `SELECT_HISTORY_ENTRY` with its run number.
- [x] Create `apps/web/src/stages/DeadStepStage.tsx`.
  - Props: `dispatch: (a: Action) => void; state: SessionState; onAnnounce: (msg: string) => void`.
  - Use `selectViewedEntry(state)` to retrieve the entry being displayed.
  - Read `entry.trace.blockedAt` once before the early-return guard to avoid
    TypeScript narrowing issues.
  - Render `DEAD_HEADING`.
  - Render the blocked step details using `DEAD_STEP_DETAIL` copy.
  - Render `<LineGutter>` with the source passage highlighted for
    `blockedAt.sourceLines`. Use the viewed entry's `rawText`.
  - Render `<GhostNode>` for each missing dependency using `DEAD_MISSING_HEADING`.
    Each ghost node shows the dependency name and kind in text.
  - Render `<Legend>` and `<TraceList>`.
  - Show `REHEARSAL_DISCLAIMER` once, below the trace list, not inside `ReportPanel`.
  - Render "Edit runbook" button (id `edit-runbook`, dispatches `RETURN_TO_IMPORT`)
    and "Edit dependencies" button (dispatches `RETURN_TO_REVIEW`).
  - Render "Replay" button that dispatches `REPLAY`.
  - When `state.viewingRun` is non-null, show the `VIEWING_RUN_NOTICE` paragraph and
    a "Back to latest run" button (id `back-to-latest`).
  - Render `<ReportPanel>`.
  - Render `<RunHistory>`.
- [x] Create `apps/web/src/components/RunHistory.tsx`: renders the history list
  used by both result screens.
- [x] Create `apps/web/tests/RehearsalStage.test.tsx`:
  - Completed trace renders `REHEARSAL_COMPLETED` text.
  - Blocked trace renders `REHEARSAL_BLOCKED` text.
  - `onAnnounce` is called with the outcome text on mount (the live region itself
    is rendered by `App` and asserted in `App.test.tsx`).
  - Disclaimer text `REHEARSAL_DISCLAIMER` is visible once per render.
  - "Replay" button is present.
  - History entries are shown with run numbers.
- [x] Create `apps/web/tests/DeadStepStage.test.tsx`:
  - Blocked step title is rendered.
  - Each missing dependency name appears.
  - "Edit runbook" button is present and dispatches `RETURN_TO_IMPORT`.
  - "Edit dependencies" button is present and dispatches `RETURN_TO_REVIEW`.
  - "Replay" button is present and dispatches `REPLAY`.
  - Steps after the dead step show "Not reached", not "ghost".
  - Disclaimer text is visible.
- [x] Create `apps/web/tests/report.test.ts`:
  - `buildReportText(entry)` equals the engine's `generateReport(entry.trace,
    entry.meta)`, so the web holds no second copy of the wording.
  - The report has a line equal to `REHEARSAL_DISCLAIMER`, so `copy.ts` and the engine
    cannot drift apart. No double hyphen dash anywhere in the text.
  - `reportFileName` keeps only letters, digits, dots and hyphens and ends in `.txt`.
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W13 App shell, stage router, history stage

**Refs:** US-W6.3, US-W6.4, US-W6.5, US-W6.6, US-W8.1 through US-W8.5
**Goal:** wire all stages into `App.tsx` and implement the history view and the lantern.

- [x] Update `apps/web/src/App.tsx`:
  - Use `React.useReducer(reduce, initialState)` to hold `SessionState`.
  - Switch on `state.stage` to render the appropriate stage component.
  - Render the `<SceneHeader>` SVG scene at the top of the page.
  - Render a persistent top bar showing the current revision id when `state.parsed` is non-null.
  - Render a skip-to-main-content link as the very first focusable element.
  - Render the WAI-ARIA live region as a visually hidden `<div role="status"
    aria-live="polite" aria-atomic="true">` near the top of the DOM tree. The live
    region is always present in the DOM from initial render.
  - Manage the live region text in state and pass a setter (`onAnnounce`) to stage
    components that need to announce outcomes.
  - Render a stage trail `<ol>` at the top of main with `aria-current="step"` on the
    active stage.
  - For the `"rehearsal"`, `"dead-step"` and `"history"` stage values: choose the
    screen based on `selectViewedEntry` outcome, not on the stage: render
    `DeadStepStage` when the viewed entry is blocked, `RehearsalStage` otherwise.
    Selecting an earlier run does not change the stage, so a blocked run 1 must show
    its dead step while the latest run is completed (US-W6.3, US-W6.4).
- [ ] Create `apps/web/tests/App.test.tsx` using `@testing-library/react` and
  `@testing-library/user-event`:
  - Test 1 (cache-flush path): render `<App>`, then click through Load cache-flush-drill,
    Review steps, Accept all proposed, Start scenario, Run rehearsal. Before the first
    click and after every click assert that exactly one element matches
    `[data-lantern=true]` and that its `id` matches the lantern table: `runbook-input`,
    `submit-import`, `accept-all-proposals`, `advance-to-scenario`, `run-rehearsal`,
    `edit-runbook`. After the last click assert: the dead step heading is shown, the
    step title "Obtain flush permission from the on-call lead" is shown, a ghost node
    names `cache-flush-permission`, the live region element is in the DOM, and the run
    history lists run 1. Then click "Edit runbook" and assert the import screen is back
    with the runbook text still in the text area.
  - Test 2 (db-failover path): drive the same click sequence against the
    db-failover-drill fixture and assert the app ends on the rehearsal screen with the
    completed message and exactly one disclaimer.
  - Test 3 (history navigation): run cache-flush to the dead step, click Replay so
    there are two runs, click run 1 in the history, assert the earlier run notice and
    the back-to-latest button appear and that the source passage is still shown. Then
    click Back to latest run and assert the notice is gone.
  - Buttons carrying the lantern have extra visually hidden text; match button names
    with a regular expression.
  - jsdom has no clipboard and no createObjectURL: do not click export or copy.
- [x] Create `apps/web/tests/lantern.test.ts`:
  - For each `Stage` value, construct the minimal `SessionState` for that stage and
    assert `selectLanternTarget` returns a non-empty string.
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W14 CSS tokens and base styles

**Refs:** US-W9.2, US-W9.5, US-W9.6, US-W9.7, design palette + type scale + spacing
**Goal:** populate `tokens.css`, `global.css`, and `reduced-motion.css` with the
concrete values from `design.md`.

- [x] `apps/web/src/styles/tokens.css` already contains all CSS custom properties from
  the palette, type scale, and spacing scale in `design.md`. Values match the spec.
  Comment references `tokens.ts` as the palette source of truth.
- [x] Populate `apps/web/src/styles/global.css` with:
  - A CSS reset (margin 0, box-sizing border-box).
  - `font-family: var(--font-ui)` on `body`.
  - `color: var(--color-text-primary)` and `background: var(--color-bg)` on `body`.
  - Font-family overrides: headings use `var(--font-heading)`, runbook text and
    code uses `var(--font-mono)`.
  - Minimum font size: nothing renders below 13px. Form controls get
    `font-size: max(1em, var(--text-sm))` and `small`, `sub`, `sup` get
    `max(0.85em, var(--text-sm))`. Every other size is a type token at or above
    `--text-sm`. `styleRules.test.ts` checks the rule and every `font-size` in
    `apps/web/src`.
  - The layout shell: single-column, max-width 860px, centered, horizontal padding
    responsive as described in `design.md`.
  - Focus ring: `:focus-visible { outline: 2px solid var(--color-lantern);
    outline-offset: 2px; }`.
  - Utility classes: skip-link, sr-only, stage-trail, btn, btn--primary, stage-heading,
    revision-bar, graveyard-layout.
- [x] Populate `apps/web/src/styles/reduced-motion.css` with the
  `@media (prefers-reduced-motion: reduce)` block disabling all animations and
  transitions.
- [ ] Verify: `npm run build -w apps/web` exits 0 (CSS is imported and bundled).

---

## T-W15 Visual components (`components/`)

**Refs:** design component specifications (StepMarker, ThreadLine, GhostNode,
LanternBadge, Legend, LineGutter, TraceList, ReportPanel, SceneHeader)
**Goal:** implement each visual component with its full state set.

- [x] Create `apps/web/src/components/SceneHeader.tsx` with the inline SVG scene:
  moon (disc `--color-moon-disc` over a halo from `--color-moon-fill`), fence, headstone
  silhouettes, tree and the fog bands (T-W20 has the current scene). The SVG is `aria-hidden="true"` and `focusable="false"` and carries no
  text. The product name (`<h1>`) and tagline are in a sibling `<header>` element
  placed over the scene. Fog layer animation respects `prefers-reduced-motion`.
  Covered by `SceneHeader.test.tsx`.
- [x] Create `apps/web/src/components/StepMarker.tsx` with the five states (default,
  completed, blocked with crack SVG, not-reached, current). "Not reached" replaces
  the old "ghost" step state. Every state has its own class
  (`step-marker--<state>`) and an aria-label ending in the state word, on an element
  with `role="img"`. Hover brightens the default border to `--color-thread-active`
  and thickens the others. The current state has a lantern border and a
  `drop-shadow` glow. Covered by `StepMarker.test.tsx`.
- [x] Create `apps/web/src/components/ThreadLine.tsx` with the four states (pending,
  satisfied, broken, dashed-dim). The broken state uses inline SVG with two `<path>`
  segments, frayed forks, and a `<title>` "Blocked transition". Reduced-motion
  removes dasharray animation (the global rule in `reduced-motion.css` covers it).
- [x] Create `apps/web/src/components/GhostNode.tsx` with the `ghost-drift` animation
  and the visually hidden prefix span. Each ghost node shows the dependency name and
  its kind in text.
- [x] Create `apps/web/src/components/LanternBadge.tsx` with the inline SVG lantern
  (body, bail, glow circle as specified in `design.md`) and the visually hidden
  "Next action" span. The containing button carries `data-lantern="true"`, set by
  the stage that renders it; the glow rule lives in `LanternBadge.css`.
- [x] Create `apps/web/src/components/Legend.tsx` with four items as a `role="list"`.
- [x] Create `apps/web/src/components/LineGutter.tsx` rendering line numbers in
  `--font-mono --text-sm --color-text-secondary` and highlighted ranges using a
  `<mark>` with `aria-label`. It renders the text it is given; the result screens
  pass the viewed entry's `rawText`.
- [x] Create `apps/web/src/components/TraceList.tsx` rendering an `<ol>` of
  `TraceEntry` items. Every entry shows its own label badge (`data-label`, styled by
  CSS), step title and dependency. The component takes only `entries` and never marks
  an entry as not reached: the engine emits no entries for steps after the blocked
  one, and "Not reached" is shown by each later step's `StepMarker`. Covered by
  `TraceList.test.tsx`.
- [x] Create `apps/web/src/components/ReportPanel.tsx` implementing the export and
  copy actions. The export action constructs a `Blob` with MIME type `text/plain`,
  creates an anchor element, sets `download` to a name derived from scenario and
  revision id, clicks it, and revokes the object URL. The copy action uses
  `navigator.clipboard.writeText`. The report text comes from `buildReportText` in
  `apps/web/src/report.ts`, which returns the engine's `generateReport` output
  unchanged. The web adds only the file name, the `Blob` and the clipboard call. The
  status `<p>` is rendered only while it has a
  message ("Copied." or "Downloaded."), has no role of its own, and the message is
  also passed to `onAnnounce` so the live region in `App` speaks it. The panel does
  not render the disclaimer; each result screen renders it once next to the outcome.
  Covered by `ReportPanel.test.tsx`.
- [x] Add CSS for each component, either as a CSS module or as a `<style>` element
  adjacent to the component. Use only the tokens from `tokens.css`.
- [ ] Verify: `npm run build -w apps/web` exits 0.

---

## T-W16 Accessibility pass

**Refs:** US-W9.1, US-W9.2, US-W9.3, US-W9.4, US-W9.5, US-W9.6, US-W9.7, US-W9.8
**Goal:** audit and fix every accessibility criterion stated in requirements and design.

- [x] Confirm the skip-to-main-content link is the first tab stop and links to the
  main content region.
  (`accessibility.test.tsx`: first Tab lands on the link, `href` is `#main-content`,
  and that id is the `<main>` element.)
- [x] Confirm focus is moved programmatically to the stage heading or first
  interactive element on each stage transition.
  (Fixed: nothing moved focus before. `App` now focuses the stage heading when the
  stage changes or a new run is added. `accessibility.test.tsx` walks import, review,
  scenario, dead step, Replay and back to import.)
- [x] Confirm all custom interactive elements carry the correct `role`, `aria-label`,
  `aria-expanded`, and `aria-pressed` attributes where applicable.
  (There are no custom interactive elements: every control is a native `button`,
  `input`, `select`, `textarea` or `a`. There is no toggle or disclosure, so no
  `aria-expanded` or `aria-pressed`. `accessibility.test.tsx` asserts no custom
  interactive role, no positive `tabindex`, and neither attribute, on every stage.
  `StepMarker` is a `role="img"` with an `aria-label`.)
- [x] Confirm there are no modal dialogs. Rename and add-dependency use inline forms.
  (`accessibility.test.tsx`: no `dialog`, `role="dialog"`, `role="alertdialog"` or
  `aria-modal` on any stage; the rename input and every add form sit inside their
  `.review-step` card.)
- [x] Confirm the live region `<div role="status" aria-live="polite" aria-atomic="true">`
  is present in the DOM from initial render (not conditionally mounted).
  (`accessibility.test.tsx`: present before any action, the same node after the
  whole flow, and it holds the blocked announcement.)
- [x] Confirm all four trace labels are communicated by text, not by colour alone.
  (`TraceList.test.tsx` checks each badge's text and `data-label`;
  `accessibility.test.tsx` checks the legend names all four.)
- [x] Confirm `GhostNode` renders "Missing dependency:" as visually hidden text.
  (`accessibility.test.tsx` and `DeadStepStage.test.tsx`.)
- [x] Confirm `ThreadLine` broken state includes a `<title>` "Blocked transition".
  (`accessibility.test.tsx` and `DeadStepStage.test.tsx`.)
- [x] Confirm `StepMarker` blocked state appends "(blocked)" to the aria-label.
  (`StepMarker.test.tsx` and `DeadStepStage.test.tsx`.)
- [x] Confirm `StepMarker` not-reached state uses the visible text "Not reached" (not
  "ghost").
  (`StepMarker.test.tsx` and `DeadStepStage.test.tsx`.)
- [x] Confirm `LineGutter` highlighted range has an `aria-label` including line
  numbers.
  (`LineGutter.test.tsx` and `DeadStepStage.test.tsx`.)
- [x] Confirm lantern aria-label reads "Next action" (not "Next step").
  (Fixed: when the lantern was on the text area it had no label at all. The label
  now holds the badge. `accessibility.test.tsx` checks the text on every stage.)
- [x] Add or update tests in `RehearsalStage.test.tsx` and `DeadStepStage.test.tsx`
  to query by role and aria-label (not by CSS class) for every component that carries
  accessible state.
- [x] Confirm `prefers-reduced-motion` media query removes the `ghost-drift` animation
  by checking the `reduced-motion.css` rule covers the keyframe.
  (`accessibility.test.tsx` reads the CSS: the `*` rule sets `animation: none
  !important`, and `ghost-drift` and `fog-drift` are set by plain rules that it
  overrides.)
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W17 Automated smoke test (`tests/smoke.test.ts`)

**Refs:** US-W1 through US-W6, US-W7
**Goal:** a jsdom test that drives the full rehearsal loop on the cache-flush fixture
and asserts history correctness.

- [x] Create `apps/web/tests/smoke.test.ts` using Vitest. It runs under the jsdom
  environment from `vite.config.ts` and drives the reducer directly, so it does not
  render a component.
- [x] The test drives the following sequence entirely via dispatched actions:
  1. Load the cache-flush-drill fixture text (`SET_RAW_TEXT`, `SUBMIT_IMPORT`).
  2. Accept all proposals (`ACCEPT_ALL_PROPOSALS`) and advance to the scenario stage.
  3. The text is exactly the fixture, so `ADVANCE_TO_SCENARIO` applied the
     `CACHE_FLUSH_SCENARIO` name and ticks (US-W3.4). Assert them, then `RUN_REHEARSAL`.
  4. Assert the stage is `"dead-step"`, the blocked step title contains "flush
     permission", the `blockedAt.sourceLines` are non-null, and
     `blockedAt.missingDependencies` contains `cache-flush-permission`.
  5. Assert `state.history` has exactly one entry with `runNumber: 1`.
  6. Edit the document: add one sentence to step three, after the line that records
     the authorisation in the incident thread. The edit changes the revision id. It
     does not feed the scenario.
  7. Accept all proposals again (a new revision discards the review), advance,
     toggle `cache-flush-permission` as available in the scenario (the document
     does not feed the scenario), and `RUN_REHEARSAL`.
  8. Assert the stage is `"rehearsal"`, `currentTrace.outcome` is `"completed"`.
  9. Assert `state.history` has exactly two entries, and the first is unchanged.
  10. Assert `state.history[0].revisionId !== state.history[1].revisionId` (the
      document change produced a new revision id), and that each trace carries the
      revision id of its own run.
  11. Assert export: `buildReportText(state.history[1])` equals
      `generateReport(state.history[1].trace, state.history[1].meta)`, has a line equal
      to `REHEARSAL_DISCLAIMER`, and contains no claim that production is safe.
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W18 Final build validation

**Refs:** US-W10.2, US-W10.3, US-W10.4, US-W10.5
**Goal:** confirm the workspace root scripts all pass cleanly.

- [ ] Run `npm run typecheck` from workspace root; exits 0.
- [ ] Run `npm test` from workspace root; all workspace tests pass, none skipped.
- [ ] Run `npm run build` from workspace root; exits 0.
- [ ] Confirm `apps/web/dist/index.html` is present and references only relative paths.
- [ ] Confirm no `node_modules`, `.env`, or secrets files are referenced in source.
- [ ] Add an entry to `docs/kiro-log.md` recording this spec session.
- [ ] Verify: all checks above pass.

---

## T-W19 Fixture clean-up, correct and replay tests, one report generator

**Refs:** US-W3.4, US-W3.7, US-W6.1 to US-W6.4, US-W7.1, US-W7.4
**Goal:** the fixtures carry nothing that gives away the demo or names a real product,
the correct and replay story is pinned in tests, and the report text is built in one
place (the engine).

- [x] `fixtures/cache-flush-drill.md`: remove the paragraph, the sample scenario
  heading and table, the note and the bold sentence that said where the rehearsal
  would block. Replace the two commands with `cryptctl` and drop the port number.
  Titles, order and every `Required:` line stay.
- [x] `fixtures/db-failover-drill.md`: the notify step names `#incidents` on
  `tombstone.chat.internal`, with no product name and no parenthesis.
- [x] `apps/web/src/fixtures.ts`: rename the sample scenario to `solo-night-shift`
  and make its comment say only what the scenario contains.
- [x] `apps/web/tests/smoke.test.ts`: the document edit no longer targets the removed
  table.
- [x] `apps/web/tests/correctedRunbook.ts`: the corrected cache flush text as one
  exported constant.
- [x] `apps/web/tests/session.test.ts`: the correct and replay case at reducer level,
  three runs, all four points asserted.
- [x] `apps/web/tests/CorrectReplay.test.tsx`: the same case through the rendered app
  with user-event, the corrected text set with `fireEvent.change`, lantern buttons
  matched by regular expression.
- [x] `packages/engine/src/report.ts` is the only report generator (see the
  rehearsal-engine spec, T-11). `apps/web/src/report.ts` returns its output and keeps
  `reportFileName`. The `REPORT_*` wording constants are removed from `copy.ts`.
  `report.test.ts`, `smoke.test.ts` and `properties.test.ts` are updated.
- [x] `apps/web/src/App.tsx`: the screen is chosen from the viewed entry's outcome on
  the `rehearsal`, `dead-step` and `history` stages (it was only chosen that way on
  `history`). Found by the correct and replay test: run 1 was blocked, the latest run
  completed, and selecting run 1 showed the plain rehearsal screen with no source
  passage or ghost nodes.
- [x] `apps/web/tests/extractor.test.ts`: the describe title no longer uses a double
  hyphen as a dash.
- [ ] Verify: `npm run typecheck`, `npm test` and `npm run build` pass at the root.

---

## T-W20 Visual pass: the look earns the category

**Refs:** design Visual design, Scene and Component specifications; product.md
Costume Contest
**Goal:** the interface looks like one haunted graveyard and every visual still carries
state in text. No behaviour change: the reducer, selectors, extractor, existing copy
wording and `packages/engine` are not touched. No images, fonts or libraries.

- [x] Spec first: amend the Visual design (derived tokens, contrast rows), Scene (page
  sky and ground, header scene, fog, path column, thread, lantern) and Component
  specifications (StepMarker, ThreadLine, GhostNode, LanternBadge, LineGutter,
  RunHistory placement, completed run) sections of `design.md`.
- [x] `tokens.css` and `tokens.ts`: add `--color-moon-disc`, `--color-moon-halo-clear`,
  `--color-lantern-glow-strong`, `--color-sky-top`, `--color-sky-horizon` and
  `--color-ground`; raise the three fog tokens so the fog can be seen; add contrast rows
  for text on the sky colours and the new fog peak. `DERIVED_TOKENS` lists all of them.
- [x] Create `components/stonePath.ts` (the one stone outline) and use it in
  `StepMarker.tsx`. Create `components/sceneGeometry.ts` (stones, moon, tree, picket
  path, clearance numbers).
- [x] `SceneHeader.tsx` and `SceneHeader.css`: a 200px scene (110px on narrow screens)
  with stones drawn from the shared outline at varied heights, one leaning, one with a
  cross, a bare tree, a moon with a halo from tokens, a ground line with the fence in
  front, the name and tagline in the sibling header where no silhouette stands behind
  them, and two fog bands drifting in opposite directions. The SVG stays decorative with
  no text.
- [x] Page: `global.css` paints the sky gradient behind the page and draws the ground
  strip with the fence line at the foot of the page (`body::after`).
- [x] Path column: `.graveyard-layout` has a 136px path column, `StepMarker` keeps its
  48 by 64 stone and puts its label on one line. `ThreadLine` draws a sagging thread and
  a snapped thread with two frayed ends and a gap in the unresolved colour, with its
  title kept.
- [x] `GhostNode`: a small SVG ghost outline in the ghost border colour over the ghost
  fill, the name in mono as real text with the kind beside it, a slow drift, and the
  hidden "Missing dependency:" prefix kept.
- [x] `LineGutter.css`: wrap at spaces, numbers aligned with the first row of a wrapped
  line, and a left border in the unresolved colour on the highlighted range.
- [x] `RehearsalStage.tsx` and `DeadStepStage.tsx`: `RunHistory` moves into the result
  column so it shares the result's left edge.
- [x] `LanternBadge.css`: a soft glow on the one `data-lantern` element, pulsing slowly.
- [x] Completed run: the outcome message is the largest text on the screen, in the
  simulated colour on its tint, and nothing on the path is red.
- [x] Every new animation (`fog-drift-left`, `fog-drift-right`, `ghost-drift`,
  `lantern-pulse`) is switched off by the reduced motion rule, and
  `accessibility.test.tsx` checks each keyframe by name.
- [x] Tests: `SceneHeader.test.tsx`, `StepMarker.test.tsx`, `ThreadLine.test.tsx`,
  `GhostNode.test.tsx`, `LineGutter.test.tsx`, `accessibility.test.tsx` and
  `styleRules.test.ts` are new or updated.
- [x] Add an entry to `docs/kiro-log.md` for this session.
- [ ] Verify: `npm run typecheck`, `npm test` and `npm run build` pass at the root, and
  the built app looks right at 1538 px, 900 px and 360 px wide.

---

## T-W21 Rehearsal walk and five small fixes

**Refs:** US-W1.8, US-W2.10, US-W4.7, US-W4.9 to US-W4.12, US-W5.9, US-W9.3, US-W9.10,
US-W10.7; design Rehearsal walk, Small screen and screen text rules, Favicon
**Goal:** the result screens show the run as a walk that stops where the thread
breaks, and five small things seen in the browser are fixed. `reducer.ts`,
`selectors.ts`, the extractor and `packages/engine` are not touched. No images (besides
the favicon), fonts or libraries are added.

- [x] Spec first: `requirements.md` (US-W1.4 and W1.6 pointers, US-W1.8, US-W2.10,
  US-W4.7, US-W4.9 to US-W4.12, US-W5.9, US-W9.3, US-W9.10, US-W10.7) and `design.md`
  (Rehearsal walk with the decision on when it plays, small screen and screen text
  rules, favicon, the copy table, the announcement table, the directory layout).
- [x] `components/walkPlan.ts`: pure `planWalk`, `entryWalkStep`, `walkStepStyle` and
  `walkBeatStyle`. The 650ms beat and the 4000ms cap.
- [x] `styles/walk.css`: the keyframes `walk-stone`, `walk-draw`, `walk-thread` and
  `walk-fade`, and the rules under `.graveyard-walk`. Fill mode backwards, delay by
  `calc` from `--walk-step` and `--walk-beat`, no `!important`, no colour literal.
- [x] `StepMarker.tsx`, `ThreadLine.tsx` and `TraceList.tsx` take their beat (`walkStep`
  or `walkSteps`) and set it as `--walk-step` in the style attribute. The crack is a
  `pathLength="1"` path.
- [x] `RehearsalStage.tsx` and `DeadStepStage.tsx`: the `walk` prop, the class
  `graveyard-walk` and `--walk-beat` on the root, beats on every animated element,
  animated parts keyed by run number.
- [x] `App.tsx`: derives which run walks from the history length and `viewingRun`
  during render, so the walk plays for a new run and not for an earlier run or the
  return to the latest run. No reducer state.
- [x] `copy.ts`, `DeadStepStage.tsx` and `RehearsalStage.tsx`: `DEAD_STEP_DETAIL` and
  `ANNOUNCE_BLOCKED` take the step number. "Step 3, Obtain flush permission from the
  on-call lead (lines 33-39), could not proceed. 1 missing dependency." and "Rehearsal
  blocked at step 3, Obtain flush permission from the on-call lead. 1 missing
  dependency."
- [x] `ReviewStage.tsx`: the `Proposed` group lists only open proposals and shows its
  label only when there is at least one.
- [x] `TraceList.css`: below 560px the dependency tag takes its own row under the
  title.
- [x] `apps/web/public/favicon.svg` and the link in `index.html`.
- [x] `ImportStage.tsx` and `copy.ts` (`IMPORT_TEXT_CHANGED`): the changed-text line in
  place of the revision id and step count.
- [x] Tests: `walkPlan.test.ts`, `walkCss.test.ts` and `favicon.test.ts` are new.
  `StepMarker.test.tsx`, `ThreadLine.test.tsx`, `TraceList.test.tsx`,
  `RehearsalStage.test.tsx`, `DeadStepStage.test.tsx`, `ReviewStage.test.tsx`,
  `ImportStage.test.tsx`, `accessibility.test.tsx`, `App.test.tsx` and
  `CorrectReplay.test.tsx` are updated.
- [x] Add an entry to `docs/kiro-log.md` for this session.
- [x] Verify: `npm run typecheck`, `npm test` and `npm run build` pass at the root, and
  the built app is walked at 1280, 900 and 360 px wide: the walk plays on both result
  screens, not on an earlier run, and the favicon request no longer returns 404.
  Checked by hand on 2026-12-01 at 10:07 PM, commit 390111b: npm install ok, typecheck
  clean, 63 engine tests and 447 web tests passing, build clean.

---

## T-W22 The result heading arrives with the walk

**Refs:** US-W4.9 to US-W4.12, design `Rehearsal walk`
**Goal:** the heading of a result screen, "This is where it stops." on a blocked run,
must not give the ending away while the stones are still lighting. It comes in with the
last beat of the walk.

- [x] `design.md`, Rehearsal walk: the heading row in the beat table, the heading
  bullet in "How it is built" (same beat as the outcome message and the dead step panel,
  `plan.tailStep`; delay what is seen, not what is rendered; keyed by run number; no
  walk and reduced motion show it at once), the keyed parts list.
- [x] `styles/walk.css`: the comment on the `.walk-in` rule names the heading. No new
  keyframe and no new rule, so every rule is still scoped under `.graveyard-walk`.
- [x] `RehearsalStage.tsx` and `DeadStepStage.tsx`: the `h2.stage-heading` gets the
  class `walk-in`, `walkStepStyle(plan.tailStep)` and a key built from the run number.
  The text stays in the DOM from the first render. The plan is computed before the
  heading is rendered.
- [x] Tests: `DeadStepStage.test.tsx` and `RehearsalStage.test.tsx` check the class,
  the beat (equal to the panel beat and to the outcome beat), the text at once, and no
  walk class without the walk. `walkCss.test.ts` checks the `.walk-in` rule and the
  heading markup in both stages. The focus move and the live region with the walk on
  are already covered by `App.test.tsx` ("does not wait for the walk") and
  `accessibility.test.tsx` (focus on every stage change and on Replay), which are not
  changed.
- [x] Add an entry to `docs/kiro-log.md` for this session.
- [ ] Verify: `npm run typecheck`, `npm test` and `npm run build` pass at the root, and
  the built app is walked: on a blocked run the heading appears with the panel, not
  before; on an earlier run opened from the history it is there at once.

---

## T-W23 Outside review, 2026-12-02: sixteen web findings

**Refs:** US-W1.3, US-W1.8, US-W1.9, US-W2.2a, US-W2.4, US-W2.5, US-W2.11, US-W2.12,
US-W3.7, US-W4.7, US-W5.1, US-W6.3, US-W6.5, US-W7.2, US-W7.6, US-W9.1, US-W9.2,
US-W9.5, US-W9.9
**Goal:** fix the web findings F1 to F7 and F9 to F17 of the independent review of
2468c8b..d2793eb (F8 and F18 are engine findings, see T-13 in the rehearsal-engine
spec). Spec text first (`requirements.md`, `design.md`), then code, then one regression
test per finding that fails on the old code. F1 and F2 get a reducer level test and a
rendered test.

- [x] F1 code: `RENAME_DEPENDENCY` matches on name and kind (`oldName` plus
  `newDep.kind`), keeps the kind, and merges into an existing entry; `ADD_DEPENDENCY`
  skips an exact duplicate. `reducer.ts`, `types.ts` (comment). Tests: reducer level in
  `reviewFindings.test.ts`, rendered in `reviewFindings.test.tsx` (one checkbox per
  kind, the assumption stays unconfirmed and the run blocks).
- [x] F2 code: `reducer.ts` drops a scenario toggle when no step requires that name and
  kind any more (`pruneToggles` after remove and rename), `SUBMIT_IMPORT` merges against
  the same rule. Tests: reducer level and rendered (A, B, back to A, the box is unticked
  and the run blocks) in the same two files.
- [x] F3 code: `ReviewStage.tsx` says what counts as a step and offers "Edit runbook"
  when the parser found none, and disables Accept all; `selectors.ts` moves the lantern
  to `review-back`. Tests: both `reviewFindings` files.
- [x] F4 code: `ReviewedStep.discarded`, `selectOpenProposals`; `ACCEPT_ALL_PROPOSALS`,
  `SUBMIT_IMPORT` seeding and `ReviewStage.tsx` use it. Tests: both files.
- [x] F5 code: `selectRevisionBar` and `selectTextChanged` in `selectors.ts`, used by
  `App.tsx`. Tests: both files (open run 1 after a later revision; import screen with
  changed text).
- [x] F6 code: `src/fences.ts` and `dependencyExtractor.ts` skip fenced blocks. Tests:
  `reviewFindings.test.ts` (extractor and Accept all proposed).
- [x] F7 code: `ReviewStage.tsx` and `RehearsalStage.tsx` render the stored text with
  `LineGutter`. Tests: `reviewFindings.test.tsx`.
- [x] F9 code: the live region in `App.tsx` holds one keyed node per announcement.
  Test: `reviewFindings.test.tsx` (two outcomes that read the same give two nodes).
- [x] F10 code: the `App.tsx` focus key includes `viewingRun`. Test:
  `reviewFindings.test.tsx` (focus is on the new result heading after a history switch
  that swaps the result component).
- [x] F11 code: `--color-primary-hover` in `tokens.css` and `tokens.ts`, `global.css`
  uses it, three new rows in `PALETTE_PAIRS`. Test: `reviewFindingsStyle.test.ts` (the
  primary hover rule, the primary rule, the skip link and every hover or focus
  background in `global.css` resolve to rows) and `contrast.test.ts` (runs the new rows).
- [x] F12 code: `ReviewStage.css` and `ScenarioStage.css` let a name wrap and shrink.
  Test: `reviewFindingsStyle.test.ts` reads the rules. Not measured in a browser.
- [x] F13 code: `ReviewedStep.confirmedLines`, `selectConfirmedLine`, `STEP_ID_TAG` on
  the step card and the dead step panel. Tests: both `reviewFindings` files.
- [x] F14 code: `reportFileName` includes the run number. Test:
  `reviewFindings.test.ts`.
- [x] F15 code: `ReportPanel.tsx` catches a rejected or missing clipboard. Test:
  `reviewFindings.test.tsx`.
- [x] F16 code: `selectRunbookTitle` skips fenced blocks. Test:
  `reviewFindings.test.ts`.
- [x] F17 code: `RunHistory.tsx` tags by run number and uses `aria-current` for the
  viewed run. Test: `reviewFindings.test.tsx`.
- [x] F13 follow-up, step id look: the step id on the dead step panel and on the review
  card share one rule, `.step-id` in `global.css` (mono, `--text-sm`,
  `--color-text-secondary`, a row in `PALETTE_PAIRS`). The dead step id is on its own
  line directly under the title. Design.md, Step id. Tests: `resultScreenStyles.test.tsx`.
- [x] F7 follow-up, stored source of an earlier run: `rehearsal-stage__source` gets the
  dead step source look, a maximum height of about 24 lines, scrolling inside, a tab stop
  with a region role, and a visible heading from `SOURCE_RUN_HEADING` that names the run
  and revision. It uses `LineGutter`, with no duplicate markup. Design.md, Stored source
  of an earlier run. Tests: `resultScreenStyles.test.tsx`.
- [x] Follow-up, classes without a rule: `dead-step-stage__viewing-notice` and
  `dead-step-stage__disclaimer` get rules in `DeadStepStage.css`. A test lists every
  static class name in `src` that no `.css` file defines.
- [x] Add an entry to `docs/kiro-log.md` for this session.
- [ ] Verify: `npm run typecheck`, `npm test` and `npm run build` pass at the root.

---

## T-W24 Second outside review, 2026-12-02: twelve findings

**Refs:** US-W1.6, US-W2.2, US-W2.2a, US-W2.4, US-W2.5, US-W2.9, US-W2.11, US-W3.7,
US-W6.3, US-W7.6, US-W7.7; engine T-14
**Goal:** fix R1 to R12 of the re-review of d2793eb..7ef58ca. Spec text first
(`requirements.md`, `design.md`), then code, then one regression test per item that
fails on the old code. R1 to R3 each get a reducer level test and a rendered test.

- [x] R1 (P1, regression): the fence opener rule in `src/fences.ts` rejects a backtick
  line with another backtick later on it. Tests: `tests/secondReview.test.ts` (fence
  helper, extractor, property over generated code span lines, the run that blocks on
  `gate`) and `tests/secondReview.test.tsx` (rendered). Engine side is T-14.
- [x] R2 (P1): the rename draft in `ReviewStage.tsx` is bound to name and kind. Tests:
  reducer level and rendered, in the same two files.
- [x] R3 (P1): `pruneToggles` in `reducer.ts` keeps a toggle only for a confirmed
  dependency. Tests: reducer level and rendered; the existing retention test in
  `reviewFindings.test.ts` is unchanged.
- [x] R4 (P2): `DeadStepStage.tsx`, `DeadStepStage.css`, `copy.ts`: a closed `details`
  with the full saved text on an earlier blocked run only. Test: rendered, with a
  document longer than the passage window.
- [x] R5 (P2): `dependencyExtractor.ts` validates the whole declaration and exports
  `findMalformedRequiredLines`; `ReviewStage.tsx` and `ReviewStage.css` show a note per
  line; wording in `copy.ts`. Tests: extractor unit tests, the ten fixture lines, and
  rendered.
- [x] R6 (spec only): US-W2.4 and US-W2.9 say what the app does. No code change.
- [x] R7: `ACCEPT_DEPENDENCY` carries `sourceLine`; `ReviewStage.tsx` sends it. Tests:
  reducer level and rendered.
- [x] R8 (spec only): the T-6 report test sub-step in the rehearsal-engine tasks no
  longer says `blockedAt.stepId`. See T-14.
- [x] R9: both clipboard failure tests in `reviewFindings.test.tsx` assert the visible
  message and the live region announcement.
- [x] R10: `ReportPanel.tsx` ties feedback and timeout to the run that started the copy.
  Test: rendered, with a clipboard write that settles late.
- [x] R11: `session/toggles.ts`; reducer and `ScenarioStage.tsx` use it. Tests: reducer
  level and rendered (`__proto__` ticks in one click and survives a removal).
- [x] R12: `ReviewStage.tsx` shows `REVIEW_STEP_COUNT`; `REVIEW_NO_STEPS` names `1)`.
  Test: rendered.
- [x] Tests updated because they pinned changed behaviour are listed in the log entry.
- [x] Add an entry to `docs/kiro-log.md` for this session.
- [ ] Verify: `npm run typecheck`, `npm test` and `npm run build` pass at the root.

---

## T-W25 Third outside review, 2026-12-02: thirteen findings

**Refs:** US-W1.6, US-W2.2, US-W2.2a, US-W2.4, US-W3.4, US-W3.7, US-W7.7; engine T-15
**Goal:** fix S1 to S13 of the review of 7ef58ca..609ce79. This round fixes rules, not
single cases. The invariant: a run may end in "All steps completed" only if every
confirmed requirement of the current revision was ticked by the user, or came from the
sample scenario of an unchanged fixture, and was visible as ticked on the scenario
screen. And text the app could not read as the author meant must never vanish silently.
Spec text first (`requirements.md`, `design.md`), then code, then tests that fail on the
old code. Each P1 gets a reducer level test and a rendered test that replays the exact
sequence from the review. Tests are in `apps/web/tests/thirdReview.test.ts` and
`thirdReview.test.tsx`.

- [x] S1 (P1): `pruneToggles` runs on `ADVANCE_TO_SCENARIO`, `RUN_REHEARSAL` and
  `REPLAY`; `selectCurrentScenario` lists only confirmed and ticked names; US-W3.7 and
  the import section of the design rewritten. `reducer.ts`, `selectors.ts`.
- [x] S2 (P1): `LOAD_FIXTURE` sets the text only; `ADVANCE_TO_SCENARIO` seeds the
  sample scenario of an exact fixture text once per revision (`seededRevisionIds` in
  `types.ts`); US-W3.4. `reducer.ts`.
- [x] S3 (P1): names trimmed in the extractor, the add form, the rename form and the
  reducer; same trimmed name and kind on one line is one proposal; an untouched rename
  closes the form and dispatches nothing; the reducer returns the state for a rename to
  the same name and kind. `dependencyExtractor.ts`, `ReviewStage.tsx`, `reducer.ts`.
- [x] S4 (P1): a closing fence line ends in spaces and tabs only, in `fences.ts` and
  in the engine parser (T-15); US-1.7 and US-W2.2a; a property over trailing characters
  in both packages.
- [x] S5 (P1): both scanners see a fence that opens after a top level list marker, the
  list item stays a step, the closer may be indented by the marker width plus three.
- [x] S6: `unclosedFenceLine` in `fences.ts`; the note above the step list in
  `ReviewStage.tsx` and `ReviewStage.css`; wording in `copy.ts`; criterion in
  US-W2.2a.
- [x] S7 (P2, regression from T-W24 R5): horizontal white space separators in a
  Required line, including U+00A0 and the other Unicode space separators.
  `dependencyExtractor.ts`.
- [x] S8: a Required line may be indented with spaces or tabs; a Required line after a
  list or quote marker gets a note (`findMarkedRequiredLines`, `REVIEW_MARKED_REQUIRED`);
  US-W2.2 and the README section updated.
- [x] S9 (P2, decided, spec and README only): a Required line that starts a line counts
  inside a multi-line code span; US-W2.2a and one sentence in the README; one test pins
  it. No other code change.
- [x] S10 (P3): `ReportPanel.tsx` gives each action a counter value, ignores older
  answers and invalidates on a view change; US-W7.7.
- [x] S11 (P3): `toggles.ts` builds and prunes in one pass; a test with 4,000 names.
- [x] S12 (P3, spec only): `design.md` (extractor algorithm, toggle paragraphs, Accept
  all) and `tasks.md` (T-W10 row, T-W11 fixture line, T-W6) say what `requirements.md`
  says.
- [x] S13 (P3, spec only): US-W1.6 decides where the step count shows.
- [x] Tests updated because they pinned changed behaviour are listed in the log entry.
- [x] Add an entry to `docs/kiro-log.md` for this session.
- [ ] Verify: `npm run typecheck`, `npm test` and `npm run build` pass at the root.

---

## T-W26 Fourth outside review, 2026-12-02: every Required line is accounted for

**Refs:** US-W1.9, US-W2.2, US-W2.2a, US-W2.2b, US-W3.8; engine T-16
**Goal:** close the family of the review of 609ce79..adb76d7: text that the app does not
read and does not mention, so a requirement goes missing and the run completes. One
rule (US-W2.2b), then the cases behind it. Spec text first (`requirements.md`,
`design.md`), then code, then tests that fail on the old code. Tests are in
`apps/web/tests/fourthReview.test.ts`, `fourthReview.test.tsx` and
`fourthReviewRender.test.tsx`.

- [x] U1, the rule: `extractor/requiredLines.ts` (`requiredLineNotes`) gives every
  Required line of the document either a proposal or exactly one note, with four
  reasons and four wordings in `copy.ts` (`REVIEW_BEFORE_FIRST_STEP_REQUIRED` and
  `REVIEW_FENCED_REQUIRED` are new). `ReviewStage.tsx` builds every note from it: step
  notes on the card, document notes above the step list next to the unclosed fence note,
  also with no step. A property over generated documents and a check that the fixtures
  give no note.
- [x] U2 (P1-1), list item fences: tab stops of four in a marker width, a bound fence
  ends at a line left of the content column, a fence opens on a continuation line, in
  `fences.ts` (and the engine parser, T-16). The three review documents replayed:
  Release is a step and the run blocks on gate. `thirdReview.test.ts`: the S5 and S6
  cases that put an unindented line inside a list item fence now indent it.
- [x] U3 (P1-2), heading indent: `selectRunbookTitle` and the step heading pattern in
  `fences.ts` allow up to three leading spaces (engine side in T-16). The review document
  replayed: two steps and the run blocks on gate.
- [x] U4 (P2-1), white space before Required: the extractor indentation and the marker
  patterns use the horizontal white space class. Both review cases replayed.
- [x] U5 (P2-2), a marked line before the first step: covered by U1, it gets the before
  the first step note and no other. The review document replayed.
- [x] U6 (P3-1): the same line dedupe uses a `Set`; the notes are computed once per
  document and step list with `useMemo` and passed to each card. A test with 4,000 names
  on one Required line, and a rendered test that typing in the add form does not call
  `requiredLineNotes` again.
- [x] U7 (P3-2): `TOGGLE_RESOURCE` and `TOGGLE_ASSUMPTION` change nothing outside the
  scenario stage or for a name and kind that is not confirmed on a reviewed step
  (US-W3.8). Reducer test for the review sequence. Tests that toggled outside the
  scenario stage now advance first; they are listed in the log entry.
- [x] U8 (P3-3 left over): T-W3, T-W5 and T-W17 in this file and the action comment in
  `design.md` say what `requirements.md` says about fixture seeding and Accept all.
- [x] Tests updated because they pinned changed behaviour are listed in the log entry.
- [x] Add an entry to `docs/kiro-log.md` for this session.
- [ ] Verify: `npm run typecheck`, `npm test` and `npm run build` pass at the root.

---

## T-W27 Fifth outside review, 2026-12-02: the reducer holds the invariant itself

**Refs:** US-W1.10, US-W2.2a, US-W2.2b, US-W3.9; engine T-17
**Goal:** close the two sequences of the review of adb76d7..e919b2d that only work by
dispatching straight at the reducer, the fence layout that got the wrong note, and four
small items. One rule for each of the two reducer findings. Spec text first
(`requirements.md`, `design.md`), then code, then tests that fail on the old code.
Tests are in `apps/web/tests/fifthReview.test.ts`, `fifthReview.test.tsx` and
`modelProperty.test.ts`.

- [x] V1 (P1-1): `SessionState.parsedText` keeps the text that was parsed. The review
  screen, its notes, the title, the seed and the history entry read it
  (`selectParsedText`). `RETURN_TO_REVIEW` with a differing editor text does what
  `SUBMIT_IMPORT` does. `ADVANCE_TO_SCENARIO`, `RUN_REHEARSAL` and `REPLAY` change
  nothing while the two texts differ. `types.ts`, `reducer.ts`, `selectors.ts`,
  `ReviewStage.tsx`. US-W1.10. Test: the review sequence through the reducer, and a
  rendered review screen with a different editor text.
- [x] V2 (P1-2): the precondition table in `design.md` and US-W3.9. The reducer
  follows it. A run uses all steps (`selectAllSteps`). `ScenarioStage.tsx` disables
  Run rehearsal until every step is reviewed. Test: the review sequence for
  `RUN_REHEARSAL` and for `REPLAY`, and one test per row of the table.
- [x] V3: `modelProperty.test.ts`, a model based property test over action sequences of
  every type for V1, V2 and the tick rules, with a small separate model function in
  the file.
- [x] V4 (P2-1): `fences.ts` tests the list bound before the closing fence. US-W2.2a.
  The engine side is T-17. Test: the review document, in the fence helper, the notes
  and the run that blocks on `gate`.
- [x] V5 (P3-1): `REVIEW_BEFORE_FIRST_STEP_REQUIRED` in `copy.ts` says to write the
  declaration under the step that needs it with no list or quote marker. US-W2.2b.
  Test: the note text, and following it gives no note.
- [x] V6 (P3-2): `REVIEW_UNCLOSED_FENCE` in `copy.ts` speaks of the lines after the
  opening line. US-W2.2a. Test: the note text, and the opening line as a step.
- [x] V7 (P3-3, web side): the heading with an empty title is not a step, so the
  Required line after it gets the before the first step note. Engine side is T-17.
  Test: the review document through the notes.
- [x] V8 (P3-4, spec only): the extractor algorithm in `design.md` (step 2 and step 7)
  uses the horizontal white space class of US-W2.2. No code change.
- [x] Tests updated because they pinned changed behaviour are listed in the log entry.
- [x] Add an entry to `docs/kiro-log.md` for this session.
- [ ] Verify: `npm run typecheck`, `npm test` and `npm run build` pass at the root.

---

## T-W28 Sixth outside review, 2026-12-02: the state cannot drift, and every button works

**Refs:** US-W1.10, US-W1.11, US-W1.12, US-W2.4, US-W3.9; engine T-18
**Goal:** close the findings of the review of e919b2d..fed52c5. Spec text first
(`requirements.md`, `design.md`), then code, then tests that fail on the old code. Tests
are in `apps/web/tests/sixthReview.test.ts`, `sixthReview.test.tsx` and
`modelProperty.test.ts`.

- [x] W1 (P1-1): `SessionState.parsedText` is `string | null` and required.
  `selectHasParse` is true only when `parsed` is set and `parsedText` is a string;
  `selectParsedText` never falls back to `rawText`. A state with a parse and no parsed
  text is treated as not parsed. `types.ts`, `selectors.ts`, `reducer.ts`,
  `eligibility.ts`. Test: the review sequence from a hand built state of the old shape.
- [x] W2 (P2-3, P2-1): `SET_RAW_TEXT` and `LOAD_FIXTURE` only on the import stage.
  `RETURN_TO_REVIEW` parses a text that is not blank when there is no parse or it
  differs from the parsed text. One eligibility function per action in
  `session/eligibility.ts`, used by the reducer and by `ImportStage.tsx`,
  `ReviewStage.tsx`, `ScenarioStage.tsx`, `RehearsalStage.tsx` and `DeadStepStage.tsx`.
  Test: the two review sequences, and every button on every stage against the reducer.
- [x] W3 (P2-2): `normalizeLineEndings` in `reducer.ts` and the split in
  `requiredLines.ts` turn U+2028 and U+2029 into a line feed. Engine side in T-18. Test:
  the three review documents through the reducer.
- [x] W4 (P3-1): a dependency action that is refused, for a step id that does not exist
  or a dependency that is not there, returns the same state object. Test: the review
  sequence and each action on an absent step.
- [x] W5 (P3-2): `ACCEPT_DEPENDENCY` needs an open proposal with that name and kind on
  that step. `ADD_DEPENDENCY` refuses an empty trimmed name. Test: the review sequence.
- [x] W6 (P3-3): a list item with an empty trimmed title is not a step. Engine side in
  T-18. Test: the review document through the notes and the run.
- [x] W7 (P3-4): the model in `modelProperty.test.ts` flags a tick that comes from a
  toggle that was not eligible in the state before the action, and a run made while the
  editor text was not the parsed text. The test that expected the checker to accept a
  tick with no confirmed dependency is removed.
- [x] W8 (P3-5, P3-2 left over): the copy table in `design.md` and T-W3 in this file say
  what the code does about the two notes, the steps of a run, the text in history and the
  review on return.
- [x] Tests updated because they pinned changed behaviour are listed in the log entry.
- [x] Add an entry to `docs/kiro-log.md` for this session.
- [ ] Verify: `npm run typecheck`, `npm test` and `npm run build` pass at the root.

---

## Completion checklist

All tasks done when:

- [ ] `npm test` exits 0 with no skipped tests across all workspaces.
- [ ] `npm run build` exits 0.
- [ ] `npm run typecheck` exits 0.
- [ ] All five fast-check web properties (PW-1 through PW-5) pass.
- [ ] Contrast test (`contrast.test.ts`) passes for every palette pair.
- [ ] The `apps/web/dist/` build references only relative asset paths.
- [ ] Every accessibility criterion in US-W9 is covered by at least one test.
- [ ] The lantern renders on exactly one element at every stage (T-W13 / T-W15).
- [ ] Automated smoke test T-W17 passes.
- [ ] `docs/kiro-log.md` has an entry for this session.
