# Rehearsal Engine: Tasks

Scope: `packages/engine` only. All tasks are implementation tasks; no UI work.
Reference IDs map to requirements in `requirements.md`.

Tasks are ordered so that each one compiles and its tests pass before the next begins.

---

## T-1 Scaffold the engine package

**Refs:** all
**Goal:** create the package skeleton so subsequent tasks have a place to land.

- [x] Create `packages/engine/package.json` with `"name": "@graveyard-drill/engine"`,
  `"type": "module"`, `"exports": "./src/index.ts"`, and dev-dependencies on
  `typescript`, `vitest`, and `fast-check`.
- [x] Create `packages/engine/tsconfig.json` extending the root tsconfig, strict mode,
  `"moduleResolution": "bundler"`.
- [x] Create `packages/engine/src/index.ts` as an empty barrel (no exports yet).
- [x] Create `packages/engine/tests/` directory (empty).
- [x] Verify: `npm run build` from workspace root exits 0.

---

## T-2 Types (`model.ts`)

**Refs:** US-2.1, US-2.2, US-2.3, US-2.4, US-2.5
**Goal:** define all shared types so every other module imports from one place.

- [x] Create `packages/engine/src/model.ts` with the exact types from `design.md`:
  `SourceRange`, `DependencyKind`, `Dependency`, `ParsedStep`, `Step`,
  `ParsedRunbook`, `Scenario`, `TraceLabel`, `TraceEntry`, `BlockedAt`,
  `TraceOutcome`, `Trace`, `ReportMetadata`.
- [x] Every type must be `export`ed and have no class instances.
- [x] Re-export all types from `src/index.ts`.
- [x] Verify: `tsc --noEmit` exits 0 on `packages/engine`.

---

## T-3 Revision id hashing (`hash.ts`)

**Refs:** US-1.4, US-1.5, US-5.1, US-5.4
**Goal:** produce a deterministic, collision-resistant revision id from raw text.

- [x] Create `packages/engine/src/hash.ts`.
- [x] Implement `computeRevisionId(text: string): Promise<string>` using
  `globalThis.crypto.subtle.digest("SHA-256", ...)` (no imports, available in
  Node 22 and all modern browsers). Return the first 16 bytes as lowercase hex (32
  hex characters).
- [x] Implement `computeRevisionIdSync(text: string): string` using a djb2-style
  accumulator as a fallback. Must be deterministic and produce different values for
  different strings in the common case.
- [x] Export both functions; re-export from `src/index.ts`.
- [x] Write `tests/hash.test.ts`:
  - Same text, same id (async and sync variants).
  - Different texts, different ids for at least 20 arbitrary string pairs.
  - Empty string produces a valid non-empty string.
- [x] Verify: `npm test` passes.

---

## T-4 Markdown parser (`parser.ts`)

**Refs:** US-1.1, US-1.2, US-1.3, US-1.4, US-1.5, US-1.6
**Goal:** turn raw Markdown into a `ParsedRunbook` with stable ids and line ranges.

- [x] Create `packages/engine/src/parser.ts`.
- [x] Implement `parseRunbook(text: string): ParsedRunbook` (synchronous).
  - Split on `\n`; treat each line as 1-based.
  - A new step starts at: an ATX heading line (`##` or `###` prefix), or a
    top-level ordered list item (`1.`, `2.`, ...) or unordered list item (`-`, `*`,
    `+`) that is not indented.
  - Each step's `sourceLines` runs from its start line to the line before the next
    step boundary (or end of document).
  - `id` is `"step-" + startLine` (1-based).
  - `title` is extracted from the heading or list-item text (strip `##`, `- `, etc.).
  - `bodyText` is the raw joined lines of the step (including its header).
  - Call `computeRevisionIdSync(text)` for the `revisionId`.
- [x] Export `parseRunbook`; re-export from `src/index.ts`.
- [x] Write `tests/parser.test.ts`:
  - Single heading, one step with correct id, title, sourceLines.
  - Multiple headings, one step per heading, non-overlapping sourceLines.
  - Ordered list, one step per top-level item.
  - Mixed headings and lists, all steps captured in document order.
  - `revisionId` is a non-empty string.
  - Identical text parses to identical `revisionId` and step ids (stability).
  - A one-character change produces a different `revisionId` (sensitivity).
  - Code fences inside a step appear verbatim in `bodyText` and are not evaluated.
- [x] Verify: `npm test` passes.

---

## T-5 Rehearsal engine (`rehearsal.ts`)

**Refs:** US-3.1 through US-3.7, US-4.1 through US-4.5, US-5.2, US-5.3
**Goal:** implement the deterministic step walker.

- [x] Create `packages/engine/src/rehearsal.ts`.
- [x] Implement `runRehearsal(steps: Step[], scenario: Scenario, revisionId: string): Trace`
  following the algorithm in `design.md` exactly.
- [x] The function must be synchronous, pure, and must not mutate its arguments.
- [x] Export `runRehearsal`; re-export from `src/index.ts`.
- [x] Write `tests/rehearsal.test.ts`:
  - Empty step list, `outcome: "completed"`, empty entries, `blockedAt: null`.
  - All dependencies satisfied, all steps labelled `"Simulated"`, outcome completed.
  - A resource dependency, `"Observed"` entry before the step's `"Simulated"` entry.
  - An assumption dependency, `"Assumed"` entry before the step's `"Simulated"` entry.
  - First step blocks, outcome `"blocked"`, `blockedAt` points to step 1,
    no `"Simulated"` entries.
  - Middle step blocks, all earlier steps are `"Simulated"`, blocked step has
    `"Unresolved"` entries, later steps are absent from entries.
  - Multiple missing dependencies on one step, `blockedAt.missingDependencies`
    contains all of them.
  - `trace.revisionId` equals the passed-in `revisionId`.
  - Running the same input twice returns deep-equal traces.
- [x] Verify: `npm test` passes.

---

## T-6 Plain-text report (`report.ts`)

**Refs:** US-6.1 through US-6.6
**Goal:** produce the human-readable rehearsal report.

- [x] Create `packages/engine/src/report.ts`.
- [x] Implement `generateReport(trace: Trace, meta: ReportMetadata): string`
  following the output structure in `design.md`.
- [x] The report MUST include the disclaimer section from `design.md` on every call.
- [x] The report MUST NOT claim that a passing rehearsal means production is safe.
- [x] Export `generateReport`; re-export from `src/index.ts`.
- [x] Write `tests/report.test.ts`:
  - Completed trace, contains `revisionId`, scenario name, "All steps completed",
    disclaimer, no "Blocked" section.
  - Blocked trace, names the blocked step by number, title and lines (US-6.3,
    US-6.8) and never by step id, with each missing dependency name and kind and the
    disclaimer.
  - Each trace entry appears with the correct label prefix (`[Observed  ]`, etc.),
    padded to consistent width.
  - Same input, same output (purity).
- [x] Verify: `npm test` passes.

---

## T-7 Property-based tests (`properties.test.ts`)

**Refs:** US-3.6, US-5.1 through US-5.4; design properties P-1 through P-10
**Goal:** encode the invariants as fast-check properties so regressions are caught
automatically.

- [x] Create `packages/engine/tests/properties.test.ts` using `fast-check`.
- [x] Implement one `fc.property` test per invariant listed in `design.md`:
  - P-1 Determinism: arbitrary (steps, scenario, revisionId), two calls equal.
  - P-2 Revision binding: revisionId on trace matches input.
  - P-3 No transition without satisfied deps: every `"Simulated"` entry's step
    has all deps satisfied by the scenario.
  - P-4 Blocked iff blockedAt non-null.
  - P-5 Prefix preservation: entries belonging to steps before the blocked step
    are identical to the entries of a rehearsal of only those steps. The blocked
    step may contribute Observed or Assumed entries before its first
    `"Unresolved"` entry.
  - P-6 RevisionId stability: same text, same id.
  - P-7 RevisionId sensitivity: distinct texts, distinct ids.
  - P-8 Step id = `"step-" + startLine`.
  - P-9 Completed trace has no `"Unresolved"` entries.
  - P-10 Report purity: same trace + meta, same string.
- [x] Define fast-check arbitraries for `Dependency`, `Step`, `Scenario`, and
  `SourceRange` as reusable helpers within the file.
- [x] Verify: `npm test` passes with at least 100 runs per property (default fast-check
  setting is acceptable).

---

## T-8 Fixture runbook

**Refs:** US-1.6 (inert text), all
**Goal:** add a realistic fictional runbook to `fixtures/` for manual smoke-testing
and to serve as the demo document in the UI later.

- [x] Create `fixtures/db-failover-drill.md`: a fictional database failover runbook
  with at least 6 steps, at least 3 resource dependencies, and at least 2 assumption
  dependencies. Use fictional hostnames and service names (no real infrastructure).
- [x] Create `fixtures/cache-flush-drill.md`: a fictional cache-flush runbook with
  at least 4 steps. At least one step must have a dependency that the sample scenario
  does not satisfy (to demonstrate a blocked rehearsal).
- [x] Add a brief comment at the top of each fixture noting it is fictional and for
  testing only.
- [x] No implementation code changes required. Verify by running `npm test` to confirm
  nothing broke.

---

## T-9 Barrel and package validation

**Refs:** all
**Goal:** confirm the public API surface is complete and clean.

- [x] Confirm `src/index.ts` re-exports: `parseRunbook`, `runRehearsal`,
  `generateReport`, `computeRevisionId`, `computeRevisionIdSync`, and all types
  from `model.ts`.
- [x] Confirm no internal implementation details leak through `index.ts` (no helper
  functions, no intermediate types not needed by callers).
- [x] Add a type-level smoke test in `tests/api.test.ts` that imports only from
  `@graveyard-drill/engine` (the package name, not a relative path) and constructs
  one `Trace`, one `Scenario`, and one `ParsedRunbook` to confirm the shapes compile.
- [x] Verify: `npm run build` and `npm test` both exit 0.

---

## T-10 Parser correctness: fenced code blocks and CRLF line endings

**Refs:** US-1.7, US-1.8, P-11, P-12
**Goal:** fix the two parser bugs found by probe, add targeted unit tests, and add
the two new fast-check properties.

- [x] Fix `packages/engine/src/parser.ts`:
  - Split on CRLF, lone CR, or LF (in that order) instead of `\n` only.
  - Track fence state: a line whose first non-whitespace content (up to three leading
    spaces) is three or more backticks or three or more tildes opens a fence. The
    fence closes on the next line that starts with the same fence character repeated
    at least as many times and nothing else but optional spaces. An unclosed fence
    runs to end of document.
  - Lines inside a fenced block are skipped for step detection.
  - The `revisionId` is computed from the original text before normalisation, so a
    CRLF document and its LF twin get different revision ids.
- [x] Add unit tests to `packages/engine/tests/parser.test.ts`:
  - Fenced block test using the exact probe input (8 lines, fence containing a
    heading and a list item): expect exactly 2 steps, step-1 (sourceLines 1-7) and
    step-8.
  - CRLF test using the exact probe input ("## One\r\n\r\nbody\r\n\r\n## Two\r\n"):
    expect same step ids, titles, and source line ranges as the LF version; expect
    different revision ids.
  - Indented-list pin test: a step with indented list items below it must not split
    those items into separate steps.
- [x] Add two properties to `packages/engine/tests/properties.test.ts`:
  - P-11 (fence isolation): generating a document from N step titles, inserting a
    fenced block containing a fake heading inside one step, and parsing both
    documents must yield the same step count and step titles.
  - P-12 (CRLF transparency): for any LF document from `arbMarkdownText`, converting
    every LF to CRLF produces a result with the same step ids, titles, and source
    line ranges; the revision ids differ.
- [x] Verify: `npm test` exits 0, all prior tests still pass, both new properties
  pass with at least 100 runs each.

---

## T-11 One report generator: title, headings and disclaimer wording

**Refs:** US-6.6, US-6.7, P-10
**Goal:** the engine report is the only place the report wording is written, with a
colon in the title, no double hyphen dash, and the disclaimer sentence on one line.

- [x] Update `packages/engine/src/report.ts`: title `Graveyard Drill: Rehearsal
  Report` with an underline as long as the title, section headings `Trace:`,
  `Blocked:`, `Outcome:` and `Disclaimer:`, and the three disclaimer sentences each on
  its own line. No other file in `packages/engine/src` changes.
- [x] Update `packages/engine/tests/report.test.ts`: assert the title line, the
  headings, the one-line sentence, that no line contains a double hyphen, and the
  existing label, purity and no safety claim checks.
- [ ] Verify: `npm test` exits 0, all prior tests still pass.

---

## T-12 Name steps by number, title and lines in the report

**Refs:** US-6.2, US-6.3, US-6.8
**Goal:** the report names a step the way the dead step sentence on screen does,
`Step 3, Obtain flush permission from the on-call lead (lines 33-39)`, and never shows
the internal step id (`step-33`).

- [x] Spec first: US-6.8 in `requirements.md`, the report output structure and the
  `Trace.steps` note in `design.md`.
- [x] `packages/engine/src/model.ts` and `src/index.ts`: add `TraceStep` (id, title,
  source lines) and the optional `Trace.steps`. The trace did not carry the source
  lines of a step that was not blocked, and the report has no other input that does.
  This is the smallest value that carries them.
- [x] `packages/engine/src/rehearsal.ts`: `runRehearsal` sets `steps` on every trace it
  returns, completed or blocked, one entry per step of the run in the order given.
- [x] `packages/engine/src/report.ts`: every trace line and the blocked section name a
  step as `Step N, Title (lines A-B)`. N is the position of the step in `trace.steps`
  plus one. The step id appears nowhere in the text. Same trace and metadata give the
  same text.
- [x] `packages/engine/tests/report.test.ts`: assert the new form on trace lines and in
  the blocked section, that no `step-` id is in the text, the fallback for a trace
  built without `steps`, and purity. `tests/rehearsal.test.ts`: `steps` is set, in
  order, with the lines, on a completed and a blocked trace.
- [x] `apps/web/tests/report.test.ts`, `apps/web/tests/smoke.test.ts` and PW-4 in
  `apps/web/tests/properties.test.ts`: updated where they pin the old text.
- [x] Add an entry to `docs/kiro-log.md` for this session.
- [ ] Verify: `npm test` exits 0 at the root, `npm run typecheck` and `npm run build`
  pass.

---

## T-13 Outside review, 2026-12-02: engine findings

**Refs:** US-4.6, US-6.3, US-6.8
**Goal:** fix the two engine findings from the independent review of 2468c8b..d2793eb.
Spec text first, then code, then one regression test per finding that fails on the old
code.

- [x] F8, spec: US-4.6 added to `requirements.md`. Design: the `runRehearsal` section
  in `design.md` has the snapshot rule.
- [x] F8, code: `packages/engine/src/rehearsal.ts` builds `blockedAt.sourceLines` and
  each `blockedAt.missingDependencies` item as new objects.
- [x] F8, test: `packages/engine/tests/snapshot.test.ts` runs a blocked rehearsal,
  mutates the caller's step range and dependency name afterwards, and asserts the trace
  and the report are unchanged and agree. Through the public API.
- [x] F18, spec: US-6.3 in `requirements.md` rewritten to name the blocked step the way
  US-6.8 does, with no step id. Code already followed US-6.8.
- [x] F18, test: `packages/engine/tests/snapshot.test.ts` asserts the blocked section
  has an `At` row in the US-6.8 form and no `step-` id in the report.
- [ ] Verify: `npm test` exits 0 at the root, `npm run typecheck` passes.

---

## T-14 Second outside review, 2026-12-02: engine findings

**Refs:** US-1.7, US-6.3, US-6.8
**Goal:** fix the engine side of the re-review of d2793eb..7ef58ca. Spec text first,
then code, then a regression test that fails on the old code.

- [x] R1, spec: US-1.7 in `requirements.md` says a line of three or more backticks
  with another backtick later on the line is not a fence opener, and that a tilde
  fence may have backticks after the tildes. The fence paragraph of `design.md` says
  the same.
- [x] R1, code: `parseFenceOpen` in `packages/engine/src/parser.ts` rejects a backtick
  opener whose rest of line holds a backtick.
- [x] R1, tests: `packages/engine/tests/parser.test.ts` (a step heading after such a
  line is still found; a tilde fence with backticks after it still opens) and a
  property in `packages/engine/tests/fenceOpener.test.ts` (a generated code span line
  never hides the step heading that follows it).
- [x] R8, spec: the report test sub-step of T-6 above no longer says
  `blockedAt.stepId`. It says the blocked step is named by number, title and lines.
- [ ] Verify: `npm test` exits 0 at the root, `npm run typecheck` passes.

---

## T-15 Third outside review, 2026-12-02: engine findings

**Refs:** US-1.7
**Goal:** fix the engine side of the third review of 7ef58ca..609ce79. The rule is the
same in `packages/engine/src/parser.ts` and `apps/web/src/fences.ts`. Spec text first,
then code, then tests that fail on the old code.

- [x] S4, spec: US-1.7 in `requirements.md` says a closing fence line may be followed
  by spaces and tabs only. A no-break space, a form feed or any other character after
  the fence characters means the line is not a closer. The fence paragraph of
  `design.md` says the same.
- [x] S4, code: `isFenceClose` in `packages/engine/src/parser.ts` ends in `[ \t]*$`,
  not `\s*$`.
- [x] S4, tests: `packages/engine/tests/fenceTrailing.test.ts`. A property over
  generated trailing characters (a no-break space, a form feed and the other characters
  `\s` matches, with spaces and tabs mixed in): only spaces and tabs close the fence.
  The review document (a no-break space after three tildes) keeps the heading after it
  out of a fence it did not close.
- [x] S5, spec: US-1.7 and the design say a fence can open directly after a top level
  list marker, the list item is still a step, and the closer may be indented by up to
  the marker width plus three spaces.
- [x] S5, code: `parseFenceOpen` and the scan loop in `parser.ts` read the opener
  after a top level list marker, push the step boundary for that line, and use the
  wider closer indent for that block.
- [x] S5, tests: `packages/engine/tests/fenceTrailing.test.ts`. The review document
  (Prepare, the list item with the fenced example, Release) gives three steps. Lines
  inside the block start no step. A closer indented by marker width plus three spaces
  closes, one more space does not.
- [ ] Verify: `npm test` exits 0 at the root, `npm run typecheck` passes.

---

## T-16 Fourth outside review, 2026-12-02: engine findings

**Refs:** US-1.7, US-1.9
**Goal:** fix the engine side of the fourth review of 609ce79..adb76d7. The fence rule
is the same in `packages/engine/src/parser.ts` and `apps/web/src/fences.ts`. Spec text
first, then code, then tests that fail on the old code.

- [x] U2, spec: US-1.7 in `requirements.md` and the fence step of `design.md` say how a
  tab counts in a marker width, that a fence inside a list item ends at a line left of
  the content column, and that a fence can open on a continuation line of a list item.
- [x] U2, code: `parser.ts` scans columns with tab stops of four, keeps the content
  column of the current top level list item, opens a bound fence on a continuation line
  and ends a bound fence early. A heading that is a step ends the list item.
- [x] U2, tests: `packages/engine/tests/fourthReview.test.ts`. The three review
  documents give Release as a step. A hyphen, a tab and three tildes: seven spaces close,
  eight do not. `fenceTrailing.test.ts`: the S5 tests that put an unindented line inside
  a list item fence now indent it, because that line ends the fence under U2.
- [x] U3, spec: US-1.9 in `requirements.md` and step 4 of the parser in `design.md`.
- [x] U3, code: the heading pattern in `parser.ts` allows up to three leading spaces.
- [x] U3, tests: `fourthReview.test.ts`. One leading space gives two steps, three spaces
  are a heading, four are not.
- [ ] Verify: `npm test` exits 0 at the root, `npm run typecheck` passes.

---

## T-17 Fifth outside review, 2026-12-02: engine findings

**Refs:** US-1.7, US-1.9
**Goal:** fix the engine side of the fifth review of adb76d7..e919b2d. The fence rule is
the same in `packages/engine/src/parser.ts` and `apps/web/src/fences.ts`. Spec text
first, then code, then tests that fail on the old code.

- [x] V4 (P2-1), spec: US-1.7 in `requirements.md` and the fence step of `design.md`
  say that a line that is not blank and starts left of the content column of a list
  item ends the list item and its fence before the line is tested as a closer, and is
  then read at the top level, where a fence delimiter opens a new fence.
- [x] V4, code: the scan loop in `parser.ts` tests the list bound first and the closing
  fence second.
- [x] V4, tests: `packages/engine/tests/fifthReview.test.ts`. The review document
  (hyphen and Example, two spaces and three tildes with text, three tildes at the left
  edge twice, Release, a Required line) gives Release as a step. The eight space case in
  `fourthReview.test.ts` is corrected to the new order, and two cases that tell seven
  and eight spaces apart without a bare delimiter are added.
- [x] V7 (P3-3), spec: US-1.9 in `requirements.md` and step 4 of the parser in
  `design.md`: a heading whose title is empty after trimming is not a step boundary.
- [x] V7, code: `parser.ts` reads the heading title once, trimmed, in the boundary test
  and in the list item reset, and treats an empty title as no heading.
- [x] V7, tests: `fifthReview.test.ts`. A space, two hashes and two spaces as the first
  line, then a Required line, then a Deploy heading: one step, and the Required line
  belongs to no step.
- [ ] Verify: `npm test` exits 0 at the root, `npm run typecheck` passes.

---

## T-18 Sixth outside review, 2026-12-02: engine findings

**Refs:** US-1.8, US-1.9
**Goal:** fix the engine side of the sixth review of e919b2d..fed52c5. Spec text first
(`requirements.md`, `design.md`), then code, then tests that fail on the old code.

- [x] W3 (P2-2), spec: US-1.8 in `requirements.md` and step 2 of the parser in
  `design.md` say U+2028 and U+2029 are line breaks, as CRLF and a lone CR are.
- [x] W3, code: `parseRunbook` in `parser.ts` splits on CRLF, CR, LF, U+2028 and U+2029.
- [x] W3, tests: `packages/engine/tests/sixthReview.test.ts`. The three review documents
  with the separators decoded: Deploy is a step and Required stays in its body; the
  line that held the separator is cut where the separator was. P-12 in
  `properties.test.ts` also converts every LF to U+2028 and U+2029.
- [x] W6 (P3-3), spec: US-1.9 in `requirements.md` and step 4 of the parser in
  `design.md`: a list item whose title is empty after trimming is not a step boundary.
- [x] W6, code: `extractStepTitle` in `parser.ts` returns no title for a list item whose
  trimmed title is empty.
- [x] W6, tests: `sixthReview.test.ts`. Two spaces after a bare hyphen and after `1)` give
  no step, and the Required line under it belongs to no step.
- [ ] Verify: `npm test` exits 0 at the root, `npm run typecheck` passes.

---

## Completion checklist

All tasks done when:
- [ ] `npm test` exits 0 with no skipped tests.
- [ ] `npm run build` exits 0.
- [ ] `tsc --noEmit` exits 0 on `packages/engine`.
- [ ] All twelve fast-check properties pass.
- [ ] The two fixture runbooks exist in `fixtures/`.
- [ ] `docs/kiro-log.md` has an entry for this spec session.
