# Rehearsal Engine — Design

Scope: `packages/engine/src/`. Pure TypeScript, strict mode. No DOM, no network, no I/O.

---

## Module layout

```
packages/engine/
  src/
    parser.ts       — parse Markdown text into ParsedRunbook
    model.ts        — all shared types (re-exported as the public surface)
    rehearsal.ts    — runRehearsal pure function
    report.ts       — generateReport pure function
    hash.ts         — revisionId hashing utility
  src/index.ts      — barrel export
  tests/
    parser.test.ts
    rehearsal.test.ts
    report.test.ts
    properties.test.ts   — fast-check property tests
```

---

## Types (`model.ts`)

```ts
// ── Source location ──────────────────────────────────────────────────────────

/** 1-based, inclusive on both ends. */
export interface SourceRange {
  startLine: number;
  endLine: number;
}

// ── Dependency ───────────────────────────────────────────────────────────────

export type DependencyKind = "resource" | "assumption";

export interface Dependency {
  name: string;
  kind: DependencyKind;
}

// ── Step ─────────────────────────────────────────────────────────────────────

/** A step as it comes out of the parser. */
export interface ParsedStep {
  id: string;             // "step-<startLine>", stable per revision
  title: string;          // extracted heading or list item text
  sourceLines: SourceRange;
  bodyText: string;       // raw Markdown prose, never executed
}

/** A step once the user has reviewed and confirmed its dependencies. */
export interface Step {
  id: string;
  title: string;
  sourceLines: SourceRange;
  requiredDependencies: Dependency[];
}

// ── Runbook ───────────────────────────────────────────────────────────────────

export interface ParsedRunbook {
  revisionId: string;     // deterministic hash of raw document text
  steps: ParsedStep[];
}

// ── Scenario ─────────────────────────────────────────────────────────────────

export interface Scenario {
  name: string;
  availableResources: string[];   // names of resources that exist
  confirmedAssumptions: string[]; // names of assumptions the user vouches for
}

// ── Trace label ──────────────────────────────────────────────────────────────

export type TraceLabel = "Observed" | "Assumed" | "Simulated" | "Unresolved";

// ── Trace entry ──────────────────────────────────────────────────────────────

/** One event in the rehearsal timeline. */
export interface TraceEntry {
  label: TraceLabel;
  stepId: string;
  stepTitle: string;
  dependencyName?: string;  // present for Observed / Assumed / Unresolved entries
  dependencyKind?: DependencyKind;
}

// ── Blocked location ─────────────────────────────────────────────────────────

export interface BlockedAt {
  stepId: string;
  sourceLines: SourceRange;
  missingDependencies: Dependency[];
}

// ── Trace ────────────────────────────────────────────────────────────────────

export type TraceOutcome = "completed" | "blocked";

export interface Trace {
  revisionId: string;
  scenarioName: string;
  outcome: TraceOutcome;
  entries: TraceEntry[];
  blockedAt: BlockedAt | null;  // null iff outcome === "completed"
}

// ── Report metadata ──────────────────────────────────────────────────────────

export interface ReportMetadata {
  runbookTitle: string;
  scenarioName: string;
  totalSteps: number;
}
```

---

## `hash.ts` — revision id

```ts
// Pure, deterministic, no I/O.
// Uses the Web Crypto SubtleCrypto API (available in Node 22 via globalThis.crypto).
// Returns a hex string of the first 16 bytes of SHA-256 of the UTF-8 text.
export async function computeRevisionId(text: string): Promise<string>;

// Synchronous variant for environments where the caller cannot be async.
// Uses a simple djb2-style hash when SubtleCrypto is unavailable.
// Tests must use the async variant; the sync variant is for the parser convenience layer.
export function computeRevisionIdSync(text: string): string;
```

Design note: SHA-256 gives collision resistance sufficient for the product's purpose
(distinguishing edited documents). The 16-byte prefix keeps ids short.

---

## `parser.ts` — Markdown parser

### Algorithm

1. Split the document into lines (preserve empty lines for line numbers).
2. Identify step boundaries: a step starts at any ATX heading (`##` or `###`) or
   top-level ordered/unordered list item. Nested list items belong to the enclosing step.
3. Each step spans from its start line to the line before the next step (or end of file).
4. Assign `id = "step-" + startLine`.
5. Extract `title` from the heading text or list item text.
6. `bodyText` is the raw text of the step's lines joined with newlines.
7. Call `computeRevisionIdSync` on the full original text to set `revisionId`.

### Signature

```ts
export function parseRunbook(text: string): ParsedRunbook;
```

No async, no I/O. The input is the full raw Markdown string.

---

## `rehearsal.ts` — deterministic engine

### Signature

```ts
export function runRehearsal(
  steps: Step[],
  scenario: Scenario,
  revisionId: string,
): Trace;
```

### Algorithm

```
entries ← []
for each step in steps (in order):
  missing ← step.requiredDependencies
               .filter(d => not satisfied by scenario)

  for each dep in step.requiredDependencies (satisfied deps only):
    if dep.kind === "assumption" and dep.name ∈ scenario.confirmedAssumptions:
      entries.push({ label: "Assumed", stepId, stepTitle, dependencyName, dependencyKind })
    if dep.kind === "resource" and dep.name ∈ scenario.availableResources:
      entries.push({ label: "Observed", stepId, stepTitle, dependencyName, dependencyKind })

  if missing.length > 0:
    for each m in missing:
      entries.push({ label: "Unresolved", stepId, stepTitle, dependencyName: m.name, dependencyKind: m.kind })
    return {
      revisionId, scenarioName, outcome: "blocked",
      entries, blockedAt: { stepId, sourceLines, missingDependencies: missing }
    }

  entries.push({ label: "Simulated", stepId, stepTitle })

return { revisionId, scenarioName, outcome: "completed", entries, blockedAt: null }
```

Key properties enforced by the algorithm:
- Strictly sequential: later steps are never visited if an earlier one blocks.
- No side effects: the function is closed over its arguments only.
- Satisfied-dependency entries always precede the step's `Simulated` entry.
- `Unresolved` entries are emitted at the step that caused the block.

---

## `report.ts` — plain-text report

### Signature

```ts
export function generateReport(trace: Trace, meta: ReportMetadata): string;
```

### Output structure

```
Graveyard Drill — Rehearsal Report
===================================
Runbook : <runbookTitle>
Scenario: <scenarioName>
Revision: <revisionId>
Steps   : <totalSteps>

--- Trace ---

[Observed  ] step-4   "Check disk space"       (resource: disk-space-ok)
[Assumed   ] step-4   "Check disk space"       (assumption: host-reachable)
[Simulated ] step-4   "Check disk space"
[Unresolved] step-9   "Restart service"        (resource: systemd-available)

--- Blocked ---

Step    : step-9
Title   : Restart service
Lines   : 42–47
Missing :
  - systemd-available (resource)

--- Disclaimer ---

This report describes a simulation only. A passing rehearsal does not mean
production is safe. Verify assumptions against the real environment before
acting on this runbook.
```

When outcome is `"completed"`, the `--- Blocked ---` section is replaced with:

```
--- Outcome ---

All steps completed. No missing dependencies found.
```

The disclaimer is always present.

---

## Data flow

```
Raw Markdown text
       │
       ▼
  parseRunbook(text)
       │  returns ParsedRunbook { revisionId, steps: ParsedStep[] }
       │
       ▼  (user reviews, confirms, attaches dependencies)
  Step[]  +  Scenario  +  revisionId
       │
       ▼
  runRehearsal(steps, scenario, revisionId)
       │  returns Trace { revisionId, entries, blockedAt, outcome }
       │
       ▼
  generateReport(trace, meta)
       │  returns string
       ▼
  plain-text report
```

Replay is simply calling `parseRunbook` on the edited text (new `revisionId`),
building a fresh `Step[]` from the new `ParsedStep[]`, and calling `runRehearsal`
again. The old `Trace` object is untouched.

---

## Correctness properties for fast-check

These are the properties that property-based tests in `properties.test.ts` must cover.

### P-1 Determinism
> For any (steps, scenario, revisionId), `runRehearsal` returns a structurally equal
> `Trace` on every call.

```
∀ input . runRehearsal(input) deepEqual runRehearsal(input)
```

### P-2 Revision binding
> The `revisionId` on the returned `Trace` equals the `revisionId` passed in.

```
∀ (steps, scenario, rid) . runRehearsal(steps, scenario, rid).revisionId === rid
```

### P-3 No transition without satisfied dependencies
> Every `Simulated` entry in the trace corresponds to a step whose
> `requiredDependencies` are all satisfied by the scenario.

```
∀ trace, entry where entry.label === "Simulated" .
  let step = steps.find(s => s.id === entry.stepId)
  step.requiredDependencies.every(d => satisfiedBy(d, scenario))
```

### P-4 Blocked outcome iff missing dependency exists
> The trace outcome is `"blocked"` if and only if `blockedAt` is non-null.

```
∀ trace . (trace.outcome === "blocked") ↔ (trace.blockedAt !== null)
```

### P-5 Prefix preservation on block
> When the outcome is `"blocked"`, the entries that appear before the first
> `"Unresolved"` entry are identical to those that would appear if the blocked step
> were removed from the step list and rehearsal continued (i.e., earlier steps'
> entries are unaffected).

### P-6 Revision id stability
> `parseRunbook(text).revisionId` is the same on every call with the same `text`.

```
∀ text . parseRunbook(text).revisionId === parseRunbook(text).revisionId
```

### P-7 Revision id sensitivity
> `parseRunbook(text1).revisionId !== parseRunbook(text2).revisionId`
> whenever `text1 !== text2`.

(Tested with arbitrary string pairs that differ in at least one character.)

### P-8 Step id stability
> `parseRunbook(text).steps[i].id` equals `"step-" + steps[i].sourceLines.startLine`
> for every step index `i`.

### P-9 Completed trace has no Unresolved entries
> When outcome is `"completed"`, no entry in `entries` has label `"Unresolved"`.

```
∀ trace where trace.outcome === "completed" .
  trace.entries.every(e => e.label !== "Unresolved")
```

### P-10 Report is pure
> `generateReport(trace, meta)` returns the same string for equal inputs.

```
∀ (trace, meta) . generateReport(trace, meta) === generateReport(trace, meta)
```

---

## Constraints and invariants

- All public functions are synchronous except `computeRevisionId` (async SHA-256).
- No `Date.now`, no `Math.random`, no `process.env` reads inside engine functions.
- No class instances in the public API — plain objects and discriminated unions only.
- The engine never mutates its input arguments.
- `TraceEntry` objects in a `Trace` are frozen after construction (deep readonly).
- The `Trace` type is fully JSON-serialisable: no `undefined` values, no functions,
  no circular references.
