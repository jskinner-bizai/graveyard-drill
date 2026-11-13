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
- `.kiro/specs/rehearsal-engine/requirements.md` -- 6 user stories, 29 EARS acceptance criteria
- `.kiro/specs/rehearsal-engine/design.md` -- module layout, all types, algorithm pseudocode, 10 correctness properties
- `.kiro/specs/rehearsal-engine/tasks.md` -- 9 implementation tasks (T-1 through T-9) with checkbox sub-steps

Verified: spec documents are consistent; all requirements trace to at least one task.

---

**Implementation session**

Prompt summary: User asked Kiro to implement T-1 through T-9 exactly as specified,
write every source file, every test file (including all ten fast-check properties),
and both fixtures; tick checkbox sub-steps for files actually written; leave Verify
sub-steps unticked; write this log entry.

Files written:

Workspace configuration:
- `package.json` -- root npm workspaces config (packages/*, apps/*); scripts: test, build, typecheck
- `tsconfig.base.json` -- root TypeScript base config, strict mode, ES2022 target

Engine package scaffold (T-1):
- `packages/engine/package.json` -- name @graveyard-drill/engine, type module, dev deps: typescript 5.7.3, vitest 2.1.9, fast-check 3.23.2
- `packages/engine/tsconfig.json` -- extends root base, bundler moduleResolution, includes src and tests
- `packages/engine/vitest.config.ts` -- vitest config with @graveyard-drill/engine alias
- `packages/engine/src/index.ts` -- barrel export (initially empty, populated through T-2 to T-6)

Engine types (T-2):
- `packages/engine/src/model.ts` -- all shared types: SourceRange, DependencyKind, Dependency, ParsedStep, Step, ParsedRunbook, Scenario, TraceLabel, TraceEntry, BlockedAt, TraceOutcome, Trace, ReportMetadata

Hash utility (T-3):
- `packages/engine/src/hash.ts` -- computeRevisionId (async SHA-256, first 16 bytes) and computeRevisionIdSync (dual djb2)
- `packages/engine/tests/hash.test.ts` -- same-text stability, empty string, 20+ distinct-text pairs for both variants

Markdown parser (T-4):
- `packages/engine/src/parser.ts` -- parseRunbook: ATX headings (## ###) and top-level list items as step boundaries; stable ids; inert code fences
- `packages/engine/tests/parser.test.ts` -- single heading, multiple headings, ordered list, mixed, revisionId stability/sensitivity, code fences

Rehearsal engine (T-5):
- `packages/engine/src/rehearsal.ts` -- runRehearsal: sequential step walker; Observed/Assumed/Simulated/Unresolved labels; stops at first missing dependency; pure, no mutations
- `packages/engine/tests/rehearsal.test.ts` -- empty list, all satisfied, resource dep, assumption dep, first blocks, middle blocks, multiple missing, revisionId passthrough, determinism, no mutation

Report generator (T-6):
- `packages/engine/src/report.ts` -- generateReport: padded label columns, Blocked section with source lines and missing deps, Outcome section, disclaimer on every call
- `packages/engine/tests/report.test.ts` -- completed trace, blocked trace, label prefixes, purity, no production-safety claim

Property-based tests (T-7):
- `packages/engine/tests/properties.test.ts` -- all ten fc.property tests: P-1 determinism, P-2 revision binding, P-3 no simulated without satisfied deps, P-4 blocked iff blockedAt non-null, P-5 prefix preservation, P-6 revisionId stability, P-7 revisionId sensitivity, P-8 step id equals step-startLine, P-9 completed has no Unresolved, P-10 report purity. 100 runs each.

Fixtures (T-8):
- `fixtures/db-failover-drill.md` -- fictional 6-step database failover runbook; 3 resource deps, 2 assumption deps; fictional hostnames (graveyarddb.internal etc.)
- `fixtures/cache-flush-drill.md` -- fictional 4-step cache flush runbook; step 3 requires cache-flush-permission absent from sample scenario, demonstrating a blocked rehearsal

API validation (T-9):
- `packages/engine/tests/api.test.ts` -- type-level smoke test importing exclusively from @graveyard-drill/engine; constructs Trace, Scenario, ParsedRunbook; exercises all exported functions and verifies all exported type names compile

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

Failing test: `packages/engine/tests/report.test.ts` -- "report never claims passing
rehearsal means production is safe".

**Root cause:**

The test asserted `expect(report.toLowerCase()).not.toContain("production is safe")`,
but the disclaimer in `report.ts` reads: "A passing rehearsal does not mean production
is safe." That phrase contains the substring "production is safe", so the assertion
fired even though the disclaimer is a negation, not a positive safety claim. The test
was wrong; the disclaimer text was correct.

**Fix applied:**

`packages/engine/tests/report.test.ts` -- replaced the broken assertion with a set of
checks that correctly enforce US-6.6:

- Verifies that every occurrence of "production is safe" in the report is immediately
  preceded by "does not mean" (allowing the required disclaimer phrase and rejecting
  any positive safety claim).
- Adds explicit checks that positive claim patterns -- "safe to run in production",
  "production-ready", "production is verified", "safe for production" -- are absent.
- Retains the existing assertion that "simulation only" appears.

No change to `report.ts` or `design.md`. The disclaimer wording already matched the
requirement and design exactly.

**tasks.md changes:**

Ticked Verify sub-steps whose outcomes were confirmed by the user's run:

- T-1: `npm run build` exits 0 -- ticked.
- T-2: `tsc --noEmit` exits 0 -- ticked.
- T-3: `npm test` passes (hash.test.ts) -- ticked.
- T-4: `npm test` passes (parser.test.ts) -- ticked.
- T-5: `npm test` passes (rehearsal.test.ts) -- ticked.
- T-6: `npm test` passes (report.test.ts) -- left unticked; needs rerun after fix.
- T-7: `npm test` passes, all ten properties (properties.test.ts) -- ticked.
- T-8: `npm test` passes, nothing broke (fixtures) -- ticked.
- T-9 and completion checklist items: left unticked; depend on a fully green test run.

**Files changed:**

- `packages/engine/tests/report.test.ts` -- fixed the failing test assertion
- `.kiro/specs/rehearsal-engine/tasks.md` -- ticked verified sub-steps
- `docs/kiro-log.md` -- this entry

**Verified:** no shell commands run in this session; changes are static file edits only.
