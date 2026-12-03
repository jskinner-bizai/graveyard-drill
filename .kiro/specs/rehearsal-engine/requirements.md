# Rehearsal Engine: Requirements

Scope: `packages/engine` only. No DOM, no network, no I/O, no language-model calls at runtime.

---

## User Stories and EARS Acceptance Criteria

### US-1 Parse a Markdown runbook

As a user, I want to paste a Markdown document and have it parsed into a stable,
numbered list of steps, so that I can reason about the runbook without running it.

**US-1.1:** When a Markdown string is parsed, the engine SHALL return a list of
`ParsedStep` objects, one per recognised step, in document order.

**US-1.2:** When a step is parsed, its `id` SHALL be derived solely from the step's
source position within that revision (e.g. `step-<line>`) and SHALL be stable across
repeated parses of the same text.

**US-1.3:** When a step is parsed, its `sourceLines` field SHALL record the exact
1-based start and end line numbers of the step's source passage.

**US-1.4:** When a Markdown string is parsed, the engine SHALL compute a `revisionId`
that is a deterministic hash of the full document text. The same text always produces
the same `revisionId`; different texts always produce different `revisionId`s.

**US-1.5:** When the document text changes by any character, the `revisionId` SHALL
change.

**US-1.6:** The parser SHALL treat all Markdown content as inert text. No code block,
inline code, or shell command SHALL be executed or evaluated.

**US-1.7:** When the parser encounters a fenced code block (opened by a line whose
first non-whitespace characters are three or more backticks or three or more tildes,
up to three leading spaces allowed), it SHALL NOT treat any line inside that fence as
a step boundary. The fence closes on the next line that starts with the same fence
character repeated at least as many times, with at most three leading spaces, and
nothing after the fence characters but spaces and tabs. A no-break space, a form feed
or any other character after the fence characters means the line is not a closer, so
the fence stays open. An unclosed fence runs to end of document. A line that starts
with three or more backticks and has another backtick later on the same line is not a
fence opener (CommonMark 4.5: the info string of a backtick fence cannot contain a
backtick), so a code span such as three backticks, the words quiet mode, three
backticks, opens no fence and a step heading after it is still found. A tilde fence
may have backticks after the tildes.

A fence can also open directly after a top level list marker (`-`, `*` or `+`, or
digits followed by `.` or `)`, then one or more spaces), as in a line that is a hyphen,
a space, three tildes and the word text. The same opener rules apply to the text after
the marker. The list item is still a step, with the text after the marker as its title.
The closing fence of such a block may be indented by up to the width of the marker and
the spaces after it, plus three spaces. Lines inside the block start no step.

The width of a marker is counted in columns, with a tab running to the next tab stop of
four columns. A hyphen, a tab and three tildes has its content at column four, so the
closer of that block may be indented up to seven spaces. A fence that opened inside a
list item (after its marker, or on one of its continuation lines) ends without a closer
when a line that is not blank starts left of the content column of that list item. That
line is outside the fence and is read normally: a heading there is a step. This check
comes before the check for a closing fence. A line that starts left of the content
column is never the closer of that fence, even when it is made of the fence characters:
the list item and its fence end first, and only then is the line read, at the top
level, where a fence delimiter opens a new fence. For example, a hyphen, a space and
the word Example, then a line of two spaces and three tildes with the word text, then
a line of three tildes at the left edge, then another line of three tildes at the left
edge, then a heading Release: the first bare line ends the list item and opens a
top level fence, the second closes it, and Release is a step. A fence can
also open on a continuation line of a top level list item, indented from the content
column of the item by zero to three columns, as in a hyphen, a space and the word
Example, then a line of four spaces and three tildes. Its closer may be indented up to
the content column plus three. A heading that is a step boundary ends the list item it
stands in, so a later indented line is not read against that item. A tab in the
indentation of a closer counts to the next tab stop of four columns too.

**US-1.9:** A step boundary outside a fence is an ATX heading of level two or three
(`##` or `###`, then white space and the title) with up to three leading spaces, as in
CommonMark, or a top level list item at the left edge. A line with four or more leading
spaces before the hashes is not a heading and starts no step. A heading whose title is
empty after trimming (hashes, then only white space) is not a step boundary either: it
starts no step, and the lines under it belong to the step before it, or to no step when
there is none. The same holds for a top level list item: a marker followed only by white
space, as in a hyphen and two spaces, or `1)` and two spaces, has a title that is empty
after trimming and is not a step boundary. A step has a title.

**US-1.8:** When the input text contains CRLF, lone CR, LF, U+2028 (line separator)
or U+2029 (paragraph separator) line endings (or any mix), the parser SHALL split on
all five patterns, so each of U+2028 and U+2029 is a line break exactly as a lone CR
is. A separator never stays inside a line, where it would stop a heading or a Required
line from being read before its title or name could be trimmed. The resulting step ids,
titles, and source line ranges SHALL be identical to those produced from the same
logical lines joined with LF. The `revisionId` is computed from the exact original
text, so a CRLF document and its LF twin have different revision ids, and so does a
document that uses U+2028 or U+2029 and its LF twin.

---

### US-2 Model steps, dependencies, and a scenario

As a user, I want to attach a list of required dependencies to each step and declare
which resources and assumptions exist in a scenario, so that the engine knows what is
available before rehearsal starts.

**US-2.1:** When a user defines a step, it SHALL carry a non-empty `id`, a human-readable
`title`, a `sourceLines` range, and a (possibly empty) list of `requiredDependencies`.

**US-2.2:** When a dependency is defined, it SHALL have a `name` (string key) and a
`kind` from the set `{ "resource" | "assumption" }`.

**US-2.3:** When a scenario is defined, it SHALL declare a set of available resource
names and a set of confirmed assumption names. Both sets may be empty.

**US-2.4:** A dependency is considered satisfied when its `name` is present in the
scenario's corresponding set.

**US-2.5:** The model SHALL be representable as plain JSON-serialisable TypeScript
types with no class instances or functions.

---

### US-3 Deterministic rehearsal with four trace labels

As a user, I want to run a rehearsal and receive a trace where every entry is labelled
with exactly one of four states, so that I can read the outcome without ambiguity.

**US-3.1:** When a rehearsal is run, the engine SHALL return a `Trace` that includes
the `revisionId` of the runbook it was produced from.

**US-3.2:** When a step is reached and all its dependencies are satisfied, the engine
SHALL add a `TraceEntry` with label `"Simulated"`.

**US-3.3:** When a step declares a dependency that is in the scenario's confirmed
assumptions set, the engine SHALL add a `TraceEntry` with label `"Assumed"` for that
dependency before the step entry.

**US-3.4:** When a step declares a dependency that is in the scenario's available
resources set, the engine SHALL add a `TraceEntry` with label `"Observed"` for that
dependency before the step entry.

**US-3.5:** When a step is reached and at least one dependency is missing from the
scenario, the engine SHALL add a `TraceEntry` with label `"Unresolved"` for each
missing dependency.

**US-3.6:** When given the same runbook text, scenario, and step list, the engine
SHALL return an identical `Trace` on every invocation. The result is fully determined
by its inputs.

**US-3.7:** The engine SHALL NOT throw an exception for any valid input. A blocked
rehearsal is a normal return value.

---

### US-4 Blocked rehearsal exposes the dead step

As a user, when a rehearsal stops, I want to know exactly which step blocked, what
source lines it came from, and which dependency was missing, so that I can fix the
runbook.

**US-4.1:** When a step's dependency is missing, the engine SHALL stop advancing the
rehearsal at that step.

**US-4.2:** When the rehearsal stops, the returned `Trace` SHALL include a
`blockedAt` field containing: the `stepId` of the blocked step, its `sourceLines`,
and the list of `missingDependencies` (each with `name` and `kind`).

**US-4.3:** When the rehearsal stops, the trace entries produced before the blocked
step SHALL be preserved in full.

**US-4.4:** When all steps complete without a missing dependency, `blockedAt` SHALL
be `null` and the trace SHALL carry an `outcome` of `"completed"`.

**US-4.5:** When the rehearsal stops on a blocked step, the trace SHALL carry an
`outcome` of `"blocked"`.

**US-4.6:** Every part of a returned `Trace` SHALL be a snapshot taken when the run
finishes. `blockedAt.sourceLines`, each entry of `blockedAt.missingDependencies` and
each range in `steps` SHALL be new objects, not references to the caller's `Step`
objects. A caller that edits its steps or dependencies after the run SHALL NOT change
the trace, so the `Unresolved` entries and `blockedAt.missingDependencies` of one trace
always describe the same run, and so does a report built from it later.

---

### US-5 Replay against an edited runbook keeps revision history

As a user, I want to edit the runbook and replay the same scenario so that I get a
new trace bound to the new revision, while the old trace retains its original
revision id.

**US-5.1:** When a runbook is edited, parsing the new text SHALL produce a new
`revisionId` different from the original.

**US-5.2:** When a rehearsal is replayed against the edited runbook, the new `Trace`
SHALL carry the new `revisionId`.

**US-5.3:** When an old `Trace` is kept in memory or serialised, its `revisionId`
SHALL remain the value it held at the time it was produced. The engine SHALL NOT
mutate existing traces.

**US-5.4:** When two traces from different revisions are compared, the `revisionId`
field SHALL be sufficient to distinguish them.

---

### US-6 Plain-text rehearsal report

As a user, I want to export a plain-text rehearsal report so that I can share or
archive the outcome without a browser.

**US-6.1:** When a report is generated, it SHALL include the `revisionId`, the
runbook title or filename hint, the scenario name, and the total step count.

**US-6.2:** When a report is generated, it SHALL include one line per trace entry,
each showing the label (`Observed` / `Assumed` / `Simulated` / `Unresolved`), the
step title, and the dependency name where applicable.

**US-6.3:** When the rehearsal outcome is `"blocked"`, the report SHALL include a
clearly marked section showing the blocked step named as US-6.8 describes (step number,
title and source lines, and not the internal step id), and each missing dependency.

**US-6.4:** When the rehearsal outcome is `"completed"`, the report SHALL state that
all steps passed without a missing dependency.

**US-6.5:** The report function SHALL be pure: same `Trace` and metadata always
produce the same string. It SHALL NOT write to any file or stream.

**US-6.6:** The report SHALL NOT claim that a passing rehearsal means production is
safe. It SHALL include a disclaimer stating that rehearsal is simulation only.

**US-6.7:** The report title SHALL read `Graveyard Drill: Rehearsal Report`. The
disclaimer SHALL contain this sentence on one line of its own:
`A passing rehearsal does not mean production is safe.` No heading, separator or
title in the report SHALL use a double hyphen as a dash. The report generator in
`packages/engine/src/report.ts` SHALL be the only place the report wording is
written; the web app returns its output unchanged.

**US-6.8:** Wherever the report names a step (every trace line and the blocked
section) it SHALL use the step number in document order, the step title and the
source lines, in the form `Step 3, Obtain flush permission from the on-call lead
(lines 33-39)`, the same form the dead step sentence uses on screen. The internal step
id (`step-<startLine>`) SHALL NOT appear anywhere in the report. The same document,
scenario and assumptions SHALL still give the same report text. When the trace does not
carry a value the report needs for this, the smallest value that carries it SHALL be
added to the trace, and `runRehearsal` SHALL set it.
