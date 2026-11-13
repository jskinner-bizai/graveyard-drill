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
- [x] On `SUBMIT_IMPORT`: call `parseRunbook(state.rawText)` from the engine; set
  `parsed`; call `extractDependencies` for each step to build `reviewedSteps` with
  `reviewed: false`, `confirmed: []`, and `proposals` from the extractor; advance
  `stage` to `"review"`. Merge existing `scenarioResources` and
  `scenarioAssumptions`: keep existing names, add new names as `false`, drop names
  no longer present.
- [x] On `ACCEPT_ALL_PROPOSALS`: for every `ReviewedStep`, move all proposals into
  `confirmed` (as `Dependency` objects) and set `reviewed: true`. Advance stage to
  `"review"` (stays in review; user can still inspect before running).
- [x] On `RUN_REHEARSAL` and on `REPLAY`: call `runRehearsal` with
  `selectCurrentSteps(state)`, `selectCurrentScenario(state)`, and
  `state.parsed.revisionId`; build a new `HistoryEntry` with
  `runNumber: state.history.length + 1`, `rawText: state.rawText`,
  `revisionId: state.parsed.revisionId`, `steps`, `scenario`, `trace`, `meta`;
  append the entry to `history`; set `viewingRun: null`; advance `stage` to
  `"rehearsal"` or `"dead-step"` depending on `trace.outcome`.
- [x] On `SELECT_HISTORY_ENTRY`: set `viewingRun` to the given `runNumber`.
- [x] On `RETURN_TO_IMPORT`: set `stage: "import"`, keep `rawText`, `history`,
  `scenarioResources`, and `scenarioAssumptions` intact.
- [x] On `RETURN_TO_REVIEW`: set `stage: "review"`, keep `reviewedSteps`,
  `history`, `scenarioResources`, and `scenarioAssumptions` intact.
- [x] Do NOT deduplicate history entries by revision id. Every call to `RUN_REHEARSAL`
  or `REPLAY` appends a new entry.
- [x] Verify: `npm run typecheck -w apps/web` exits 0.

---

## T-W4 Selectors (`session/selectors.ts`)

**Refs:** design `Selectors` section, US-W8.5
**Goal:** implement the pure derived-data selectors.

- [x] Create `apps/web/src/session/selectors.ts`.
- [x] Implement all selectors listed in `design.md` as named exports.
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
- [x] Test `SUBMIT_IMPORT`: verify `stage` advances to `"review"`, `parsed` is
  non-null, `reviewedSteps` length matches `parsed.steps.length`, each `reviewedStep`
  has a `proposals` array.
- [x] Test `ACCEPT_ALL_PROPOSALS`: verify every step becomes `reviewed: true` and
  every proposal is in `confirmed`.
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
- [x] Implement `extractDependencies(step: ParsedStep): ProposedDependency[]` exactly
  as specified in `design.md`. Import `ParsedStep` and `DependencyKind` from
  `@graveyard-drill/engine`.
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
- [x] PW-4 (report equality): `generateReport(trace, meta)` returns the same string
  on two calls with the same arguments.
- [x] PW-5 (lantern uniqueness): for each `Stage` value with a matching
  `SessionState`, `selectLanternTarget` returns a non-empty, non-null string.
  (Full DOM assertion of exactly-one is deferred to the integration test in T-W13.)
- [x] Verify: `npm test -w apps/web` exits 0.

---

## T-W9 Import stage (`stages/ImportStage.tsx`)

**Refs:** US-W1.1, US-W1.2, US-W1.3, US-W1.4, US-W1.5, US-W1.6, US-W1.7, US-W10.6
**Goal:** implement the first stage component.

- [ ] Create `apps/web/src/stages/ImportStage.tsx`.
- [ ] Props: `dispatch: (a: Action) => void; state: SessionState`.
- [ ] Render the heading, text area, and three buttons using the copy strings from
  `design.md`: `IMPORT_HEADING`, `IMPORT_EMPTY_STATE` (shown when text is empty),
  `IMPORT_BTN_SUBMIT`, `IMPORT_BTN_CACHE`, `IMPORT_BTN_DB`.
- [ ] Import the two fixture raw strings via `?raw` Vite suffix from the correct
  relative path `../../../fixtures/cache-flush-drill.md?raw` and
  `../../../fixtures/db-failover-drill.md?raw`. Clicking a fixture button dispatches
  `SET_RAW_TEXT` with the fixture text. No network request.
- [ ] Show `IMPORT_REVISION` and `IMPORT_STEP_COUNT` when `state.parsed` is non-null
  and the stage is still `"import"`.
- [ ] The text area has `aria-label` matching `IMPORT_TEXTAREA_LABEL`.
- [ ] "Review steps" button (id `submit-import`) dispatches `SUBMIT_IMPORT`; it is
  disabled when the text area is empty.
- [ ] Create `apps/web/tests/ImportStage.test.tsx` using `@testing-library/react`:
  - Renders the text area and both fixture buttons.
  - Clicking "Load cache-flush-drill" populates the text area with the fixture text.
  - Clicking "Review steps" dispatches `SUBMIT_IMPORT` (spy on dispatch).
  - "Review steps" is disabled when the text area is empty.
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W10 Review stage (`stages/ReviewStage.tsx`)

**Refs:** US-W2.1, US-W2.2, US-W2.3, US-W2.4, US-W2.5, US-W2.6, US-W2.7, US-W2.8, US-W2.9
**Goal:** implement the dependency review component.

- [ ] Create `apps/web/src/stages/ReviewStage.tsx`.
- [ ] Props: `dispatch: (a: Action) => void; state: SessionState`.
- [ ] Show the unreviewed step count using `REVIEW_WAITING_COUNT` copy.
- [ ] Render an "Accept all proposed" button (id `accept-all-proposals`) that
  dispatches `ACCEPT_ALL_PROPOSALS`. This button is the lantern target when any
  step is unreviewed.
- [ ] For each `ReviewedStep` in `state.reviewedSteps`, render:
  - The step label using `REVIEW_STEP_LABEL` copy.
  - Each proposed dependency (from `step.proposals`) with Accept / Remove buttons.
  - Each confirmed dependency with a Remove button and an inline Rename form (not a
    modal dialog).
  - An "Add dependency" inline form (name input + kind selector, not a modal dialog).
  - A "Mark reviewed" button; once clicked the step shows `REVIEW_CONFIRMED`.
- [ ] "Start scenario" button (id `advance-to-scenario`) dispatches
  `ADVANCE_TO_SCENARIO` and is disabled until `selectAllReviewed(state)` is true.
- [ ] Unreviewed steps show `REVIEW_UNREVIEWED` text.
- [ ] Create `apps/web/tests/ReviewStage.test.tsx`:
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

- [ ] Create `apps/web/src/stages/ScenarioStage.tsx`.
- [ ] Props: `dispatch: (a: Action) => void; state: SessionState`.
- [ ] Derive resource and assumption names via `selectDependencyNames(state)`.
- [ ] Render two checkbox groups, one for resources and one for assumptions, using the
  `SCENARIO_RESOURCES_HEADING` and `SCENARIO_ASSUMPTIONS_HEADING` copy strings.
  Checkbox states are sourced from `state.scenarioResources` and
  `state.scenarioAssumptions`.
- [ ] Render a text field for the scenario name, using `SCENARIO_NAME_LABEL`.
- [ ] "Run rehearsal" button (id `run-rehearsal`) dispatches `RUN_REHEARSAL` and is
  enabled whenever there is at least one reviewed step.
- [ ] When a fixture was loaded (`state.rawText` matches a fixture), pre-populate
  toggles and name from the corresponding sample scenario constant.
- [ ] Create `apps/web/tests/ScenarioStage.test.tsx`:
  - All dependency names from reviewed steps appear as checkboxes.
  - Toggling a resource checkbox dispatches `TOGGLE_RESOURCE`.
  - "Run rehearsal" is enabled when there is at least one reviewed step.
  - Pre-population works for cache-flush-drill fixture.
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W12 Rehearsal stage and dead-step stage

**Refs:** US-W4.1 through US-W5.8, US-W6.3, US-W7.4, US-W7.5
**Goal:** implement the trace view and the dead-step panel.

- [ ] Create `apps/web/src/stages/RehearsalStage.tsx`.
  - Props: `dispatch: (a: Action) => void; state: SessionState`.
  - Render the trace heading and outcome message using `REHEARSAL_HEADING`,
    `REHEARSAL_COMPLETED` or `REHEARSAL_BLOCKED` copy.
  - Render `<TraceList>` with the current trace entries. Steps after the blocked step
    are shown as "Not reached" (not "ghost").
  - Render `<Legend>`.
  - Show `REHEARSAL_DISCLAIMER` always, near the outcome.
  - Show `<ReportPanel>` when a trace exists.
  - Inject the outcome announcement text into the live region via state update when
    the stage mounts.
  - Show a "Replay" button (id `replay-rehearsal`) that dispatches `REPLAY`.
  - Show `REHEARSAL_HISTORY_HEADING` and a list of prior runs from
    `selectHistory(state)` using `HISTORY_ENTRY` copy. Clicking a prior run
    dispatches `SELECT_HISTORY_ENTRY` with the run number.
  - When `state.viewingRun` is non-null, display the selected `HistoryEntry`'s own
    `rawText` and trace data, not the current state's text.
- [ ] Create `apps/web/src/stages/DeadStepStage.tsx`.
  - Props: `dispatch: (a: Action) => void; state: SessionState`.
  - Render `DEAD_HEADING`.
  - Render the blocked step details using `DEAD_STEP_DETAIL` copy.
  - Render `<LineGutter>` with the source passage highlighted for
    `blockedAt.sourceLines`. Use the viewed entry's `rawText` if `viewingRun` is set.
  - Render `<GhostNode>` for each missing dependency using `DEAD_MISSING_HEADING`.
    Each ghost node shows the dependency name and kind in text.
  - Render "Edit runbook" button (id `edit-runbook`, dispatches `RETURN_TO_IMPORT`)
    and "Edit dependencies" button (dispatches `RETURN_TO_REVIEW`).
  - Render "Replay" button (id `replay-dead-step`) that dispatches `REPLAY`.
  - Render `<ReportPanel>`.
- [ ] Create `apps/web/tests/RehearsalStage.test.tsx`:
  - Completed trace renders `REHEARSAL_COMPLETED` text.
  - Blocked trace renders `REHEARSAL_BLOCKED` text.
  - Live region element is present in the DOM.
  - Disclaimer text `REHEARSAL_DISCLAIMER` is visible.
  - "Replay" button is present.
  - History entries are shown with run numbers.
- [ ] Create `apps/web/tests/DeadStepStage.test.tsx`:
  - Blocked step title is rendered.
  - Each missing dependency name appears.
  - "Edit runbook" button is present and dispatches `RETURN_TO_IMPORT`.
  - "Edit dependencies" button is present and dispatches `RETURN_TO_REVIEW`.
  - "Replay" button is present and dispatches `REPLAY`.
  - Steps after the dead step show "Not reached", not "ghost".
- [ ] Create `apps/web/tests/report.test.ts`:
  - For a given `Trace` and `ReportMetadata`, `generateReport(trace, meta)` equals
    the string the ReportPanel would pass to the Blob constructor.
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W13 App shell, stage router, history stage

**Refs:** US-W6.3, US-W6.4, US-W6.5, US-W6.6, US-W8.1 through US-W8.5
**Goal:** wire all stages into `App.tsx` and implement the history view and the lantern.

- [ ] Update `apps/web/src/App.tsx`:
  - Use `React.useReducer(reduce, initialState)` to hold `SessionState`.
  - Switch on `state.stage` to render the appropriate stage component.
  - Render the `<SceneHeader>` SVG scene at the top of the page.
  - Render a persistent top bar showing the product name "Graveyard Drill" and the
    current revision id when `state.parsed` is non-null.
  - Render a skip-to-main-content link as the very first focusable element.
  - Render the WAI-ARIA live region as a visually hidden `<div role="status"
    aria-live="polite" aria-atomic="true">` near the top of the DOM tree.
  - Manage the live region text in state and pass a setter to stage components that
    need to announce outcomes.
- [ ] Create `apps/web/src/stages/HistoryStage.tsx` (optional dedicated view; the
  history list may also live inside `RehearsalStage`). If a dedicated stage is used,
  it must render all entries using `HISTORY_ENTRY` copy and label the current run
  with `HISTORY_CURRENT` and older ones with `HISTORY_OLDER`.
- [ ] Ensure `selectLanternTarget(state)` is used in `App.tsx` to pass the target id
  to whichever component renders the `<LanternBadge>`. Only one `<LanternBadge>` is
  rendered at a time.
- [ ] Create `apps/web/tests/lantern.test.ts`:
  - For each `Stage` value, construct the minimal `SessionState` for that stage and
    assert `selectLanternTarget` returns a non-empty string.
  - Render `<App>` from the initial state and assert exactly one element carries
    `data-lantern="true"`.
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W14 CSS tokens and base styles

**Refs:** US-W9.2, US-W9.5, US-W9.6, US-W9.7, design palette + type scale + spacing
**Goal:** populate `tokens.css`, `global.css`, and `reduced-motion.css` with the
concrete values from `design.md`.

- [ ] Populate `apps/web/src/styles/tokens.css` with every CSS custom property from
  the palette, type scale, and spacing scale in `design.md`. No values may differ
  from those listed in the spec. Add a comment referencing `tokens.ts` as the
  palette source of truth.
- [ ] Populate `apps/web/src/styles/global.css` with:
  - A CSS reset (margin 0, box-sizing border-box).
  - `font-family: var(--font-ui)` on `body`.
  - `color: var(--color-text-primary)` and `background: var(--color-bg)` on `body`.
  - Font-family overrides: headings use `var(--font-heading)`, runbook text and
    code uses `var(--font-mono)`.
  - Minimum font size: no element should use a font size below 13px (use
    `var(--text-sm)` as the floor for all text).
  - The layout shell: single-column, max-width 860px, centered, horizontal padding
    responsive as described in `design.md`.
  - Focus ring: `:focus-visible { outline: 2px solid var(--color-lantern);
    outline-offset: 2px; }`.
- [ ] Populate `apps/web/src/styles/reduced-motion.css` with:
  `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }`
- [ ] Verify: `npm run build -w apps/web` exits 0 (CSS is imported and bundled).

---

## T-W15 Visual components (`components/`)

**Refs:** design component specifications (StepMarker, ThreadLine, GhostNode,
LanternBadge, Legend, LineGutter, TraceList, ReportPanel, SceneHeader)
**Goal:** implement each visual component with its full state set.

- [ ] Create `apps/web/src/components/SceneHeader.tsx` with the full inline SVG
  scene: moon, fence silhouette, headstone silhouettes, fog layer, product name, and
  tagline. The SVG is `aria-hidden="true"` and `focusable="false"`. The product name
  and tagline are also rendered as accessible text in a sibling `<header>` element.
  Fog layer animation respects `prefers-reduced-motion`.
- [ ] Create `apps/web/src/components/StepMarker.tsx` with the five states (default,
  completed, blocked with crack SVG, not-reached, current). "Not reached" replaces
  the old "ghost" step state. All state differences are carried by both CSS class and
  aria-label text.
- [ ] Create `apps/web/src/components/ThreadLine.tsx` with the four states (pending,
  satisfied, broken, dashed-dim). The broken state uses inline SVG with two `<path>`
  segments, frayed forks, and a `<title>` "Blocked transition". Reduced-motion
  removes dasharray animation.
- [ ] Create `apps/web/src/components/GhostNode.tsx` with the `ghost-drift` animation
  and the visually hidden prefix span. Each ghost node shows the dependency name and
  its kind in text.
- [ ] Create `apps/web/src/components/LanternBadge.tsx` with the inline SVG lantern
  (body, bail, glow circle as specified in `design.md`) and the visually hidden
  "Next action" span. Renders `data-lantern="true"` on its root element.
- [ ] Create `apps/web/src/components/Legend.tsx` with four items as a `role="list"`.
- [ ] Create `apps/web/src/components/LineGutter.tsx` rendering line numbers in
  `--font-mono --text-sm --color-text-secondary` and highlighted ranges using a
  `<mark>` or equivalent with `aria-label`. When viewing a historical run, source
  lines are taken from the entry's `rawText`, not the current state's text.
- [ ] Create `apps/web/src/components/TraceList.tsx` rendering an `<ol>` of
  `TraceEntry` items with label badges using `data-label` attributes styled by CSS.
  Steps after the blocked step are shown with the visible text "Not reached" and
  reduced opacity.
- [ ] Create `apps/web/src/components/ReportPanel.tsx` implementing the export and
  copy actions. The export action constructs a `Blob` with MIME type `text/plain`,
  creates an anchor element, sets `download` to a name derived from scenario and
  revision id, clicks it, and revokes the object URL. The copy action uses
  `navigator.clipboard.writeText`. The status `<p>` has `role="status"` and
  `aria-live="polite"`.
- [ ] Add CSS for each component, either as a CSS module or as a `<style>` element
  adjacent to the component. Use only the tokens from `tokens.css`.
- [ ] Verify: `npm run build -w apps/web` exits 0.

---

## T-W16 Accessibility pass

**Refs:** US-W9.1, US-W9.2, US-W9.3, US-W9.4, US-W9.5, US-W9.6, US-W9.7, US-W9.8
**Goal:** audit and fix every accessibility criterion stated in requirements and design.

- [ ] Confirm the skip-to-main-content link is the first tab stop and links to the
  main content region.
- [ ] Confirm focus is moved programmatically to the stage heading or first
  interactive element on each stage transition.
- [ ] Confirm all custom interactive elements carry the correct `role`, `aria-label`,
  `aria-expanded`, and `aria-pressed` attributes where applicable.
- [ ] Confirm there are no modal dialogs. Rename and add-dependency use inline forms.
- [ ] Confirm the live region `<div role="status" aria-live="polite" aria-atomic="true">`
  is present in the DOM from initial render (not conditionally mounted).
- [ ] Confirm all four trace labels are communicated by text, not by colour alone.
- [ ] Confirm `GhostNode` renders "Missing dependency:" as visually hidden text.
- [ ] Confirm `ThreadLine` broken state includes a `<title>` "Blocked transition".
- [ ] Confirm `StepMarker` blocked state appends "(blocked)" to the aria-label.
- [ ] Confirm `StepMarker` not-reached state uses the visible text "Not reached" (not
  "ghost").
- [ ] Confirm `LineGutter` highlighted range has an `aria-label` including line
  numbers.
- [ ] Confirm lantern aria-label reads "Next action" (not "Next step").
- [ ] Add or update tests in `RehearsalStage.test.tsx` and `DeadStepStage.test.tsx`
  to query by role and aria-label (not by CSS class) for every component that carries
  accessible state.
- [ ] Confirm `prefers-reduced-motion` media query removes the `ghost-drift` animation
  by checking the `reduced-motion.css` rule covers the keyframe.
- [ ] Verify: `npm test -w apps/web` exits 0.

---

## T-W17 Automated smoke test (`tests/smoke.test.ts`)

**Refs:** US-W1 through US-W6, US-W7
**Goal:** a jsdom test that drives the full rehearsal loop on the cache-flush fixture
and asserts history correctness.

- [ ] Create `apps/web/tests/smoke.test.ts` using Vitest + jsdom +
  `@testing-library/react`.
- [ ] The test drives the following sequence entirely via dispatched actions (no DOM
  interaction required; test the reducer directly or via a minimal React wrapper):
  1. Load the cache-flush-drill fixture text (`SET_RAW_TEXT`, `SUBMIT_IMPORT`).
  2. Accept all proposals (`ACCEPT_ALL_PROPOSALS`).
  3. Run the sample scenario (`RUN_REHEARSAL` with `CACHE_FLUSH_SCENARIO`).
  4. Assert the stage is `"dead-step"`, the blocked step title contains "flush
     permission", the `blockedAt.sourceLines` are non-null, and
     `blockedAt.missingDependencies` contains `cache-flush-permission`.
  5. Assert `state.history` has exactly one entry with `runNumber: 1`.
  6. Edit the document text to add `cache-flush-permission` to the available
     resources section. Dispatch `SET_RAW_TEXT` with the modified text, then
     `SUBMIT_IMPORT`.
  7. Run rehearsal again (`RUN_REHEARSAL`).
  8. Assert the stage is `"rehearsal"`, `currentTrace.outcome` is `"completed"`.
  9. Assert `state.history` has exactly two entries.
  10. Assert `state.history[0].revisionId !== state.history[1].revisionId` (the
      document change produced a new revision id).
  11. Assert export: `generateReport(state.history[1].trace, state.history[1].meta)`
      contains the disclaimer and contains no claim that production is safe.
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
