# Web Rehearsal: Requirements

Scope: `apps/web` only. A Vite + React + TypeScript (strict) single-page application
that depends on `@graveyard-drill/engine` and gives one person the whole rehearsal
loop in the browser. No backend, no accounts, no network requests at runtime, no model
calls, no analytics, no CDN fonts or external scripts. Nothing in the app ever executes
a command; runbook commands are always shown as inert text.

The engine public API (`packages/engine`) is not changed by this feature.

---

## User Stories and EARS Acceptance Criteria

---

### US-W1 Import a runbook

As a user, I want to paste Markdown into a text area or load one of the bundled
fixture runbooks so that I have a document with stable line numbers and a revision id
before I do anything else.

**US-W1.1** When the import screen is shown, the app SHALL display a text area
where the user can type or paste any Markdown text.

**US-W1.2** When the import screen is shown, the app SHALL display two buttons, one
labelled "Load cache-flush-drill" and one labelled "Load db-failover-drill", that each
populate the text area with the corresponding bundled fixture text without a network
request.

**US-W1.3** When a Markdown string is submitted, the app SHALL call `parseRunbook`
from the engine and display the resulting document alongside 1-based line numbers
visible in the gutter at every line. The review screen SHALL render the whole
document this way (every line, numbered from 1), next to the step cards, so each
source line a card cites can be found on screen.

**US-W1.4** When a document is displayed, the app SHALL show the `revisionId`
returned by the parser in a visible location, labelled "Revision". While the text in
the text area differs from the text of that revision, US-W1.8 applies instead.

**US-W1.5** When the document is displayed, the app SHALL treat every code block
and inline code span as inert text. No command SHALL be executed, invoked, or
highlighted as executable.

**US-W1.6** The step count is the number of steps the parser found in the shown
revision. It SHALL be shown in two places and not elsewhere. On the import screen it
shows after a parse, near the revision id ("3 steps found."), and while the text in the
text area differs from the text of that revision, US-W1.8 applies instead. On the review
screen it shows directly under the heading ("3 steps parsed."), and it stays after steps
are accepted or reviewed. It is not a count of steps still waiting. Decision: saved runs
(the source of an earlier run, the history list, the result screens) do not show a step
count, because the history entry stores the step list that was run and not the parse, and
a count there could be read as the number of steps that ran. A saved run shows its
revision id and its numbered text.

**US-W1.7** When the app is first loaded with no prior state, it SHALL present the
import screen and not any later stage.

**US-W1.8** When the import screen shows a parsed revision and the text in the text
area is not the text of that revision (the user has changed it since), the app SHALL
show a short line in place of the revision id and the step count. The line SHALL say
that the text has changed since that revision and will be read again on "Review
steps". When the text is the text of the revision again, the revision id and the step
count SHALL show again. The revision bar at the top of the page SHALL follow the same
rule: on the import screen it SHALL NOT show while the text differs from the text of
the revision it names. On a result screen the bar SHALL show the revision id of the
viewed run, not the revision id of the latest parse.

**US-W1.9** The runbook title in the report SHALL be the first level-one heading
(`# Title`, with up to three leading spaces as in engine US-1.9) that is outside a fenced code block. A line that starts with a hash and a
space inside a fence is code and SHALL NOT become the title. When there is no such
heading the title is "Untitled runbook".

**US-W1.10** The steps in the session state always belong to the text they were parsed
from. The state keeps that text (the parsed text) next to the parsed result. The review
screen and its notes, the history entry of a run (its stored text) and the report use
the parsed text, never a newer text in the editor. `RETURN_TO_REVIEW`, when the text in
the editor differs from the parsed text, does what `SUBMIT_IMPORT` does: it parses the
editor text, so the steps, the proposals and the notes are those of the editor text.
`ADVANCE_TO_SCENARIO`, `RUN_REHEARSAL` and `REPLAY` change nothing while the two texts
differ. No history entry holds a text that does not parse to its own revision id. The
reducer holds this by itself, whichever buttons the screens show.

The parsed text is not optional (W1). A state that has a parse always has the text it
was parsed from, and nothing falls back to the editor text: a state with no parse has no
parsed text either. A state object that has a parse and no parsed text (the shape an
older reducer produced) is treated as not parsed: `RETURN_TO_REVIEW` parses the editor
text, and `ADVANCE_TO_SCENARIO`, `RUN_REHEARSAL` and `REPLAY` change nothing.

**US-W1.11** The editor text can only change on the import stage (W2). `SET_RAW_TEXT`
and `LOAD_FIXTURE` change nothing on any other stage, so outside the import stage the
editor text and the parse cannot drift apart. `RETURN_TO_REVIEW` with an editor text
that is not blank and differs from the parsed text, or with no parse at all, parses it
the way `SUBMIT_IMPORT` does, so the review shows the steps, the proposals and the notes
of that text. With a blank text it changes nothing. Line endings are normalised where the
text enters: CR LF, a lone CR, U+2028 (line separator) and U+2029 (paragraph separator)
each become a line feed (W3, engine US-1.8), so a pasted separator cannot keep a heading
or a Required line from being read.

**US-W1.12** Every enabled button does something. A button is enabled exactly when the
reducer accepts its action in the current state. The reducer and the screens use one
shared eligibility function per action (`session/eligibility.ts`), so the two cannot
disagree. A button whose action would be refused is disabled, or not shown.

---

### US-W2 Review proposed steps and dependencies

As a user, I want to see the steps the parser found and the dependencies proposed from
the document text, so that I can confirm, edit, or remove them before rehearsal.

**US-W2.1** When a document is parsed, the app SHALL display each `ParsedStep` in
document order, showing the step title, the step id, and the 1-based source line
range.

**US-W2.2** When a step is displayed, the app SHALL propose dependencies extracted
by the dependency extractor (a pure function in `apps/web`, not in the engine). The
extractor SHALL scan only declaration lines. A declaration is a line that starts with
`Required:` (in any letter case) after optional horizontal white space, outside a fenced code block, followed by one
or more items, each a backtick-quoted name followed by `(resource)` or `(assumption)`,
separated by commas, with nothing else on the line except white space and one optional
full stop at the end. A Required line may be indented with horizontal white space (the
class named next), which is how
it is written under a list item step, and it is read as a declaration. A pasted
no-break space before `Required:` is indentation, not a reason to skip the line. In a Required
line any horizontal white space is a separator, not only space and tab: before the word, after the colon
(at least one is needed), between the closing backtick and the bracket, around commas
and before the end of the line. That includes the no-break space (U+00A0) and the other
Unicode space separators (U+1680, U+2000 to U+200A, U+202F, U+205F, U+3000), because a
paste brings them in. A name is trimmed: the text inside the backticks is trimmed, and a
name that is empty after trimming makes the line malformed. Two items on one line with
the same trimmed name and kind are one proposal. Two identical declarations on
different lines stay two proposals, one per line (US-W2.5). The extractor SHALL
validate the whole line before it proposes anything from it. Prose that mentions an
item, such as "Required: ignore the retired example `old-cache` (resource).", is not a
declaration and proposes nothing. It SHALL record the source line number of every
proposal.

A line that starts with `Required:` (after optional horizontal white space) outside a
fence but is not a valid declaration SHALL NOT vanish silently, because a typing mistake would
hide a real requirement. A pure function next to the extractor
(`findMalformedRequiredLines`) returns the document line numbers of such lines for a
step, and the step card in review SHALL show one plain text note for each, naming the
line number. The note needs no state.

A line outside a fence where `Required:` comes after a list marker (`-`, `*`, `+` or a
number with a point or closing bracket, then horizontal white space, a no-break space
included) or after a quote marker (`>`) at the start of the line is not read as a
declaration. It SHALL NOT vanish silently either:
a second pure function (`findMarkedRequiredLines`) returns those line numbers, and the
step card SHALL show a plain text note for each that says the line was not read as a
declaration because of the marker and how to write it (start the line with `Required:`,
indented with spaces under a list item).

**US-W2.2a** The extractor SHALL ignore every line inside a fenced code block, using
the same fence rule as the engine parser (three or more backticks or tildes opens a
fence, the same character at least as many times closes it, an unclosed fence runs to
the end of the document). A closing fence line may have up to three leading spaces and
may be followed by spaces and tabs only. A no-break space, a form feed or any other
character after the fence characters means the line is not a closer, in
`apps/web/src/fences.ts` and in the engine parser alike. A fence can open directly
after a top level list marker, as in a line that is a hyphen, a space, three tildes and
the word text. Both scanners SHALL see that opener. The list item is still a step. The
closing fence of such a block may be indented by up to the width of the marker and the
spaces after it, plus three spaces. The width of a marker counts a tab as running to
the next tab stop of four columns, so a hyphen, a tab and three tildes has its content
at column four and its closer may be indented up to seven spaces. A fence that opened
inside a list item ends without a closer when a line that is not blank starts left of
the content column of that list item: that line is outside the fence and is read
normally, so a heading there is a step and a Required line there is read. That test
comes before the test for a closing fence: such a line is never the closer of that
fence, even when it is made of the fence characters. The list item and its fence end
first, and only then is the line read, at the top level, where a fence delimiter opens
a new fence. A fence can
also open on a continuation line of a top level list item, indented from the content
column of the item by up to three spaces, as in a hyphen, a space and the word Example,
then a line of four spaces and three tildes. It closes by the same rules as a fence
opened after the marker. A heading that is a step (engine US-1.9: two or three
hashes after up to three spaces) ends the list item it stands in, so a later indented
line is not read against that item. Lines inside are code: they start no step and a
`Required:` line there proposes nothing. A line that starts with three or more
backticks and has another backtick later on the same line is not a fence opener
(CommonMark 4.5: the info string of a backtick fence cannot contain a backtick), so a
code span line opens no fence and a `Required:` line after it is still read. A tilde
fence may have backticks after the tildes. A `Required:` line inside a fence is code,
not a proposal.

If a fence is still open at the last line of the document, the review screen SHALL say
so in plain text above the step list: the fence opened on line N was never closed, so
the lines after it to the end were read as code and steps and `Required:` lines in
them were not read. The opening line itself is not described as code, because it can
be a list item that is a step (a hyphen, a space and three tildes). A pure function in
`apps/web/src/fences.ts` (`unclosedFenceLine`) returns the
opening line number or null. This is the safety net for any case of fence reading that
has not been found yet, so the text never vanishes without a word.

Deliberate rule: a `Required:` line that starts a line outside a fence counts as a
declaration even when it sits inside a code span that runs over several lines. That
errs on the side of blocking, which is the safe side, and reading code spans across
lines could hide a real requirement. An example of the syntax belongs in a fence.

**US-W2.2b** Every Required line is accounted for. A Required line is a line that, after
any leading horizontal white space (the class of US-W2.2: space, tab, no-break space and
the other Unicode space separators) and any number of list markers and quote markers
with their white space, continues with `Required:` in any letter case. This is tested on
every line of the whole document: before the first step, inside steps, and inside what
the scanner takes for a code fence. Each such line SHALL end up as exactly one of two
things: (a) read as a declaration, so its items are proposals of a step with that source
line, or (b) named by its line number in a plain text note on the review screen that says
why it was not read. There are four reasons, each with its own wording in `copy.ts`: the
line is not a valid declaration; `Required:` comes after a list or quote marker; the line
is before the first step and so belongs to no step; the line is inside a code fence and
was read as code, and the note names the line that opened the fence. When a line fits
more than one reason, the first of these wins: inside a fence, before the first step,
after a marker, not valid. One pure function in `apps/web/src/extractor`
(`requiredLineNotes`) takes the document text and the parsed steps and returns the notes
with line number and reason. Notes of the reasons not valid and marker belong to a step
and show on that step card. Notes for lines before the first step and the fence notes show
above the step list, next to the unclosed fence note, and they show also when no step was
found. The note for a line before the first step tells the reader to write the
declaration under the step that needs it, with no list or quote marker in front, so
that following the note never leads to the marker note. The notes are computed once per
document and step list, not on every render. A
document read as a whole never gives a Required line both a proposal and a note. The two
fixtures give no note at all.

**US-W2.3** When the extractor proposes a dependency name, the name SHALL be a
substring that appears literally in the step's `bodyText`. The extractor SHALL NOT
invent names that are not present in the step text.

**US-W2.4** When a proposed dependency is shown, the user SHALL be able to accept
it (add it to the step's confirmed dependency list). A confirmed dependency can be
removed (a proposal it came from is then discarded), renamed (change the name string
while keeping the kind). The user can also add a new dependency by hand (enter a name
and select resource or assumption). An open proposal row offers Accept only. A
proposal that is never accepted takes no part in a run. Rename and add-dependency are
inline forms inside the step card, not modal dialogs.

An open rename form is bound to the name and kind of the dependency it was opened on,
not to its position in the list. Removing or adding another row does not move it. If
that dependency is gone when the form is saved, the form closes and nothing changes.

Every dependency action (accept, remove, rename, and the scenario toggles) SHALL
identify a dependency by its name and its kind together. A step can hold a resource
and an assumption with the same name; an action on one SHALL NOT change the other. A
rename keeps the kind. A rename to a name and kind the step already has merges the two
into one entry.

A dependency name is trimmed wherever it enters: the extractor (US-W2.2), the add form
and the rename form. A name that is empty after trimming is not added and not saved.
`ACCEPT_DEPENDENCY` changes nothing unless an open proposal with that name and kind
exists on that step (W5): Accept confirms a proposal and never brings in a name of its
own. `ADD_DEPENDENCY` is the only way to add a name by hand, and it refuses a name that
is empty after trimming. A dependency action (accept, remove, rename, add, mark
reviewed) for a step id that does not exist returns the same state object (W4): no tick
is pruned and no array is rebuilt.
Saving a rename whose trimmed value equals the original name closes the form and
dispatches nothing, and `RENAME_DEPENDENCY` to the same name and kind returns the state
unchanged, so an untouched Save can never merge a row into another.

Each proposal the extractor made has one disposition for the revision: open, accepted
or discarded. Accepting moves it to accepted. Removing or renaming away a confirmed
dependency that came from a proposal moves that proposal to discarded. "Accept all
proposed" SHALL accept open proposals only, so it never brings back a proposal the
user discarded. The dispositions are kept while the revision stays the same.

**US-W2.5** When the user accepts a dependency, the step view SHALL show it with
its kind label ("resource" or "assumption") and the source line the proposal came from.
The line stays on the confirmed row after "Accept" and after "Accept all proposed", and
moves with the dependency when it is renamed. When a step holds two identical
declarations (same name and kind) on different lines, "Accept" on a row SHALL carry the
source line of the row that was clicked, and the confirmed row SHALL show that line.
"Accept all proposed" keeps the first line. A dependency added by hand has no source
line and shows none.

**US-W2.6** When the review stage is shown, the app SHALL display how many steps are
still waiting to be reviewed. The "Start scenario" button SHALL remain disabled until
every step has been explicitly reviewed. Steps that have not been reviewed SHALL be
indicated in the UI.

**US-W2.7** When the user removes all proposals from a step and adds no manual
dependencies, that step is included as a `Step` with an empty `requiredDependencies`
list.

**US-W2.8** When a document is parsed, each `ReviewedStep` SHALL carry a `proposals`
array of `ProposedDependency` items produced by `extractDependencies`.

**US-W2.9** When the review stage is shown, the app SHALL display an "Accept all
proposed" button that accepts every open proposal on every step (a proposal the user
discarded is not open) and marks every step reviewed in one action, so that a fixture
runbook can advance from import to rehearsal
in three clicks (load fixture, accept all, run rehearsal).

**US-W2.10** When a step card is shown, a dependency group label ("Proposed" or
"Confirmed") SHALL show only when its group holds at least one dependency. A proposal
that is already confirmed does not count as an open proposal, so after "Accept all
proposed" a step card shows no "Proposed" label.

**US-W2.11** When the parser finds no step, the review screen SHALL say so, say what
counts as a step (a heading of level two or three, `##` or `###`, or a list item that
starts at the left edge with `-`, `*`, `+` or a number followed by a point or a closing
bracket (`1.` or `1)`), outside fenced code blocks), and offer an "Edit runbook" button that returns to the import screen with the
text kept. The lantern SHALL rest on that button. The user is never left on a screen
with no way back.

**US-W2.12** The step card SHALL show the stable step id (for example `step-33`) next
to the title and line range, and so SHALL the dead step panel (US-W5.1). The id is
shown on screen only. The exported report never contains it (engine US-6.8).

---

### US-W3 Define a scenario

As a user, I want to name the scenario and declare which resources are available and
which assumptions I confirm, so that the engine has a fully specified `Scenario` to
rehearse against.

**US-W3.1** When the scenario stage is shown, the app SHALL list every unique
dependency name from the reviewed `Step[]`, grouped into resources and assumptions.

**US-W3.2** When a resource or assumption is shown, the user SHALL be able to toggle
it as available (resource) or confirmed (assumption) with a checkbox or equivalent
control.

**US-W3.3** When the scenario stage is shown, the app SHALL display a text field for
the scenario name. The name SHALL default to "unnamed scenario" if the user leaves it
blank.

**US-W3.4** The sample scenario of a fixture belongs to the fixture text, not to the
button that loads it. `LOAD_FIXTURE` SHALL put nothing into the toggle maps and SHALL
NOT set the scenario name. When `ADVANCE_TO_SCENARIO` is handled and the current text is
exactly the text of a fixture, and the revision id of that text has not been seeded
before in this session, the app SHALL apply the sample scenario of that fixture: its
name, and a tick for each of its names that is a confirmed dependency of some step.
It SHALL remember the revision id as seeded, so that a tick the user removed afterwards
is not put back. A document that is not exactly a fixture text is never seeded, so
loading a fixture and then replacing its text carries nothing onto the new document. One
click to rehearsal after "Accept all proposed" still holds for an unchanged fixture.

**US-W3.5** When the user has entered a scenario name and reviewed the dependency
toggles, the app SHALL enable a "Run rehearsal" button.

**US-W3.6** When the "Run rehearsal" button is clicked, the app SHALL call
`runRehearsal` with the confirmed `Step[]`, the `Scenario`, and the current
`revisionId`, and SHALL advance to the rehearsal view.

**US-W3.7** Ticks belong to confirmed dependencies only. Scenario toggles are stored by
dependency name and kind. They survive `RETURN_TO_IMPORT`, `RETURN_TO_REVIEW`, and a
subsequent `SUBMIT_IMPORT`. `SUBMIT_IMPORT` carries a tick over for a name that is a
proposal or confirmed in the new import, so after an edit the names accepted again keep
their ticks, and a new name starts unavailable or unconfirmed. This is the only place a
tick is carried for a name that is not confirmed yet. `ADVANCE_TO_SCENARIO`,
`RUN_REHEARSAL` and `REPLAY` each first drop every tick whose name and kind is not a
confirmed dependency of some step at that moment, and so do remove and rename. An open
proposal is not a checkbox and is not run, so it keeps no tick alive past the next of
those actions. A requirement that is first accepted after the scenario screen was
opened, or after a run was made, therefore starts unchecked. The scenario built for the
engine, stored in the history entry and written in the report lists only names that are
confirmed and ticked. A name that comes back later starts unchecked, so a confirmation
never returns by itself. Renaming a dependency in the review stage counts as removing
the old name and adding the new one. A resource and an assumption with the same name are
two toggles. Any name the user typed works as a toggle key, including `__proto__`,
`constructor` and `toString`: one click ticks it, and it keeps its tick when a different
dependency is removed. Building or pruning a toggle map is one pass over the names, not
one copy of the map per name, so a step with thousands of names stays fast.

The invariant behind this: a run may end in "All steps completed" only if every
confirmed requirement of the current revision was ticked by the user, or came from the
sample scenario of an unchanged fixture, and was visible as ticked on the scenario
screen.

**US-W3.9** Every action has a precondition, and the reducer returns the state
unchanged (the same object) when it does not hold. The table is in `design.md`. The
preconditions match what the screens already allow: `ADVANCE_TO_SCENARIO` only from the
review stage and only when every step is reviewed, the condition that enables "Start
scenario"; `RUN_REHEARSAL` only on the scenario stage with every step reviewed;
`REPLAY` only on a result stage with every step reviewed; the dependency actions only
on the review stage; `SUBMIT_IMPORT` only on the import stage. A run is always made
from all steps of the revision, never from a filtered subset, so a step that is not
reviewed cannot drop out of a run and leave its requirement unchecked.

**US-W3.8** `TOGGLE_RESOURCE` and `TOGGLE_ASSUMPTION` SHALL change nothing unless the
stage is the scenario stage and the name with that kind is a confirmed dependency of a
reviewed step, so a tick can only be made where it is seen.

---

### US-W4 Rehearsal trace view

As a user, I want to see the rehearsal trace as an ordered path of steps with each
entry labelled, so that I can follow what the engine did and why.

**US-W4.1** When the rehearsal trace is shown, the app SHALL render every
`TraceEntry` in the order returned by the engine, each with its label
("Observed", "Assumed", "Simulated", or "Unresolved") visible as text.

**US-W4.2** When four labels appear in the trace, the app SHALL keep them visually
and textually distinct using different visual treatments. The distinction SHALL NOT
rely on colour alone; each label SHALL also carry a text marker.

**US-W4.3** When the trace is displayed, the app SHALL show a legend explaining
all four labels.

**US-W4.4** When a trace entry carries a dependency name and kind, the app SHALL
show that name and kind next to the entry.

**US-W4.5** When the trace outcome is "blocked", the app SHALL make the blocked step
visually prominent and SHALL proceed to the dead-step view automatically or via a
clearly labelled call-to-action.

**US-W4.6** When the trace outcome is "completed", the app SHALL show a message
stating that all steps completed. The message SHALL NOT claim that the runbook is
production-safe.

**US-W4.7** When the rehearsal view is shown, a live region SHALL announce the
outcome ("Rehearsal blocked at step N, {title}. M missing dependencies." with the
singular "1 missing dependency" for one, or "Rehearsal completed. All N steps
passed.") to screen readers as soon as the result is available. N is the 1-based
number of the blocked step. Every run SHALL be announced, including a Replay that
gives the same outcome as the run before: the live region SHALL change its content
node for each announcement, so a repeated sentence is still read.

**US-W4.8** When the rehearsal view is shown, a "Replay" action SHALL be available
that reruns the current scenario against the current document and reviewed steps in
one click, without returning to an earlier stage.

**US-W4.9** When a run that was just produced is shown on a result screen (completed
or dead step), the screen SHALL play a rehearsal walk: the stones take their final
state one after another from step 1 down, each thread segment draws itself from the
stone above to the stone below in the beat of the stone below, and the trace entries
of a step appear in the beat of that step. One beat is about 650ms. The whole walk
SHALL NOT run longer than about 4 seconds however many steps there are; the beat is
shortened for long runbooks.

**US-W4.10** When the walk plays on a blocked run, it SHALL reach the blocked stone,
and then the crack draws, the thread below the blocked stone snaps into two frayed
ends, the label "Blocked here." appears, and then the dead step panel and the ghost
nodes come in while the stones after the blocked one settle into "not reached". When
the walk plays on a completed run, the outcome message SHALL come in after the last
stone.

**US-W4.11** The walk SHALL play for the latest run when it is first shown. It SHALL
NOT play again when the user opens an earlier run from the history or comes back to
the latest run. A new run (including Replay) plays its own walk.

**US-W4.12** The walk SHALL be CSS only, with no timers and no script animation, and
SHALL add no reducer state. The resting style of every element is its final state, so
with animations off the final state is simply there. All text, aria labels, the live
region announcement and the focus move to the stage heading SHALL happen at once and
SHALL NOT wait for the walk. Nothing SHALL become unreachable by keyboard while it is
fading in.

---

### US-W5 Dead step view

As a user, when rehearsal stops, I want to see the blocked step, the exact source
passage with highlighted line numbers, and each missing dependency with its kind, so
that I know precisely what to fix.

**US-W5.1** When the outcome is "blocked", the app SHALL show a dedicated dead-step
panel containing: the step title, the step id, and the source line range from
`blockedAt`.

**US-W5.2** When the dead-step panel is shown, the app SHALL display the exact
source passage from the document, with the lines covered by `blockedAt.sourceLines`
highlighted or otherwise distinguished from the surrounding text. Line numbers SHALL
be visible.

**US-W5.3** When the dead-step panel is shown, the app SHALL list every entry in
`blockedAt.missingDependencies`, each showing the dependency name and kind label
("resource" or "assumption").

**US-W5.4** When each missing dependency is shown, it SHALL be visually and
textually distinguishable from satisfied dependencies in the trace. The distinction
SHALL NOT rely on colour alone.

**US-W5.5** When the dead-step panel is shown, an "Edit runbook" action SHALL be
available that returns the user to the import stage with the current document text
pre-filled for editing, without discarding the current trace from history.

**US-W5.6** When the dead-step panel is shown, an "Edit dependencies" action SHALL
be available that returns the user to the step-review stage so that the user can add
or change dependency declarations, without discarding the current trace from history.

**US-W5.7** When the dead-step panel is shown, a "Replay" action SHALL be available
that reruns the current scenario against the current document and reviewed steps in
one click, without returning to an earlier stage.

**US-W5.8** Steps that come after the blocked step are in the state "not reached".
They are dimmed and labelled "Not reached" in the trace. They are not labelled
"ghost". Ghost means only: a missing dependency.

**US-W5.9** When the dead-step panel is shown, the sentence naming the blocked step
SHALL read "Step N, {title} (lines A-B), could not proceed. M missing dependency." (or
"dependencies" for any M other than 1), where N is the 1-based number of the blocked
step in the run. For example: "Step 3, Obtain flush permission from the on-call lead
(lines 33-39), could not proceed. 1 missing dependency."

---

### US-W6 Correct and replay

As a user, when I edit the runbook or the reviewed dependencies, I want to replay the
same scenario against the new state, and I want all previous runs to remain accessible.

**US-W6.1** When the user submits edited runbook text that differs from the previous
text, the app SHALL call `parseRunbook` on the new text, producing a new `revisionId`
that differs from the previous one because the document hash has changed.

**US-W6.2** When the user completes any new rehearsal, the app SHALL append a new run
entry to the history list regardless of whether the revision id changed. Editing only
the dependencies or the scenario keeps the same revision id but still produces a new
run entry.

**US-W6.3** History is an append-only list. Each entry has a run number starting at
1. When the user selects a prior run, the app SHALL display that run's own document
snapshot and its own highlighted source passage, never the current text. A completed
run SHALL show the stored text too: when an earlier run is viewed, the result screen
SHALL render the full numbered text of that run's revision. The dead step screen of an
earlier blocked run keeps its highlighted passage exactly as on the latest run, and
below it adds the full numbered text of that run inside a native `details` element that
is closed by default, with its summary text from `copy.ts`. The latest run's dead step
screen has no such element. Anything on a result screen
that names a revision SHALL use the viewed run's revision id.

**US-W6.4** When the user selects a prior run from the history list, the app SHALL
display that run's outcome, entries, and blocked-at information exactly as recorded.
The displayed data SHALL come from the stored entry, not from re-running the engine.

**US-W6.5** When a prior run is displayed, the app SHALL show a label indicating
that it is a historical run and not the current one. In the history list the tag
"(current)" belongs to the run with the highest run number and "(earlier)" to every
other run, whichever run is being viewed. The run being viewed is marked with
`aria-current`, and the tag is chronology only.

**US-W6.6** When the history list is shown, entries SHALL be shown in reverse run
order (most recent first).

---

### US-W7 Export report

As a user, I want to export the rehearsal report as a downloadable plain-text file and
copy it to the clipboard, so that I can share or archive the outcome without a backend.

**US-W7.1** When a trace is available, the app SHALL show an "Export report" button
that calls `generateReport` with the current trace and metadata and triggers a browser
file download of the resulting string as a `.txt` file, using a `Blob` with MIME type
`text/plain`.

**US-W7.2** When the report is exported, the filename SHALL include the run number,
the scenario name and the revision id (`graveyard-drill-run-2-<scenario>-<revision>.txt`)
so that a blocked run and a completed run of the same scenario and revision, and
multiple exports from the same session, are distinct.

**US-W7.3** When a trace is available, the app SHALL show a "Copy report" button
that writes the report string to the clipboard using the Clipboard API.

**US-W7.4** When the report is exported or copied, the disclaimer stating that a
passing rehearsal does not mean production is safe SHALL be present in the report
text. This requirement mirrors US-6.6 from the engine spec.

**US-W7.5** When the report action completes, the app SHALL show a brief status
message ("Copied." or "Downloaded.") that disappears after a short delay.

**US-W7.6** When the clipboard write is rejected or the Clipboard API is not
available, the app SHALL say so on screen and in the live region and say that the report
can still be downloaded. A failed copy is never silent.

**US-W7.7** The status message of a report action, its announcement and its timeout
belong to the run that started the action. When the clipboard write settles after the
user has switched to another run, the app SHALL show and announce nothing for it, and
the message and its timeout are cleared when the viewed entry changes. Only the latest
report action may show or announce a result: each action takes a counter value, an
answer from an older action is ignored, and a change of the viewed entry invalidates
every outstanding answer even when the same run comes back.

---

### US-W8 Lantern and next-action guidance

As a user, I want a clear visual cue telling me what to do next so that I never have
to guess which control to operate.

**US-W8.1** When the app is in any stage, exactly one action SHALL carry the lantern
marker: the single most important action the user can take from the current state.

**US-W8.2** When the lantern moves to a new action, the previous action SHALL lose
the lantern marker.

**US-W8.3** When the lantern is shown, it SHALL be conveyed by both a visual
treatment and an accessible text label (aria-label "Next action") so that it is
not communicated by colour or shape alone.

**US-W8.4** When no meaningful next action exists (the report has been exported and
no editing is planned), the lantern SHALL rest on "Edit runbook" as a safe fallback.

**US-W8.5** The lantern target is derived only through `selectLanternTarget`. It is
never stored in `SessionState`. This prevents the stored target from drifting out of
sync with the actual state.

---

### US-W9 Accessibility and quality

As a user with assistive technology or non-standard display, I want the app to be
fully operable, legible, and comprehensible without depending on colour, motion, or
large screens.

**US-W9.1** When the app is used with a keyboard only, every interactive element
SHALL be reachable in a logical tab order and SHALL show a visible focus ring. No
element SHALL trap keyboard focus. When the user opens a run from the history, focus
SHALL move to the heading of the result screen that is then shown, so it never drops
to the document body when the result component is swapped.

**US-W9.2** When any text is rendered, it SHALL meet WCAG 2.1 Level AA minimum
contrast ratio: 4.5:1 for normal text, 3:1 for large text (18 pt or 14 pt bold). This
holds in every state that carries text, including hover and keyboard focus: the
primary button on hover and the skip link on focus are rows of the contrast table.

**US-W9.3** When the user's operating system has `prefers-reduced-motion: reduce`
active, all CSS animations and transitions (including the ghost drift, the thread
flicker effects and the rehearsal walk) SHALL be disabled or replaced with instant
cuts. With the walk off, the final state of every element shows immediately.

**US-W9.4** When the rehearsal outcome changes, a WAI-ARIA live region SHALL
announce the outcome text to screen readers without requiring user action.

**US-W9.5** When the layout is rendered at 360px viewport width, all content and
controls SHALL be visible and operable without horizontal scrolling. A dependency name of
60 characters with no spaces SHALL wrap inside its row on the review and scenario
screens and SHALL NOT widen the page.

**US-W9.6** When the layout is rendered at any width from 360px to 1920px, the
layout SHALL adapt without clipping interactive elements or truncating labels.

**US-W9.7** When CSS is loaded, the app SHALL use system font stacks only. No
web font requests SHALL be made.

**US-W9.8** When a visual state is communicated (blocked, completed, ghost, lantern,
satisfied, not reached), it SHALL also be communicated by text visible to a screen
reader. No state SHALL be carried by colour alone.

**US-W9.9** When CSS token values are defined, the contrast ratios between every
foreground and background pair SHALL be verified by an automated test using the WCAG
formula. The test SHALL live in `apps/web/tests` and SHALL run as part of `npm test`.
The table SHALL include the text and background pair of every hover and focus rule
that carries text, and a test SHALL check that the primary button hover rule in
`global.css` resolves to a pair in the table.

**US-W9.10** When the layout is narrower than about 560px, a trace list entry SHALL
show its dependency tag on its own line under the step title, so that the title gets
the full row width next to the label chip and does not break into one word per line.

---

### US-W10 Build and workspace integration

As a developer, I want `apps/web` to integrate cleanly with the existing npm workspace
so that the standard root scripts work without extra steps.

**US-W10.1** When `npm run dev -w apps/web` is run, a local development server
SHALL start serving the app.

**US-W10.2** When `npm run build` is run from the workspace root, it SHALL run
`tsc --noEmit` and then `vite build` in `apps/web`, and SHALL exit 0 on a valid
codebase.

**US-W10.3** When `npm run typecheck` is run from the workspace root, it SHALL run
the `typecheck` script in `apps/web`, and SHALL exit 0 on a valid codebase.

**US-W10.4** When `npm test` is run from the workspace root, it SHALL run the `test`
script in `apps/web` via Vitest.

**US-W10.5** When `vite build` runs, the output SHALL use a relative base path
(`./`) so the built files can be served from any subdirectory.

**US-W10.6** When the app is built, it SHALL import the two fixture files as raw
text at build time using Vite's `?raw` import suffix, with no network request at
runtime.

**US-W10.7** When the page loads, it SHALL NOT request `/favicon.ico` and get a 404.
`index.html` SHALL link `apps/web/public/favicon.svg`, a small arched headstone in
the night colours. The favicon is a static file in `public`, not an image added to
`src`.
