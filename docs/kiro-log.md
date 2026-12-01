# Kiro Activity Log

---

## 2026-11-12

**Surface:** Kiro CLI chat (session via `kiro-cli chat`), model Auto / v3 engine.

**Spec session**

Prompt summary: User asked Kiro to write a spec for the rehearsal engine: a pure
TypeScript library (`packages/engine`) that parses Markdown runbooks, runs deterministic
rehearsals with four trace labels (Observed, Assumed, Simulated, Unresolved), exposes
the blocked step and missing dependency, and exports a plain-text report.

Files written or modified:
- `.kiro/specs/rehearsal-engine/requirements.md`: 6 user stories, 29 EARS acceptance criteria
- `.kiro/specs/rehearsal-engine/design.md`: module layout, all types, algorithm pseudocode, 10 correctness properties
- `.kiro/specs/rehearsal-engine/tasks.md`: 9 implementation tasks (T-1 through T-9) with checkbox sub-steps

Verified: spec documents are consistent; all requirements trace to at least one task.

---

**Implementation session**

Prompt summary: User asked Kiro to implement T-1 through T-9 exactly as specified,
write every source file, every test file (including all ten fast-check properties),
and both fixtures; tick checkbox sub-steps for files actually written; leave Verify
sub-steps unticked; write this log entry.

Files written:

Workspace configuration:
- `package.json`: root npm workspaces config (packages/*, apps/*); scripts: test, build, typecheck
- `tsconfig.base.json`: root TypeScript base config, strict mode, ES2022 target

Engine package scaffold (T-1):
- `packages/engine/package.json`: name @graveyard-drill/engine, type module, dev deps: typescript 5.7.3, vitest 2.1.9, fast-check 3.23.2
- `packages/engine/tsconfig.json`: extends root base, bundler moduleResolution, includes src and tests
- `packages/engine/vitest.config.ts`: vitest config with @graveyard-drill/engine alias
- `packages/engine/src/index.ts`: barrel export (initially empty, populated through T-2 to T-6)

Engine types (T-2):
- `packages/engine/src/model.ts`: all shared types: SourceRange, DependencyKind, Dependency, ParsedStep, Step, ParsedRunbook, Scenario, TraceLabel, TraceEntry, BlockedAt, TraceOutcome, Trace, ReportMetadata

Hash utility (T-3):
- `packages/engine/src/hash.ts`: computeRevisionId (async SHA-256, first 16 bytes) and computeRevisionIdSync (dual djb2)
- `packages/engine/tests/hash.test.ts`: same-text stability, empty string, 20+ distinct-text pairs for both variants

Markdown parser (T-4):
- `packages/engine/src/parser.ts`: parseRunbook: ATX headings (## ###) and top-level list items as step boundaries; stable ids; inert code fences
- `packages/engine/tests/parser.test.ts`: single heading, multiple headings, ordered list, mixed, revisionId stability/sensitivity, code fences

Rehearsal engine (T-5):
- `packages/engine/src/rehearsal.ts`: runRehearsal: sequential step walker; Observed/Assumed/Simulated/Unresolved labels; stops at first missing dependency; pure, no mutations
- `packages/engine/tests/rehearsal.test.ts`: empty list, all satisfied, resource dep, assumption dep, first blocks, middle blocks, multiple missing, revisionId passthrough, determinism, no mutation

Report generator (T-6):
- `packages/engine/src/report.ts`: generateReport: padded label columns, Blocked section with source lines and missing deps, Outcome section, disclaimer on every call
- `packages/engine/tests/report.test.ts`: completed trace, blocked trace, label prefixes, purity, no production-safety claim

Property-based tests (T-7):
- `packages/engine/tests/properties.test.ts`: all ten fc.property tests: P-1 determinism, P-2 revision binding, P-3 no simulated without satisfied deps, P-4 blocked iff blockedAt non-null, P-5 prefix preservation, P-6 revisionId stability, P-7 revisionId sensitivity, P-8 step id equals step-startLine, P-9 completed has no Unresolved, P-10 report purity. 100 runs each.

Fixtures (T-8):
- `fixtures/db-failover-drill.md`: fictional 6-step database failover runbook; 3 resource deps, 2 assumption deps; fictional hostnames (graveyarddb.internal etc.)
- `fixtures/cache-flush-drill.md`: fictional 4-step cache flush runbook; step 3 requires cache-flush-permission absent from sample scenario, demonstrating a blocked rehearsal

API validation (T-9):
- `packages/engine/tests/api.test.ts`: type-level smoke test importing exclusively from @graveyard-drill/engine; constructs Trace, Scenario, ParsedRunbook; exercises all exported functions and verifies all exported type names compile

Not run (environment constraint): shell commands unavailable in this session.
Verify sub-steps in tasks.md left unticked for user to run after npm install.

---

## 2026-11-12 (second entry)

**Surface:** Kiro CLI chat, model Auto.

**Prompt summary:** User ran the full test suite on their machine and reported one
failure. Asked Kiro to fix the failing test, tick the Verify sub-steps that the run
proved, and append this log entry.

**Test run result:**

54 passed, 1 failed. All ten fast-check properties passed.

Failing test: `packages/engine/tests/report.test.ts`: "report never claims passing
rehearsal means production is safe".

**Root cause:**

The test asserted `expect(report.toLowerCase()).not.toContain("production is safe")`,
but the disclaimer in `report.ts` reads: "A passing rehearsal does not mean production
is safe." That phrase contains the substring "production is safe", so the assertion
fired even though the disclaimer is a negation, not a positive safety claim. The test
was wrong; the disclaimer text was correct.

**Fix applied:**

`packages/engine/tests/report.test.ts`: replaced the broken assertion with a set of
checks that correctly enforce US-6.6:

- Verifies that every occurrence of "production is safe" in the report is immediately
  preceded by "does not mean" (allowing the required disclaimer phrase and rejecting
  any positive safety claim).
- Adds explicit checks that positive claim patterns ("safe to run in production",
  "production-ready", "production is verified", "safe for production") are absent.
- Retains the existing assertion that "simulation only" appears.

No change to `report.ts` or `design.md`. The disclaimer wording already matched the
requirement and design exactly.

**tasks.md changes:**

Ticked Verify sub-steps whose outcomes were confirmed by the user's run:

- T-1: `npm run build` exits 0: ticked.
- T-2: `tsc --noEmit` exits 0: ticked.
- T-3: `npm test` passes (hash.test.ts): ticked.
- T-4: `npm test` passes (parser.test.ts): ticked.
- T-5: `npm test` passes (rehearsal.test.ts): ticked.
- T-6: `npm test` passes (report.test.ts): left unticked; needs rerun after fix.
- T-7: `npm test` passes, all ten properties (properties.test.ts): ticked.
- T-8: `npm test` passes, nothing broke (fixtures): ticked.
- T-9 and completion checklist items: left unticked; depend on a fully green test run.

**Files changed:**

- `packages/engine/tests/report.test.ts`: fixed the failing test assertion
- `.kiro/specs/rehearsal-engine/tasks.md`: ticked verified sub-steps
- `docs/kiro-log.md`: this entry

**Verified:** no shell commands run in this session; changes are static file edits only.

---

## 2026-11-13

**Surface:** Kiro CLI chat, model Auto.

**Prompt summary:** User asked Kiro to read all steering files, the rehearsal-engine
spec, and the full engine source, then write a new spec for the web-rehearsal feature
covering the complete browser-based rehearsal loop in `apps/web`. Spec only; no
application code written.

**Files written:**

- `.kiro/specs/web-rehearsal/requirements.md`: 10 user stories (US-W1 through
  US-W10), 54 EARS acceptance criteria. Covers: import, step review, scenario
  definition, rehearsal trace view, dead-step view, correct-and-replay, report export,
  lantern guidance, accessibility, and build/workspace integration.

- `.kiro/specs/web-rehearsal/design.md`: full design document covering: directory
  layout, `SessionState` type and action union, pure reducer contract, selectors,
  dependency extractor algorithm (`Required:` line format matching the fixtures), app
  flow diagram, visual design (palette with hex values and contrast ratios, type scale,
  spacing scale, component specs for StepMarker, ThreadLine, GhostNode, LanternBadge,
  Legend, LineGutter, TraceList, ReportPanel), all interface copy strings, live-region
  announcement strings, fixture sample scenarios (CACHE_FLUSH_SCENARIO and
  DB_FAILOVER_SCENARIO), five fast-check property invariants (PW-1 through PW-5),
  accessibility implementation notes, and Vite build configuration.

- `.kiro/specs/web-rehearsal/tasks.md`: 17 tasks (T-W1 through T-W17) ordered
  pure-modules first, then components, visual layer, accessibility, manual smoke test,
  and final build validation. Each task has checkbox sub-steps, requirement refs, and
  a Verify sub-step. All checkboxes left unticked.

- `docs/kiro-log.md`: this entry.

**Engine files read (not modified):** `packages/engine/src/index.ts`, `model.ts`,
`parser.ts`, `rehearsal.ts`, `report.ts`, `hash.ts`; `fixtures/cache-flush-drill.md`,
`fixtures/db-failover-drill.md`; `.kiro/specs/rehearsal-engine/requirements.md`,
`design.md`, `tasks.md`.

**No application code written. No shell commands run.**

---

## 2026-11-13 (second entry)

**Surface:** Kiro CLI chat, model Auto.

**Prompt summary:** User reviewed the web-rehearsal spec and provided 16 findings.
Kiro revised requirements.md, design.md and tasks.md in place to fix all 16. No
application code written.

**Findings fixed:**

1. Em dashes removed from all three spec files and from this log entry. Replaced with
   colons, commas, periods or parentheses as appropriate. HISTORY_ENTRY copy no longer
   uses double-hyphen separators; it uses commas.

2. History is now an append-only list of HistoryEntry objects. Each entry has a
   runNumber (1-based). SELECT_HISTORY_ENTRY takes a runNumber. SessionState gains
   viewingRun: number | null. HistoryEntry stores rawText, revisionId, steps,
   scenario, trace and meta. US-W6 rewritten: editing only dependencies or the
   scenario keeps the revision id but still appends a new run. A historical run shows
   its own rawText and source passage.

3. PW-3 restated: for every HistoryEntry, entry.trace.revisionId equals
   entry.revisionId and equals parseRunbook(entry.rawText).revisionId. PW-2
   restated over the whole list: for any action, every earlier entry is deeply equal
   after the action and the list never shrinks.

4. Scenario toggle maps persist through RETURN_TO_IMPORT, RETURN_TO_REVIEW and a new
   SUBMIT_IMPORT. New names start false. REPLAY action added. Replay button added to
   rehearsal and dead-step views.

5. ReviewedStep gains a proposals array. ACCEPT_ALL_PROPOSALS action added. "Accept
   all proposed" button added to review stage. Start scenario is disabled until all
   steps are reviewed. Review stage shows unreviewed count. Unreviewed steps are no
   longer silently excluded.

6. lanternTarget removed from SessionState. Derived only through selectLanternTarget.
   Lantern target table added to design.md covering every stage and sub-state.
   Accessible label changed from "Next step" to "Next action".

7. Ghost now means only: a missing dependency. Steps after the dead step are "not
   reached": dimmed, labelled "Not reached". The blocked headstone uses a cracked SVG
   with visible text "Blocked here." GhostNode is not used for unreached steps.

8. Modal dialogs removed. Rename and add-dependency are inline forms. Focus-trap notes
   removed.

9. Contrast ratios replaced with WCAG-formula values supplied by the user. text-dim
   lightened from #566677 to #6e8296. Line numbers and small text use text-secondary.
   Headstone text restricted to text-primary or lantern. Thread graphic on raised or
   headstone surfaces noted as failing 3:1. tokens.ts PALETTE_PAIRS table and
   contrast.test.ts added as T-W7.

10. Three system font stacks defined: --font-heading (serif stack), --font-ui
    (system-ui), --font-mono (monospace). Minimum text size 13px. No web fonts. The
    old single combined stack removed.

11. Scene specification added: SceneHeader SVG (moon, fence, headstone silhouettes,
    product name, tagline), fog layer CSS animation with reduced-motion off switch,
    and the full rehearsal path (vertical graveyard layout with headstone SVG shapes,
    thread segment states, lantern SVG dimensions).

12. Key copy strings rewritten: IMPORT_HEADING, IMPORT_EMPTY_STATE, DEAD_HEADING,
    DEAD_STEP_DETAIL, REHEARSAL_COMPLETED, REHEARSAL_REPLAY_PASS. Voice: plain and
    dry. No exclamation marks.

13. Fixture import path corrected to ../../../fixtures/ (three levels up from
    apps/web/src). vite-env.d.ts with vite/client reference added. server.fs.allow
    set to ["../.."].

14. Note added in design.md and in T-W1 scaffold task that all web code must compile
    under exactOptionalPropertyTypes, noUncheckedIndexedAccess and
    noPropertyAccessFromIndexSignature.

15. Duplicate test file removed (was listed under src/extractor). Vitest config
    aliases @graveyard-drill/engine to engine source, uses jsdom environment. Exact
    dev-dependency versions listed in T-W1: vite 6, @vitejs/plugin-react 4, react and
    react-dom 18.3, vitest 2.1.9, fast-check 3.23.2, jsdom 25,
    @testing-library/react 16, @testing-library/user-event 14,
    @testing-library/jest-dom 6, typescript 5.7.3, @types/react and @types/react-dom
    18.3.

16. Manual smoke test replaced with automated jsdom test T-W17. The test drives the
    full loop on the cache-flush fixture (load, accept all, run, assert dead step with
    lines and missing dep, edit, replay, assert pass) and asserts history has two
    entries with different revision ids.

**Files changed:**

- `.kiro/specs/web-rehearsal/requirements.md` (revised in place)
- `.kiro/specs/web-rehearsal/design.md` (revised in place)
- `.kiro/specs/web-rehearsal/tasks.md` (revised in place, T-W16 is now T-W16
  accessibility, T-W17 is automated smoke test, T-W18 is final build validation)
- `docs/kiro-log.md` (this entry)

**No application code written. No shell commands run.**

---

## 2026-11-13 (third entry)

**Surface:** Kiro CLI 3.1.0.

**Prompt summary:** User asked Kiro to implement tasks T-W1 through T-W8 exactly as
specified: scaffold apps/web, session types, the pure reducer, selectors, reducer and
selector unit tests, the dependency extractor and its tests, tokens.ts with
PALETTE_PAIRS plus the contrast utility and test, and the fast-check properties
PW-1 to PW-5. Stop before stage components (App.tsx stays the stub).

**Files written:**

apps/web scaffold (T-W1):
- `apps/web/package.json`: name @graveyard-drill/web, type module, scripts dev/build/typecheck/test,
  react 18.3 + react-dom 18.3 + @graveyard-drill/engine *, dev-deps with pinned versions
- `apps/web/tsconfig.json`: extends root tsconfig.base.json, moduleResolution bundler, jsx react-jsx,
  paths entry mapping @graveyard-drill/engine to packages/engine/src/index.ts
- `apps/web/vite.config.ts`: defineConfig from vitest/config, React plugin, base "./",
  sourcemap, server.fs.allow, test.environment jsdom, setupFiles tests/setup.ts, engine alias
- `apps/web/index.html`: div#root, script type module pointing to src/main.tsx
- `apps/web/src/vite-env.d.ts`: triple-slash reference types vite/client
- `apps/web/src/main.tsx`: ReactDOM.createRoot, imports tokens.css and global.css
- `apps/web/src/App.tsx`: stub returning p Graveyard Drill
- `apps/web/src/styles/tokens.css`: all CSS custom properties (palette, type scale, spacing),
  comment referencing tokens.ts as source of truth
- `apps/web/src/styles/global.css`: reset, body font/color/bg, focus ring, layout shell, imports
  reduced-motion.css
- `apps/web/src/styles/reduced-motion.css`: prefers-reduced-motion: reduce block disabling all animations
- `apps/web/tests/setup.ts`: imports @testing-library/jest-dom/vitest

Session types (T-W2):
- `apps/web/src/session/types.ts`: Stage, ProposedDependency, ReviewedStep, HistoryEntry,
  SessionState, Action union; all types imported from @graveyard-drill/engine only

Dependency extractor (T-W6, written before reducer as it is a dependency):
- `apps/web/src/extractor/dependencyExtractor.ts`: pure extractDependencies(ParsedStep),
  REQUIRED_LINE_RE, TOKEN_RE, name containment guard, document-order output

Reducer (T-W3):
- `apps/web/src/session/reducer.ts`: initialState, pure reduce() covering all 17 action types,
  buildReviewedStep, mergeToggleMap, buildHistoryEntry, collectNamesFromProposalsAndConfirmed

Selectors (T-W4):
- `apps/web/src/session/selectors.ts`: selectReviewedSteps, selectAllReviewed,
  selectUnreviewedCount, selectDependencyNames, selectCurrentScenario, selectCurrentSteps,
  selectCurrentTrace, selectHistory (newest-first), selectLanternTarget (all 10 table rows)

Fixtures module:
- `apps/web/src/fixtures.ts`: raw imports from ../../../fixtures/ with ?raw, CACHE_FLUSH_SCENARIO,
  DB_FAILOVER_SCENARIO constants as defined in design.md

Tokens and contrast (T-W7):
- `apps/web/src/styles/tokens.ts`: PALETTE_PAIRS array, 27 fg/bg/label/minRatio rows covering
  every combination in the design.md contrast table
- `apps/web/src/styles/contrast.ts`: pure wcagRatio(hex1, hex2) using WCAG 2.1 relative luminance

Tests (T-W5, T-W6, T-W7, T-W8):
- `apps/web/tests/session.test.ts`: 17 test cases: SUBMIT_IMPORT, ACCEPT_ALL_PROPOSALS,
  MARK_STEP_REVIEWED, RUN_REHEARSAL (pass and block), two-run history, REPLAY, SELECT_HISTORY_ENTRY,
  RETURN_TO_IMPORT, scenario toggle persistence, selectHistory order, selectCurrentSteps,
  selectLanternTarget, selectUnreviewedCount
- `apps/web/tests/extractor.test.ts`: 5 unit tests against cache-flush fixture plus PW-1 property
  (200 runs)
- `apps/web/tests/contrast.test.ts`: one it() per PALETTE_PAIRS row asserting wcagRatio >= minRatio
- `apps/web/tests/properties.test.ts`: PW-1 (extractor name containment, 200 runs),
  PW-2 (history immutability, 200 runs), PW-3 (revision binding via actual reducer, 50 runs),
  PW-4 (report equality, 200 runs), PW-5 (lantern target non-empty: 10 hand-crafted stage/sub-state
  cases from design.md table plus generated property 200 runs)

Spec tasks.md updated:
- `.kiro/specs/web-rehearsal/tasks.md`: ticked all file-creation sub-steps in T-W1 through T-W8;
  left all Verify sub-steps unticked

**No shell commands run. All Verify sub-steps left for the user to run.**

Result: npm install ok, typecheck clean, 55 engine tests and 77 web tests passing, build clean.

---

## 2026-11-13 (fourth entry)

**Surface:** Kiro CLI chat, model Auto.

**Prompt summary:** User reported two parser bugs found by probe and asked Kiro to fix
them, update the spec, clean up em dashes across source files and spec, add
.gitattributes, tick T-W1 through T-W8 Verify sub-steps, and append this log entry.

**Bug 1: fenced code blocks**

Probe input (8 lines): `## Restart the worker`, blank, ` ```yaml`, `## not a step, a
comment in a config file`, `- name: also not a step`, ` ``` `, blank,
`## Check the queue`.

Before fix: parser returned four steps (step-1, step-4, step-5, step-8). Expected two
steps: step-1 (sourceLines 1-7) and step-8. Lines inside a fenced code block must
never start a step.

**Bug 2: Windows CRLF line endings**

Probe input: `## One\r\n\r\nbody\r\n\r\n## Two\r\n`. Before fix: parser returned zero
steps because the heading regex used `$` without splitting on `\r`. Expected two steps
with the same ids, titles, and source line ranges as the LF version.

**Files changed:**

Engine:
- `packages/engine/src/parser.ts`: split on CRLF/CR/LF instead of `\n` only; track
  fence state to skip lines inside fenced blocks; revisionId still computed from
  original text so CRLF and LF documents get different ids
- `packages/engine/tests/parser.test.ts`: added fenced-block test, CRLF test, and
  indented-list pin test
- `packages/engine/tests/properties.test.ts`: added P-11 (fence isolation, 100 runs)
  and P-12 (CRLF transparency, 100 runs); updated file-level comment

Spec (rehearsal-engine):
- `.kiro/specs/rehearsal-engine/requirements.md`: replaced all em dashes with colons;
  added US-1.7 (fence rule) and US-1.8 (CRLF rule) under US-1
- `.kiro/specs/rehearsal-engine/design.md`: replaced all em dashes and box-drawing
  section rules with plain ASCII; expanded parser section with fence tracking and line
  ending normalisation; added line ending note; added P-11 and P-12 property
  definitions
- `.kiro/specs/rehearsal-engine/tasks.md`: replaced all em dashes; added T-10 with
  unticked sub-steps covering parser fix, unit tests, and two new properties

Em-dash and double-hyphen cleanup:
- `packages/engine/src/hash.ts`: em dashes in comments replaced with colons
- `packages/engine/src/index.ts`: em dash replaced with colon
- `packages/engine/src/model.ts`: em dashes and box-drawing section rules replaced
  with plain ASCII (`// ===` rules)
- `packages/engine/src/rehearsal.ts`: em dashes replaced with colons
- `packages/engine/src/report.ts`: em dash replaced with colon
- `packages/engine/tests/api.test.ts`: em dashes replaced with colons
- `fixtures/cache-flush-drill.md`: em dash in first comment line replaced with colon
- `fixtures/db-failover-drill.md`: em dash in first comment line replaced with colon
- `apps/web/src/session/reducer.ts`: double-hyphen comment replaced with colon
- `apps/web/src/session/selectors.ts`: double-hyphen comment replaced with colon
- `apps/web/src/session/types.ts`: double-hyphen comment replaced with colon
- `apps/web/src/extractor/dependencyExtractor.ts`: double-hyphen comment replaced
  with colon
- `apps/web/src/fixtures.ts`: double-hyphen comment replaced with colon
- `apps/web/src/styles/contrast.ts`: double-hyphen comment replaced with colon
- `apps/web/src/styles/tokens.ts`: double-hyphen comment replaced with colon
- `docs/kiro-log.md`: all double-hyphen separators replaced with colons throughout

New file:
- `.gitattributes`: `* text=auto eol=lf` to keep LF endings on Windows checkout

Bookkeeping:
- `.kiro/specs/web-rehearsal/tasks.md`: ticked Verify sub-steps for T-W1 through T-W8
- `docs/kiro-log.md`: added result line to third entry; this entry

**No shell commands run. Changes are static file edits only.**

**Checks run after this session (by hand, 2026-11-13):** npm install ok, typecheck clean, 60 engine tests passing (12 fast-check properties, including the new P-11 and P-12), 77 web tests passing, build clean. The Verify sub-step of T-10 is still unticked in the spec.

**Note:** this session ended with exit code 1 because the Kiro account reached its monthly usage limit on the last request. Every file listed above had already been written.

---

## 2026-11-30

**Surface:** Kiro CLI chat, model Auto. Session ran from 9:46 PM to 10:19 PM.

**Prompt summary:** User asked Kiro to apply five pre-build review changes to the pure modules, then implement T-W9 through T-W14 (import, review, scenario, rehearsal, dead-step stages; app shell with stage router; CSS tokens and base styles; visual components).

**Review changes applied:**

1. LOAD_FIXTURE action added: sets rawText, scenarioName, scenarioResources and scenarioAssumptions from the fixture sample scenario. Full-path tests confirm cache-flush ends dead-step (blocked at flush permission) and db-failover ends completed.

2. selectRunbookTitle added to selectors.ts: reads first H1 heading from rawText with H1_RE (/^#\s+(.+)$/m), falls back to "Untitled runbook". buildHistoryEntry in reducer uses selectRunbookTitle instead of first step title.

3. SET_RAW_TEXT normalises CRLF and lone CR to LF via normalizeLineEndings. LOAD_FIXTURE also normalises before storing. Tests added for all three cases.

4. RETURN_TO_IMPORT and RETURN_TO_REVIEW both set viewingRun to null.

5. SUBMIT_IMPORT keeps existing reviewedSteps when revision id is unchanged.

**Files changed for review items:**

- `apps/web/src/session/types.ts`: added FixtureId type and LOAD_FIXTURE action variant
- `apps/web/src/session/reducer.ts`: SET_RAW_TEXT normalises line endings; LOAD_FIXTURE seeds rawText + scenario toggles; SUBMIT_IMPORT keeps reviewedSteps on same revision; RETURN_TO_IMPORT and RETURN_TO_REVIEW set viewingRun to null; buildHistoryEntry uses selectRunbookTitle
- `apps/web/src/session/selectors.ts`: added selectRunbookTitle (first H1 or "Untitled runbook")
- `apps/web/tests/session.test.ts`: added LOAD_FIXTURE tests (both fixtures, full path), SET_RAW_TEXT normalisation tests, SUBMIT_IMPORT same-revision test, RETURN_TO_IMPORT/REVIEW viewingRun tests, selectRunbookTitle tests
- `apps/web/tests/properties.test.ts`: added LOAD_FIXTURE to arbAction
- `.kiro/specs/web-rehearsal/design.md`: updated action union (LOAD_FIXTURE), selectors list (selectRunbookTitle), added design notes for SET_RAW_TEXT normalisation, LOAD_FIXTURE seeding, SUBMIT_IMPORT same-revision, RETURN_TO viewingRun, ReportMetadata.runbookTitle
- `.kiro/specs/web-rehearsal/tasks.md`: updated T-W3 (LOAD_FIXTURE, SET_RAW_TEXT, same-revision SUBMIT_IMPORT), T-W4 (selectRunbookTitle), T-W5 (new tests); ticked sub-steps for T-W9 through T-W15 (files written)

**T-W9 through T-W14 implementation files:**

Stage components:
- `apps/web/src/stages/ImportStage.tsx`: import heading, textarea, fixture buttons (LOAD_FIXTURE), submit button with lantern; CSS
- `apps/web/src/stages/ImportStage.css`: textarea, fixture row, actions, meta, empty state styles
- `apps/web/src/stages/ReviewStage.tsx`: accept-all button, step cards with proposals, confirmed deps, inline rename/add forms, mark-reviewed; CSS
- `apps/web/src/stages/ReviewStage.css`: step card, dep rows, add/rename forms
- `apps/web/src/stages/ScenarioStage.tsx`: resource and assumption checkboxes, scenario name input, run-rehearsal button; CSS
- `apps/web/src/stages/ScenarioStage.css`: group cards, checkbox rows, name input
- `apps/web/src/stages/RehearsalStage.tsx`: outcome message, graveyard-layout with StepMarker and ThreadLine path, TraceList, Legend, ReportPanel, replay/edit buttons, history list; CSS
- `apps/web/src/stages/RehearsalStage.css`: outcome, disclaimer, actions, history list styles
- `apps/web/src/stages/DeadStepStage.tsx`: blocked step detail, LineGutter with highlight, GhostNode list, trace list, edit/replay buttons, ReportPanel; CSS
- `apps/web/src/stages/DeadStepStage.css`: detail panel, source block, missing heading, ghost list, actions

Visual components:
- `apps/web/src/components/SceneHeader.tsx`: inline SVG with moon, headstone silhouettes, fence pickets, fog layer div; accessible title/tagline in div overlay; CSS
- `apps/web/src/components/SceneHeader.css`: scene dimensions, fog-drift animation, title positioning
- `apps/web/src/components/StepMarker.tsx`: five states (default, completed, blocked with crack, not-reached, current) each with SVG headstone and aria-label; CSS
- `apps/web/src/components/StepMarker.css`: flex layout, hover, focus styles
- `apps/web/src/components/ThreadLine.tsx`: four states (pending, satisfied, broken with frayed forks and title, dashed-dim); CSS
- `apps/web/src/components/ThreadLine.css`: container
- `apps/web/src/components/GhostNode.tsx`: ghost-drift animation, sr-only prefix span, name and kind text; CSS
- `apps/web/src/components/GhostNode.css`: ghost-drift keyframes, fill, border, text colours
- `apps/web/src/components/LanternBadge.tsx`: SVG lantern icon, sr-only "Next action" span; CSS
- `apps/web/src/components/LanternBadge.css`: data-lantern box-shadow rule, flex alignment
- `apps/web/src/components/Legend.tsx`: four-item list with swatches; CSS
- `apps/web/src/components/Legend.css`: flex row, swatch squares, label colours
- `apps/web/src/components/LineGutter.tsx`: line numbers with highlighted range using mark and aria-label, context lines; CSS
- `apps/web/src/components/LineGutter.css`: flex column, number gutter, highlighted row
- `apps/web/src/components/TraceList.tsx`: ol of trace entries, data-label badges, dep name, Not reached for post-blocked entries; CSS
- `apps/web/src/components/TraceList.css`: badge colours per data-label, not-reached opacity
- `apps/web/src/components/ReportPanel.tsx`: Export and Copy buttons using buildReportText and reportFileName; Blob download with URL revoke; clipboard; status p with role=status; CSS
- `apps/web/src/components/ReportPanel.css`: section layout, disclaimer blockquote, status text

App shell:
- `apps/web/src/App.tsx`: useReducer with reduce/initialState; skip link; sr-only live region; SceneHeader; stage trail ol with aria-current; revision bar; renderStage switch; onAnnounce callback
- `apps/web/src/main.tsx`: removed React default import, uses named StrictMode import

New utility modules:
- `apps/web/src/copy.ts`: all user-facing strings matching design.md copy table
- `apps/web/src/report.ts`: buildReportText(entry) and reportFileName(entry) pure functions

Updated styles:
- `apps/web/src/styles/global.css`: added skip-link, sr-only, stage-trail, btn, btn--primary, stage-heading, revision-bar, graveyard-layout utilities

Tests:
- `apps/web/tests/ImportStage.test.tsx`: renders, fixture buttons dispatch LOAD_FIXTURE, submit dispatches SUBMIT_IMPORT, disabled when empty
- `apps/web/tests/ReviewStage.test.tsx`: steps render, unreviewed count, accept-all dispatches, start-scenario enabled after review
- `apps/web/tests/ScenarioStage.test.tsx`: checkboxes render, toggle dispatches, run-rehearsal enabled, pre-population
- `apps/web/tests/RehearsalStage.test.tsx`: completed text, disclaimer, replay button, history entries
- `apps/web/tests/DeadStepStage.test.tsx`: blocked step title, missing deps, edit/replay dispatch, Not reached label
- `apps/web/tests/report.test.ts`: buildReportText equals generateReport, disclaimer present, reportFileName safe chars
- `apps/web/tests/lantern.test.ts`: selectLanternTarget returns non-empty string for all stages

**No shell commands run. Verify sub-steps left unticked for the user to run.**

---

## 2026-11-30 (second session)

**Surface:** Kiro CLI chat, model Auto. Session ran from 11:19 PM to 11:32 PM.

**Prompt summary:** User gave Kiro the check results from the first session and eight
review findings. The check results were: `npm run typecheck` failed with 3 errors in
`DeadStepStage.tsx`, and 19 of 136 web tests failed because `tests/setup.ts` did not
unmount between tests and because one render produced duplicate text.

**What the session wrote, checked against the files on 2026-12-01:**

- `apps/web/src/session/selectors.ts`: `selectViewedEntry`, which returns the entry for
  `viewingRun`, the latest entry when `viewingRun` is null, or null for empty history.
- `apps/web/src/session/reducer.ts`: the `SELECT_HISTORY_ENTRY` rule. An unknown run
  number returns state unchanged. The latest run number sets `viewingRun` to null.
- `apps/web/src/components/RunHistory.tsx`: the history list used by both result screens.
- `apps/web/src/App.tsx`: the screen is chosen from the viewed entry. A blocked entry
  renders `DeadStepStage`, any other entry renders `RehearsalStage`.
- `apps/web/src/copy.ts`: component strings moved into it. Three literals were left in
  `ReviewStage.tsx`.
- `apps/web/src/components/LineGutter.tsx` and `apps/web/tests/LineGutter.test.tsx`:
  the LineGutter fix and its test.
- Query fixes in the component tests under `apps/web/tests`.

**Where it stopped:** the account reached its monthly usage limit. The App test,
`tasks.md`, `design.md` and this log were not done. One typecheck error group was only
half fixed: the `useEffect` in `DeadStepStage.tsx` was repaired, the component body was
not.

---

## 2026-12-01

**Surface:** Kiro CLI chat, model Auto. No shell access in this session; every change
is a static file edit.

**Prompt summary:** User gave the check results from 2026-11-30, 11:35 PM, and asked
Kiro to finish the open work from the second session.

**Check results received:**

- `npm run typecheck` and `npm run build` failed in `apps/web` with the same three
  errors: `src/stages/DeadStepStage.tsx` lines 80, 87 and 88, TS18047, `blockedAt` is
  possibly null. The early return tested `entry.trace.blockedAt`, and the component then
  read it into a new const, which lost the narrowing.
- `npm test` in `apps/web`: 148 of 148 passed.
- `npm test` in `packages/engine`: 59 of 60 passed. The failing test was the P-5 property
  in `tests/properties.test.ts`. fast-check seed 666329751, path
  `25:69:0:3:2:3:2:2:2:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:5:4:4`, shrunk 28 times, failed
  after 26 tests. The counterexample: six steps, the first (`step-162`) requiring
  resources `a` and `a0`, the rest with no dependencies. The scenario had
  `availableResources: [a]` and no confirmed assumptions.

**What the P-5 seed showed:** `rehearsal.ts` emits Observed and Assumed entries for a
step's satisfied dependencies first, then Unresolved entries for the missing ones. In the
counterexample the blocked step is the first step. Its entry for `a` is Observed and
comes before the Unresolved entry for `a0`. The old property compared every entry before
the first Unresolved entry with a rehearsal of only the earlier steps, which has no
entries. The two sides differ because the blocked step's own Observed entry is in the
first list. The engine behaves as designed. The property was wrong. The engine source
was not changed.

**What changed:**

Fix for the typecheck errors:
- `apps/web/src/stages/DeadStepStage.tsx`: `blockedAt` is read once before the early
  return. The no-data paragraph shows when the entry or `blockedAt` is null.

P-5:
- `packages/engine/tests/properties.test.ts`: P-5 now compares the entries whose `stepId`
  belongs to a step before the blocked one with the entries of a rehearsal of only those
  steps. `numRuns` stays at 100.
- `packages/engine/tests/rehearsal.test.ts`: the counterexample added as a plain unit
  test. One step requiring `a` and `a0`, only `a` available, outcome blocked, entries
  are Observed for `a` then Unresolved for `a0`.
- `.kiro/specs/rehearsal-engine/design.md`: P-5 restated, with a note that the blocked
  step may contribute Observed or Assumed entries before its first Unresolved entry.
- `.kiro/specs/rehearsal-engine/tasks.md`: the P-5 line in T-7 restated.

Review items:
- `.kiro/specs/web-rehearsal/design.md`: removed the `rehearsal (blocked)` row from the
  lantern table and added a note that a blocked run always shows the dead step screen.
  Documented `selectViewedEntry`, the `SELECT_HISTORY_ENTRY` rule, `RunHistory`, the
  screen choice from the viewed entry, the earlier run notice, the back-to-latest button
  and the disclaimer placement. The ReportPanel paragraph no longer describes a
  blockquote. The directory layout lists `RunHistory.tsx` and `App.test.tsx` and no longer
  lists `HistoryStage`. The copy table was extended to match `apps/web/src/copy.ts`.
- `apps/web/src/copy.ts`: added the Kind label, the two kind option labels, Save, Cancel
  and the rename aria-label.
- `apps/web/src/stages/ReviewStage.tsx`: now uses those strings. Save, Cancel and the
  rename aria-label were also still literals, so they were moved with the three named
  in the review.
- `apps/web/tests/App.test.tsx`: new. Three tests: the cache flush path with the lantern
  checked before the first click and after every click, then Edit runbook; the
  db-failover path ending on the rehearsal screen with one disclaimer; and the history
  navigation path with Replay, run 1, the earlier run notice, back to latest.
- `apps/web/tests/RehearsalStage.test.tsx`: added a test that `onAnnounce` is called
  with the completed text on mount.
- `apps/web/src/components/ReportPanel.css`: removed the unused disclaimer rule.
- `.kiro/specs/web-rehearsal/tasks.md`: T-W12 to T-W15 restored from
  `tasks.before-08.md` with the design changes applied. The Full visual polish pass list
  is removed. Every Verify sub-step is unticked. Sub-steps left unticked because the code
  does not do everything they say: SceneHeader (name and tagline are in a `div`, not a
  sibling `header`), StepMarker (hover uses a filter, current state has no glow, only
  not-reached has a state class), TraceList (see below), the `global.css` bullet in T-W14
  (no rule enforces the 13px floor), and the App test sub-step in T-W13 is ticked only
  because the file now exists.
- `apps/web/tests/contrast.test.ts`, `extractor.test.ts`, `properties.test.ts`: comment
  dashes changed to colons and the hyphen divider lines removed.
- `docs/kiro-log.md`: corrected the date of the 2026-11-14 entry to 2026-11-30 and added
  the entries for the second session and this one.

**Found while checking the ticks, not fixed:** `apps/web/src/components/TraceList.tsx`
marks every entry after the first entry of the blocked step as "Not reached". A blocked
step with a satisfied dependency before the missing one, or with two missing
dependencies, therefore shows "Not reached" instead of the Unresolved badge on its later
entries. The engine never emits entries for steps after the blocked one, so the branch
has no correct use today.

**Not verified:** no check was run in this session. The results of `npm run typecheck`,
`npm test` and `npm run build` are to be added by the user.

**Checks run after this session (by hand, 2026-12-01, 5:40 PM):** npm install ok, typecheck clean, 61 engine tests passing, 152 web tests passing, build clean. The session ran from 5:30 PM to 5:38 PM.
