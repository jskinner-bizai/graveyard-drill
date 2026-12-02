# FAIL

At `main` `e919b2d`, all three earlier list-fence documents now block on `gate`, and the README walk stops at step three. Two direct reducer sequences can still record **All steps completed** while omitting a requirement. The normal controls prevent both sequences. A separate fence error is reachable through the normal controls and gives the wrong reason for skipping a valid requirement.

| Earlier finding | Status | Evidence at `e919b2d` |
|---|---|---|
| P1-1. Three list-fence documents hide `Release` | Fixed for all three documents | Replayed the dedented heading, tab after the marker, and continuation opener. `Release` appeared in each. Review proposed `gate` from lines 5, 6 and 7 respectively. All three unchecked runs blocked on `Release`. `apps/web/src/fences.ts:89`, `apps/web/src/fences.ts:136`, `packages/engine/src/parser.ts:183`, `apps/web/tests/fourthReview.test.tsx:56` |
| P1-2. One leading space hides `Preflight` | Fixed | The exact document produced `Preflight` and `Deploy`. Line 2 proposed `gate`, and the unchecked run blocked on `Preflight`. `packages/engine/src/parser.ts:35`, `apps/web/tests/fourthReview.test.tsx:79` |
| P2-1. A leading no-break space drops the declaration | Fixed | U+00A0 before `Required:` produced `gate` and blocked. After the hyphen it produced exactly one marker note for line 2. `apps/web/src/extractor/dependencyExtractor.ts:28`, `apps/web/src/extractor/requiredLines.ts:63`, `apps/web/tests/fourthReview.test.tsx:93` |
| P2-2. A marked line before the first step gets no note | Fixed | The quoted line before `## Deploy` got one line 2 note above the step list. Its correction advice has a separate P3 below. `apps/web/src/extractor/requiredLines.ts:50`, `apps/web/src/stages/ReviewStage.tsx:345`, `apps/web/tests/fourthReview.test.tsx:110` |
| P3-1. Editing a card rescans a long declaration | Fixed | Replayed the 4,000-name line in the production bundle and typed in Add dependency. All 4,000 rows remained. The note scan took 0.9 ms, median of five warm runs. The rendered call-count test confirmed typing caused zero additional note scans. `apps/web/src/extractor/dependencyExtractor.ts:76`, `apps/web/src/stages/ReviewStage.tsx:317`, `apps/web/tests/fourthReviewRender.test.tsx:33` |
| P3-2. A Review-stage toggle manufactures a tick | Fixed | The exact `TOGGLE_RESOURCE(A)` sequence blocked on A. Wrong-kind and unconfirmed-name toggles also left state unchanged. `apps/web/src/session/reducer.ts:352`, `apps/web/src/session/reducer.ts:364`, `apps/web/src/session/reducer.ts:422`, `apps/web/tests/fourthReview.test.ts:300` |
| Older P3-3. Fixture seeding and bulk acceptance are described incorrectly | Fixed for the cited passages | The reducer tasks, test tasks and action comment now match the observed behavior. Loading sets the text, entering Scenario seeds an unchanged fixture once, and Accept all leaves discarded proposals out. `.kiro/specs/web-rehearsal/tasks.md:87`, `:98`, `:153`, `:168`, `.kiro/specs/web-rehearsal/design.md:169`, `apps/web/src/session/reducer.ts:128`, `:331` |

## New findings

### P1

**1. Returning to Review after an unsubmitted edit can silently drop a valid Required line.** Submit `## Deploy`, accept all, start Scenario and run. Dispatch `RETURN_TO_IMPORT`, then `SET_RAW_TEXT` with this replacement:

```markdown
## Deploy
Required: `gate` (resource)
```

Dispatch `RETURN_TO_REVIEW` without `SUBMIT_IMPORT`, then accept all, advance and run. Review displays line 2 in the source with **zero proposals and zero notes**. History saves the new two-line document under the old revision ID and reports **All steps completed**. `RETURN_TO_REVIEW` reuses the old steps, while Review computes notes from the new text. Require the displayed text and parsed steps to belong to the same revision before returning to Review or saving a run. The Import screen normally routes the user through `SUBMIT_IMPORT`. `apps/web/src/session/reducer.ts:108`, `apps/web/src/session/reducer.ts:404`, `apps/web/src/stages/ReviewStage.tsx:318`

**2. Run and Replay can omit a confirmed requirement on a step still awaiting review.** Submit:

```markdown
## Prepare
## Deploy
Required: `gate` (resource)
```

Mark `step-1` reviewed. Accept `gate` on `step-2`, leaving that step unreviewed. Dispatch `ADVANCE_TO_SCENARIO`, then `RUN_REHEARSAL`. Scenario has no `gate` checkbox. The saved run contains only `Prepare` and reports **All steps completed**, although `gate` remains confirmed on `Deploy` and was never ticked. Replacing `RUN_REHEARSAL` with `REPLAY` gives the same result. Review disables Start scenario here, but the reducer accepts the transition and the run selector filters out the entire second step. Enforce the all-steps-reviewed check at scenario entry and before either action records a run. `apps/web/src/stages/ReviewStage.tsx:394`, `apps/web/src/session/reducer.ts:158`, `:344`, `:375`, `apps/web/src/session/selectors.ts:150`

### P2

**1. A matching delimiter left of a list item gives a real requirement the wrong fence note.** Paste this document, accept all proposals, start Scenario and run unchecked.

```markdown
- Example
  ~~~text
~~~
~~~
## Release
Required: `gate` (resource)
```

Under U2, line 3 starts left of the list content column. It ends the list fence and opens a top-level fence. Line 4 closes that fence, leaving `Release` and its requirement outside. Both scanners instead consume line 3 as the list closer and open a new fence on line 4. Review omits `Release` and says line 6 is inside the fence opened on line 4. Scenario has zero checkboxes and the run completes. Process the dedent before testing a list-bound closer. The existing eight-space test also expects the wrong behavior from a subsequent bare delimiter. `apps/web/src/fences.ts:131`, `packages/engine/src/parser.ts:179`, `packages/engine/tests/fourthReview.test.ts:48`, `.kiro/specs/rehearsal-engine/requirements.md:58`

### P3

1. **The preamble note gives an incomplete correction for a marked line.** In the earlier `# Release` example, follow the line 2 note literally and move ``> Required: `gate` (resource)`` below `## Deploy`. Review now gives a marker note, and the run still completes without `gate`. Keep the single before-first-step note, but tell the reader to put an **unmarked** declaration under the step. `apps/web/src/copy.ts:73`, `apps/web/src/extractor/requiredLines.ts:50`

2. **The unclosed-fence banner contradicts the step list.** Use `- ~~~text` on line 1 and ``  Required: `gate` (resource)`` on line 2. Review correctly names line 2 as fenced and shows a step from line 1. The banner also says everything from line 1 onward was read as code and steps there were unread. Describe the lines *inside* the fence and preserve the opening list item's role as a step. The spec repeats the same wording. `apps/web/src/copy.ts:68`, `packages/engine/src/parser.ts:198`, `.kiro/specs/web-rehearsal/requirements.md:153`

3. **A second trailing space creates a nameless step and changes whether the run blocks.** Use the exact first line `"\u0020##\u0020\u0020"` with escapes decoded, followed by ``Required: `gate` (resource)`` and `## Deploy`. Review proposes `gate` on a step with an empty title, and the unchecked run blocks there. Removing one trailing space gives line 2 the before-first-step note. US-1.9 calls for a title. Check the trimmed title before creating the boundary. `packages/engine/src/parser.ts:35`, `packages/engine/src/parser.ts:142`, `.kiro/specs/rehearsal-engine/requirements.md:68`

4. **The main extractor design still prescribes ASCII-only indentation.** On the earlier `## Open` document, prefix line 2 with U+00A0. The implementation proposes `gate`, as U4 requires. The design's `^[ \t]*Required:` would skip it, and its malformed-line instructions repeat the narrower rule. Update the main algorithm to use the horizontal whitespace class already specified in US-W2.2. `.kiro/specs/web-rehearsal/design.md:339`, `:355`, `apps/web/src/extractor/dependencyExtractor.ts:28`

## Verification

- Confirmed `main` at `e919b2d7f95f02c7faef8339dc0b9d5edee1fbbd`, directly after `adb76d7`. `git diff --check` passed and the working tree remained clean.
- Both TypeScript checks passed with `--noEmit`. All **104 engine tests and 634 web tests passed** with the test cache disabled. The in-memory production build matched the existing HTML, JavaScript, CSS and source map byte for byte.
- Drove the production bundle in jsdom through the earlier documents and both fixtures. Both fixtures showed **zero notes**. Cache had `cache-host-reachable`, `app-read-only-mode` and `ops-team-notified` ticked. It blocked at step three on unchecked `cache-flush-permission`. The database fixture completed all six steps.
- Compared both fence scanners on **101,496 generated documents** covering mixed line endings, tabs, Unicode horizontal whitespace, nested markers, list continuations, duplicate lines and declarations at document boundaries. They agreed on all 1,015,626 lines. All 632,333 lines inside parsed steps also agreed with the whole-document scan. In a 32,000-document run, all 144,835 independently recognized Required lines had proposals or exactly one note after normal submission. The P2 reproduces because both scanners make the same mistake.
- Exercised 67,500 actions available through the normal screens across 375 sessions, including 2,272 fixture loads, 1,333 history selections and 2,632 replays. All 10,848 run outcomes matched an independent tick model. Another 67,500 invalid toggle actions preserved state. The two P1 sequences used direct reducer dispatch.
- Read all four supplied verification logs. Installation and headless Chromium were supplied checks. Independent UI replays used jsdom. No file was created, edited or deleted, and no commit was made.