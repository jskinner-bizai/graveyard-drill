# Rehearsal Engine: Design

Scope: `packages/engine/src/`. Pure TypeScript, strict mode. No DOM, no network, no I/O.

---

## Module layout

```
packages/engine/
  src/
    parser.ts       : parse Markdown text into ParsedRunbook
    model.ts        : all shared types (re-exported as the public surface)
    rehearsal.ts    : runRehearsal pure function
    report.ts       : generateReport pure function
    hash.ts         : revisionId hashing utility
  src/index.ts      : barrel export
  tests/
    parser.test.ts
    rehearsal.test.ts
    report.test.ts
    properties.test.ts   : fast-check property tests
```

---

## Types (`model.ts`)

```ts
// Source location
// 1-based, inclusive on both ends.
export interface SourceRange {
  startLine: number;
  endLine: number;
}

// Dependency
export type DependencyKind = "resource" | "assumption";

export interface Dependency {
  name: string;
  kind: DependencyKind;
}

// Step
// A step as it comes out of the parser.
export interface ParsedStep {
  id: string;             // "step-<startLine>", stable per revision
  title: string;          // extracted heading or list item text
  sourceLines: SourceRange;
  bodyText: string;       // raw Markdown prose, never executed
}

// A step once the user has reviewed and confirmed its dependencies.
export interface Step {
  id: string;
  title: string;
  sourceLines: SourceRange;
  requiredDependencies: Dependency[];
}

// Runbook
export interface ParsedRunbook {
  revisionId: string;     // deterministic hash of raw document text
  steps: ParsedStep[];
}

// Scenario
export interface Scenario {
  name: string;
  availableResources: string[];   // names of resources that exist
  confirmedAssumptions: string[]; // names of assumptions the user vouches for
}

// Trace label
export type TraceLabel = "Observed" | "Assumed" | "Simulated" | "Unresolved";

// Trace entry: one event in the rehearsal timeline.
export interface TraceEntry {
  label: TraceLabel;
  stepId: string;
  stepTitle: string;
  dependencyName?: string;  // present for Observed / Assumed / Unresolved entries
  dependencyKind?: DependencyKind;
}

// Blocked location
export interface BlockedAt {
  stepId: string;
  sourceLines: SourceRange;
  missingDependencies: Dependency[];
}

// Trace
export type TraceOutcome = "completed" | "blocked";

// The part of a step a trace needs to name it. Carried on the trace so the report can
// say "Step 3, Title (lines 33-39)" from the trace alone.
export interface TraceStep {
  id: string;
  title: string;
  sourceLines: SourceRange;
}

export interface Trace {
  revisionId: string;
  scenarioName: string;
  outcome: TraceOutcome;
  entries: TraceEntry[];
  blockedAt: BlockedAt | null;  // null iff outcome === "completed"
  // Every step of the run in the order given, reached or not. Always set by
  // runRehearsal. Optional in the type so a trace built by hand still types.
  steps?: TraceStep[];
}

// Report metadata
export interface ReportMetadata {
  runbookTitle: string;
  scenarioName: string;
  totalSteps: number;
}
```

---

## `hash.ts`: revision id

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

## `parser.ts`: Markdown parser

### Algorithm

1. Compute `revisionId = computeRevisionIdSync(text)` from the original text before
   any normalisation.
2. Split the document into lines on CRLF, lone CR, LF, U+2028 or U+2029 (CRLF is tried
   first, so it is one break). Every resulting line carries no trailing carriage return
   and no line or paragraph separator. This means CRLF, CR-only, U+2028, U+2029 and LF
   documents produce the same line array for the same logical content (T-18, W3). A
   separator left inside a line would stop the heading and Required patterns from
   matching it before the title or the name is trimmed.
3. Track fence state as a cursor scans lines:
   - A line opens a fence when its first non-whitespace content (up to three leading
     spaces) is three or more backticks or three or more tildes. A backtick opener
     must have no other backtick on the rest of its line (CommonMark 4.5: the info
     string of a backtick fence cannot contain a backtick), so a code span such as
     three backticks, text, three backticks is plain text and opens nothing. A tilde
     opener may have backticks after the tildes.
   - The fence closes on the next line that starts with the same fence character
     repeated at least as many times, with at most three leading spaces, and nothing
     after the fence characters but spaces and tabs (`[ \t]*$`). `\s` is not used: a
     no-break space or a form feed after the fence characters means the line is not a
     closer (T-15, S4).
   - A fence can open after a top level list marker (`[-*+]` or digits then `.` or `)`,
     then one or more spaces). The opener rules above apply to the text after the
     marker. The line is still a step boundary. The closer of that block may have up to
     marker width (marker plus the spaces after it) plus three leading spaces (T-15, S5).
   - Widths are columns: a tab runs to the next tab stop of four columns, in the marker
     width and in the indentation of a closer. A hyphen, a tab and three tildes has its
     content at column four and a closer indented up to seven spaces (T-16, U2a).
   - The scanner remembers the content column of the current top level list item. A
     line that is not blank and starts left of it, or a step heading, ends the item. A
     fence opener on a continuation line of the item, indented from the content column
     by zero to three columns, opens a fence bound to the item (T-16, U2c).
   - A fence bound to a list item (opened after the marker or on a continuation line)
     also ends without a closer at a line that is not blank and starts left of the
     content column. That line is outside the fence and is read normally (T-16, U2b).
     This test comes first, before the test for a closing fence: such a line is never
     the closer. The list item and its fence end, and the line is then read at the top
     level, where a fence delimiter opens a new fence (T-17, V4).
   - An unclosed fence runs to end of document.
   - Lines inside a fence are skipped for step detection (but are retained in
     bodyText verbatim).
4. Outside a fence, identify step boundaries: a step starts at any ATX heading
   (`##` or `###`) with up to three leading spaces (four or more is not a heading,
   T-16, U3) or a top-level (not indented) ordered or unordered list item. A heading whose
   title is empty after trimming is not a boundary and does not end a list item (T-17, V7).
   A top level list item whose title is empty after trimming (a marker and then only
   white space) is not a boundary either (T-18, W6). It still reads as a list marker for
   the fence scan.
   Nested and indented list items belong to the enclosing step.
5. Each step spans from its start line to the line before the next step (or end of
   file).
6. Assign `id = "step-" + startLine`.
7. Extract `title` from the heading text or list item text.
8. `bodyText` is the raw text of the step's lines joined with LF.

### Line ending note

The `revisionId` is a hash of the exact text passed in. A CRLF document and its LF
twin produce the same step ids, titles, and source line ranges, but different revision
ids, and so do documents that use U+2028 or U+2029 as line breaks. This is intentional:
the revision id tracks the document as stored, not the normalised content.

### Signature

```ts
export function parseRunbook(text: string): ParsedRunbook;
```

No async, no I/O. The input is the full raw Markdown string.

---

## `rehearsal.ts`: deterministic engine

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
entries = []
for each step in steps (in order):
  missing = step.requiredDependencies
               .filter(d => not satisfied by scenario)

  for each dep in step.requiredDependencies (satisfied deps only):
    if dep.kind === "assumption" and dep.name in scenario.confirmedAssumptions:
      entries.push({ label: "Assumed", stepId, stepTitle, dependencyName, dependencyKind })
    if dep.kind === "resource" and dep.name in scenario.availableResources:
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

Both returns also carry `steps`: one `{ id, title, sourceLines }` per step of the run, in
the order given, built before the loop so a blocked trace lists the steps it did not
reach too. It adds no decision to the rehearsal. It only lets a reader of the trace name
a step by its position and its lines.

Snapshot rule (US-4.6): the returned trace holds no reference to the caller's objects.
`blockedAt.sourceLines` is a new `{ startLine, endLine }`, each item of
`blockedAt.missingDependencies` is a new `{ name, kind }`, and the ranges in `steps`
are new objects. A caller that edits its `Step` objects after the run cannot change the
trace or a report built from it later.

Key properties enforced by the algorithm:
- Strictly sequential: later steps are never visited if an earlier one blocks.
- No side effects: the function is closed over its arguments only.
- Satisfied-dependency entries always precede the step's `Simulated` entry.
- `Unresolved` entries are emitted at the step that caused the block.

---

## `report.ts`: plain-text report

### Signature

```ts
export function generateReport(trace: Trace, meta: ReportMetadata): string;
```

### Output structure

```
Graveyard Drill: Rehearsal Report
=================================
Runbook : <runbookTitle>
Scenario: <scenarioName>
Revision: <revisionId>
Steps   : <totalSteps>

Trace:

[Observed  ] Step 1, Check disk space (lines 4-11)  (resource: disk-space-ok)
[Assumed   ] Step 1, Check disk space (lines 4-11)  (assumption: host-reachable)
[Simulated ] Step 1, Check disk space (lines 4-11)
[Unresolved] Step 2, Restart service (lines 42-47)  (resource: systemd-available)

Blocked:

At      : Step 2, Restart service (lines 42-47)
Missing :
  - systemd-available (resource)

Disclaimer:

This report describes a simulation only.
A passing rehearsal does not mean production is safe.
Verify assumptions against the real environment before acting on this runbook.
```

The underline under the title is as long as the title.

A step is named the same way everywhere in the report, and in the same form as the dead
step sentence on screen: `Step N, Title (lines A-B)`. N is the position of the step in
`trace.steps` plus one, which is its position in document order. The lines are its
source range. The internal step id (`step-33`, built from the first source line) never
appears in the report. In the trace lines the dependency tag is padded to start in one
column, as wide as the longest step text. Same trace and metadata give the same text.

Fallback for a trace built without `steps`, which `runRehearsal` never returns: N is the
position of the step among the distinct steps of the entries in order of first
appearance, which is correct because a run reaches a prefix of its steps and every
reached step has at least one entry. The lines are shown only for the blocked step, from
`blockedAt`, and are left out for the others.

When outcome is `"completed"`,
the `Blocked:` section is replaced with:

```
Outcome:

All steps completed. No missing dependencies found.
```

The disclaimer is always present. Each of its three sentences is on its own line, so
the sentence `A passing rehearsal does not mean production is safe.` is never broken
across lines. No heading or separator uses a double hyphen as a dash. The web app
returns this output unchanged and holds no copy of the wording.

---

## Data flow

```
Raw Markdown text
       |
       v
  parseRunbook(text)
       |  returns ParsedRunbook { revisionId, steps: ParsedStep[] }
       |
       v  (user reviews, confirms, attaches dependencies)
  Step[]  +  Scenario  +  revisionId
       |
       v
  runRehearsal(steps, scenario, revisionId)
       |  returns Trace { revisionId, entries, blockedAt, outcome }
       |
       v
  generateReport(trace, meta)
       |  returns string
       v
  plain-text report
```

Replay is simply calling `parseRunbook` on the edited text (new `revisionId`),
building a fresh `Step[]` from the new `ParsedStep[]`, and calling `runRehearsal`
again. The old `Trace` object is untouched.

---

## Correctness properties for fast-check

These are the properties that property-based tests in `properties.test.ts` must cover.

### P-1 Determinism

For any (steps, scenario, revisionId), `runRehearsal` returns a structurally equal
`Trace` on every call.

```
for all input . runRehearsal(input) deepEqual runRehearsal(input)
```

### P-2 Revision binding

The `revisionId` on the returned `Trace` equals the `revisionId` passed in.

```
for all (steps, scenario, rid) . runRehearsal(steps, scenario, rid).revisionId === rid
```

### P-3 No transition without satisfied dependencies

Every `Simulated` entry in the trace corresponds to a step whose
`requiredDependencies` are all satisfied by the scenario.

```
for all trace, entry where entry.label === "Simulated" .
  let step = steps.find(s => s.id === entry.stepId)
  step.requiredDependencies.every(d => satisfiedBy(d, scenario))
```

### P-4 Blocked outcome iff missing dependency exists

The trace outcome is `"blocked"` if and only if `blockedAt` is non-null.

```
for all trace . (trace.outcome === "blocked") iff (trace.blockedAt !== null)
```

### P-5 Prefix preservation on block

When the outcome is `"blocked"`, the entries that belong to steps that come
strictly before the blocked step are identical to those that would appear if the
rehearsal ran on only those earlier steps.

Note: the blocked step itself may emit `Observed` or `Assumed` entries for its
satisfied dependencies before the first `Unresolved` entry. Those entries carry
the blocked step's `stepId` and are therefore not part of the prefix being
compared. The comparison is made on entries filtered by `stepId`, not by position
in the entry list relative to the first `Unresolved` entry.

### P-6 Revision id stability

`parseRunbook(text).revisionId` is the same on every call with the same `text`.

```
for all text . parseRunbook(text).revisionId === parseRunbook(text).revisionId
```

### P-7 Revision id sensitivity

`parseRunbook(text1).revisionId !== parseRunbook(text2).revisionId`
whenever `text1 !== text2`.

(Tested with arbitrary string pairs that differ in at least one character.)

### P-8 Step id stability

`parseRunbook(text).steps[i].id` equals `"step-" + steps[i].sourceLines.startLine`
for every step index `i`.

### P-9 Completed trace has no Unresolved entries

When outcome is `"completed"`, no entry in `entries` has label `"Unresolved"`.

```
for all trace where trace.outcome === "completed" .
  trace.entries.every(e => e.label !== "Unresolved")
```

### P-10 Report is pure

`generateReport(trace, meta)` returns the same string for equal inputs.

```
for all (trace, meta) . generateReport(trace, meta) === generateReport(trace, meta)
```

### P-11 Fence isolation

For any list of step-title strings, building a document from those titles as headings
and then inserting a fenced block containing a fake heading inside one of the steps
must leave the total step count and every step's title unchanged.

```
for all titles (non-empty list), fenceIdx .
  let plainDoc = titles.map(t => "## " + t + "\nbody line").join("\n")
  let fencedDoc = same but step[fenceIdx] has a ``` block with "## fake" inside
  parseRunbook(plainDoc).steps.length === parseRunbook(fencedDoc).steps.length
  parseRunbook(plainDoc).steps[i].title === parseRunbook(fencedDoc).steps[i].title for all i
```

### P-12 CRLF transparency

For any document made of LF-separated lines, converting every LF to CRLF produces a
parse result with the same step ids, titles, and source line ranges. The revision ids
differ because the raw text differs.

```
for all lfText .
  let crlfText = lfText.replace(/\n/g, "\r\n")
  let lfR = parseRunbook(lfText), crlfR = parseRunbook(crlfText)
  lfR.steps.length === crlfR.steps.length
  for all i . lfR.steps[i].id === crlfR.steps[i].id
           && lfR.steps[i].title === crlfR.steps[i].title
           && lfR.steps[i].sourceLines deepEqual crlfR.steps[i].sourceLines
  if crlfText !== lfText then lfR.revisionId !== crlfR.revisionId
```

---

## Constraints and invariants

- All public functions are synchronous except `computeRevisionId` (async SHA-256).
- No `Date.now`, no `Math.random`, no `process.env` reads inside engine functions.
- No class instances in the public API (plain objects and discriminated unions only).
- The engine never mutates its input arguments.
- `TraceEntry` objects in a `Trace` are frozen after construction (deep readonly).
- The `Trace` type is fully JSON-serialisable: no `undefined` values, no functions,
  no circular references.
