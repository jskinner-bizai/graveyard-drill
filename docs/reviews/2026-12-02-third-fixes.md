# FAIL

At `main` `adb76d7`, all five previous P1 reproductions stopped producing false passes. The README walk also blocked at step three with the expected sample ticks. The verdict remains FAIL because the production bundle can still omit an entire `Release` step or silently drop a `Required:` line, then display **All steps completed** with no boxes ticked.

## Earlier findings

Web source paths below are relative to `apps/web/src/`. Web test paths are relative to `apps/web/tests/`. Spec paths are relative to `.kiro/specs/`.

| Earlier finding | Status at `adb76d7` | Evidence |
|---|---|---|
| P1-1. An open proposal carries an old tick through a run | Fixed | Ticked A and completed revision 1. In revision 2, accepted only B and ran. It blocked on B, and the saved scenario contained neither name. Returned to Review, accepted A, ticked only B and ran again. It blocked on A. `session/reducer.ts:160`, `session/reducer.ts:344`, `session/selectors.ts:123`, `thirdReview.test.tsx:57` |
| P1-2. Loading a fixture seeds replacement text | Fixed | Loaded db-failover, replaced the textarea before Review with the previous `Different on-call runbook`, accepted all and ran. `replica-host-reachable` was unchecked and blocked. Load changes only the text. Scenario entry checks the fixture text and seeded revision. `session/reducer.ts:119`, `session/reducer.ts:128`, `session/reducer.ts:183`, `thirdReview.test.tsx:89` |
| P1-3. An untouched rename erases the unchecked `gate ` | Fixed | The exact two-name declaration produced one `gate` row, so the old second-row rename is no longer possible. An unchecked run blocked. Opening Rename on the sole row and saving untouched still blocked. Ticking it completed. `extractor/dependencyExtractor.ts:70`, `stages/ReviewStage.tsx:96`, `session/reducer.ts:272`, `thirdReview.test.tsx:149` |
| P1-4. A nonbreaking space closes a fence | Fixed | Replayed the five-line document with U+00A0 after the first apparent closer. The following bare `~~~` closed the fence, Review proposed `gate` from line 5, and the unchecked run blocked. `fences.ts:47`, `packages/engine/src/parser.ts:83`, `thirdReview.test.tsx:197` |
| P1-5. A list fence hides `Release` | Partly fixed | The original `- ~~~text` with a two-space closer now yields `Prepare`, the list item and `Release`. The unchecked run blocked on `gate` from line 6. Other list-fence layouts still hide `Release` without a note, as shown below. `fences.ts:38`, `packages/engine/src/parser.ts:69`, `thirdReview.test.tsx:182` |
| P2-1. Pasted horizontal whitespace drops a resource | Fixed | U+00A0 after the colon and between the closing backtick and `(resource)` each produced `gate` and blocked. All 18 documented separators passed in six positions. `extractor/dependencyExtractor.ts:23`, `extractor/dependencyExtractor.ts:39`, `extractor/dependencyExtractor.ts:43`, `thirdReview.test.ts:406` |
| P2-2. A multiline code span proposes `old-cache` | Fixed against the revised spec | The exact example still blocked on `old-cache`, as S9 requires. A real declaration immediately after the span was also proposed. `web-rehearsal/requirements.md:146`, `extractor/dependencyExtractor.ts:95`, `thirdReview.test.ts:492` |
| P3-1. An older copy overwrites newer feedback | Fixed | Settled the second copy successfully, then rejected the first. `Copied.` remained visible and announced. A pending copy from run 2 also stayed silent after switching to run 1 and back. `components/ReportPanel.tsx:43`, `components/ReportPanel.tsx:89`, `thirdReview.test.tsx:282` |
| P3-2. Toggle-map construction copies once per name | Fixed | Building a 4,000-name map took 1.0 ms and pruning it took 1.8 ms, median of five warm runs. Both allocate one output map. The own-property cases also passed. `session/toggles.ts:42`, `session/toggles.ts:49`, `thirdReview.test.ts:500` |
| P3-3. Design and tasks prescribe superseded behavior | Partly fixed | The extractor, pruning and row instructions were corrected at `web-rehearsal/design.md:338`, `web-rehearsal/design.md:1528` and `web-rehearsal/tasks.md:308`. The reducer and test tasks still prescribe immediate fixture seeding and acceptance of every proposal, including discarded ones. `web-rehearsal/tasks.md:87`, `web-rehearsal/tasks.md:98`, `web-rehearsal/tasks.md:152`, `web-rehearsal/tasks.md:166`, `web-rehearsal/design.md:169` |
| P3-4. Saved source omits the parsed-step count | Fixed against the revised spec | US-W1.6 now puts the parsed count on Import and Review only. I opened earlier blocked and completed runs. Both showed their saved source without a parsed count. `web-rehearsal/requirements.md:45`, `stages/ImportStage.tsx:113`, `stages/ReviewStage.tsx:297`, `stages/DeadStepStage.tsx:200`, `stages/RehearsalStage.tsx:154` |

## New findings

For each document below, paste it into a fresh session, choose **Review steps**, **Accept all proposed**, **Start scenario**, then **Run rehearsal** without ticking anything.

### P1

**1. A list fence can consume a later heading and its requirement without triggering the unclosed-fence note.** Paste this document exactly.

```markdown
## Prepare
- ~~~text
  example
## Release
Required: `gate` (resource)
~~~text
example
~~~
```

The unindented `## Release` ends the list item. Both scanners instead keep its fence open until the final `~~~`. Review shows `Prepare` and `~~~text`, omits `Release`, and gives no fence warning. Scenario has no `gate` checkbox and the run completes. The prior revision retained `Release` in this case. `fences.ts:62`, `packages/engine/src/parser.ts:126`, `stages/ReviewStage.tsx:292`. [CommonMark fenced code blocks](https://spec.commonmark.org/0.31.2/#fenced-code-blocks)

Two independently reproduced cases also have **explicit closing fences**. Use the same document and replace lines 2 and 3 as follows.

| Replacement | Why `Release` disappears |
|---|---|
| Put a literal tab between `-` and `~~~text`. Follow it with `example` indented four spaces and `~~~` indented six spaces. | The scanners count the bullet and tab as two characters and allow only five spaces before the closer. Replacing just the tab with three ASCII spaces gives the same displayed indentation and correctly blocks on `gate`. This regressed from `609ce79`. `fences.ts:42`, `packages/engine/src/parser.ts:73`. [CommonMark tabs](https://spec.commonmark.org/0.31.2/#tabs) |
| Use `- Example`, then `~~~text` indented four spaces, `demo` indented four spaces and `~~~` indented two spaces. | The scanners miss the opener on the list continuation and treat its closer as a new opener. The later standalone example closes that fence after `gate` has disappeared. `fences.ts:34`, `packages/engine/src/parser.ts:65`. [CommonMark list items](https://spec.commonmark.org/0.31.2/#list-items) |

All three cases completed in the production bundle with zero checkboxes and zero review notes. For list layouts the app leaves outside its subset, a line-specific Review note would prevent the silent omission.

**2. One leading space on the first heading removes the entire preflight check.** The first line below starts with one ASCII space.

```markdown
 ## Preflight
Required: `gate` (resource)
## Deploy
```

Only `Deploy` appears. There is no proposal or note for line 2, and the run completes. Removing that one space restores both steps and blocks on `gate`. The engine design calls for any level-two or level-three ATX heading. The heading regex requires `#` in column one, and step bodies begin at the first recognized boundary. `packages/engine/src/parser.ts:26`, `packages/engine/src/parser.ts:158`, `packages/engine/src/parser.ts:170`, `rehearsal-engine/design.md:174`. [CommonMark ATX headings](https://spec.commonmark.org/0.31.2/#atx-headings)

### P2

**1. A pasted nonbreaking space before `Required:` bypasses both extraction and the warning.** Start with `## Open` and a second line containing ``Required: `gate` (resource)``. Put one U+00A0 immediately before `Required:`. Review gives no note, Scenario has no checkbox, and the run completes. The same happens with `-` followed by U+00A0 and the declaration. In that case the engine even creates a step titled ``Required: `gate` (resource)``. An ordinary space after the bullet produces the expected marker warning. The extractor checks only ASCII space and tab in these prefix positions, while the engine accepts broader whitespace after a bullet. `extractor/dependencyExtractor.ts:31`, `extractor/dependencyExtractor.ts:35`, `extractor/dependencyExtractor.ts:39`, `packages/engine/src/parser.ts:29`.

**2. A marked declaration before the first step never gets the promised note.** Paste these three lines.

```markdown
# Release
> Required: `gate` (resource)
## Deploy
```

Review shows only `Deploy`, gives no marker warning, and the run completes. Moving the quoted line below `## Deploy` produces the line-specific warning. The review computes warnings only inside step cards, so no card examines the preamble. A document-level note can identify the unattached line without assigning it to the wrong step. `stages/ReviewStage.tsx:132`, `stages/ReviewStage.tsx:357`, `packages/engine/src/parser.ts:170`, `web-rehearsal/requirements.md:113`.

### P3

**1. A long declaration now makes each edit on its step card rescan prior names.** Put 4,000 distinct comma-separated resources, `resource-0000` through `resource-3999`, on one `Required:` line. Open Review and type in that card’s Add dependency field. Each keystroke rerenders the card and reruns the malformed-line check. That check alone took **190.5 ms** at `adb76d7` versus **0.9 ms** at `609ce79`, median of five warm runs. At 8,000 names it took 763.9 ms. The new deduplication scans every earlier item for each new name. The 4,000-name regression test puts each name on a separate line. `extractor/dependencyExtractor.ts:73`, `extractor/dependencyExtractor.ts:140`, `stages/ReviewStage.tsx:132`, `stages/ReviewStage.tsx:241`, `thirdReview.test.ts:525`.

**2. Direct reducer actions can manufacture a tick during Review.** Import `## One` followed by ``Required: `A` (resource)``. Dispatch `TOGGLE_RESOURCE(A)` while still in Review, then `ACCEPT_ALL_PROPOSALS`, `ADVANCE_TO_SCENARIO` and `RUN_REHEARSAL`. The reducer records a completed run although A was never clicked on the scenario screen and no fixture was loaded. The current interface exposes the toggle only on Scenario, so this is a reducer-contract gap with no reproduced UI path. `session/reducer.ts:351`, `session/reducer.ts:344`, `stages/ScenarioStage.tsx:65`, `web-rehearsal/requirements.md:285`.

## Verification

- Confirmed `main` at `adb76d7d486100c97ae0be3750ee81d22b0a8fd4`, directly after `609ce79`. `git diff --check` passed. The working tree was clean at the end.
- Ran both TypeScript checks with `--noEmit`. All **90 engine tests and 598 web tests passed** with in-memory configuration and the test cache disabled. Built with output writes disabled. The generated HTML, JavaScript, CSS and source map matched the existing production files byte for byte.
- Replayed all five previous P1 documents and action sequences through the reducer or production bundle. In the cache walk, `cache-host-reachable`, `app-read-only-mode` and `ops-team-notified` were ticked. `cache-flush-permission` was unchecked and blocked step three. The fresh db-failover walk completed.
- Exercised 45,500 actions across 350 sessions, including returns to Import and Review, repeated fixture loads, history selections, removals, renames and 1,716 replays. All 7,203 run outcomes matched the confirmed requirements and visible ticks in those UI-reachable sequences. Compared the fence scanners across 69,120 generated documents and found no disagreement. Both scanners made the same mistakes in the reported cases.
- Read the four supplied verification logs. Installation and headless Chromium were supplied checks. I independently exercised the production bundle in jsdom and did not rerun installation or Chromium layout checks. No file was created, edited or deleted, and no commit was made.