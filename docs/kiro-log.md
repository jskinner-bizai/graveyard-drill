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
