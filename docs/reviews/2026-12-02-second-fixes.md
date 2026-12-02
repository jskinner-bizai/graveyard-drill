# FAIL

At `main` `609ce79`, all three P1 sequences from the last review now block on the missing confirmation. Five other sequences still reach **All steps completed**. Two reuse a confirmation during import, one merges an unchecked resource on an untouched Save, and two hide requirements during Markdown parsing. All 628 tests passed on the independent rerun.

## Earlier findings

Web source paths below start at `apps/web/src/`. Spec paths start at `.kiro/specs/`.

| Earlier finding | Status at `609ce79` | Evidence |
|---|---|---|
| P1-1. Code span hides `gate` | Fixed | Replayed `## Open`, then ```` ```quiet mode``` ````, then ``Required: `gate` (resource)``. Accept all, start the scenario, leave `gate` unchecked and run. The run blocked on `gate`. Both opener rules reject a backtick in the info string. `fences.ts:30`, `packages/engine/src/parser.ts:37`, `apps/web/tests/secondReview.test.tsx:61-69`. |
| P1-2. Removing A moves B’s rename form onto C | Fixed | Accepted A, B and C, opened Rename on B, removed A and saved the untouched B. Both B and C remained. Checking only B blocked on C. Save looks up the original name and kind. `stages/ReviewStage.tsx:84-103,168-181`, `apps/web/tests/secondReview.test.tsx:73-91`. |
| P1-3. An open proposal preserves A through a rename away and back | Fixed | Accepted only the first of two A proposals, marked both steps reviewed, ticked A and completed. Reopened Review and renamed A to B. B was unchecked and blocked. Renamed B back to A. A was unchecked and blocked. `session/reducer.ts:68-77,255,395-407`, `apps/web/tests/secondReview.test.tsx:109-135`. |
| P2-1. Earlier blocked run omits most of its source | Fixed | Reopened blocked cache run 1. The highlighted passage remained, and the initially closed `details` held all 51 numbered lines from that run. Returning to the latest run removed the disclosure. `stages/DeadStepStage.tsx:113,180,195-205`, `components/LineGutter.tsx:22-33`, `apps/web/tests/secondReview.test.tsx:143-164`. |
| P2-2. Retired-resource prose creates a dependency | Fixed | The exact `Required: ignore the retired example` sentence produced no `old-cache` checkbox. Review identified line 2 as malformed. Accept all and run completed. `extractor/dependencyExtractor.ts:35-55,105-115`, `stages/ReviewStage.tsx:139-142`, `apps/web/tests/secondReview.test.ts:147-165`. |
| P3-1. Pending copy reports success on a different run | Fixed | Started Copy on run 2, selected run 1 and settled the write. Run 1 kept its outcome announcement and showed no copy feedback. Tests cover history switches both within one result screen and between screens. `components/ReportPanel.tsx:25-54,78-95`, `apps/web/tests/secondReview.test.tsx:214-248`. A separate ordering issue appears below. |
| P3-2. `__proto__` loses its tick | Fixed | `__proto__`, `constructor` and `toString` each took one click. Each stayed checked after removal of an unrelated resource, and each run completed. `session/toggles.ts:12-24,38-43`, `stages/ScenarioStage.tsx:65-70`, `apps/web/tests/secondReview.test.ts:250-276`. |
| P3-3. Review omits the step count and zero-step guidance omits `1)` | Fixed | The cache fixture showed `4 steps parsed.` under the Review heading after acceptance. The zero-step guidance includes `1)`. `stages/ReviewStage.tsx:278-287`, `copy.ts:45-51`, `apps/web/tests/secondReview.test.tsx:283-298`. |
| P3-4. Import reparses twice per edit | Not fixed, deferred | The revision bar and editor still parse the same text independently. `session/selectors.ts:62,76`, `stages/ImportStage.tsx:31-32`. Excluded from the verdict. |
| P3-5. Stop events without a session ID share state | Not fixed, deferred | Missing IDs still map to `unknown` and the same state filename. `tools/verify-on-stop.mjs:45-53,95-103`. Excluded from the verdict. |
| P3-6. Public session IDs and account-limit notes | Not fixed, deferred | Five records contain session IDs at `docs/hook-runs.jsonl:1-5`. The writer records the field at `tools/verify-on-stop.mjs:144-154`. The account notes remain at `docs/kiro-log.md:435,549`. Both are excluded as requested. |
| Older 2. Removing and reintroducing a dependency restores its tick | Partly fixed | Remove and rename now prune the last confirmed occurrence by name and kind. A changed import can still carry the tick through a run in which the name exists only as an open proposal. `session/reducer.ts:166-171,223,255,418-425`. See P1-1 below. |
| Older 4. Accept all restores discarded proposals | Fixed against the revised requirements | Accepted a duplicate declaration, removed it, then pressed Accept all. It stayed discarded. US-W2.4 and US-W2.9 now specify Accept on open rows and bulk acceptance of open proposals only. `session/reducer.ts:210-223,274-285`, `web-rehearsal/requirements.md:111-133,156-160`. Older design and task instructions still conflict, as detailed below. |
| Older 7. Review and history omit source text | Fixed | Review renders the current numbered document. Earlier completed and blocked runs both render their own saved full text. `stages/ReviewStage.tsx:345-347`, `stages/RehearsalStage.tsx:154-167`, `stages/DeadStepStage.tsx:195-205`. |
| Older 13. Acceptance loses the clicked line and step IDs are missing | Fixed | With identical declarations on lines 4 and 6, clicking line 6 displayed line 6. Bulk acceptance keeps the first line. Step IDs appear on Review and the blocked result. `stages/ReviewStage.tsx:131,152-156,197-199`, `session/reducer.ts:193-202,279-282`, `stages/DeadStepStage.tsx:185`. |
| Older 15. Clipboard failure test gap | Fixed | The rejected-write and missing-API tests each independently assert the visible fallback and the live-region announcement. `apps/web/tests/reviewFindings.test.tsx:263-267,275-279`. |
| Older 18. Report-test task requires the internal step ID | Fixed | The task now calls for the step number, title and lines. The tests assert that wording and check that the internal ID is absent. `rehearsal-engine/tasks.md:132-137`, `packages/engine/tests/report.test.ts:166-176`. |

## New findings

### P1

1. **An open proposal carries an old tick through a changed import.** In revision 1, accept resource A, tick it and run. Replace the document with a step declaring A and B. Accept only B, mark the step reviewed and run. Scenario shows only B and blocks on B, but the saved scenario already lists A as available. Open Edit dependencies, accept A, start the scenario and tick only B. **All steps completed.** Import copies the old value into the new proposal, the selector exports it while hidden, and accepting A leaves it checked. Preserve the intended same-document return and ensure that a requirement first accepted after an intervening run starts unchecked. US-W3.7 and the import design need the same rule here. `session/reducer.ts:163-171,193-204,418-425`, `session/selectors.ts:98-105,118-126`, `web-rehearsal/requirements.md:208-217`, `web-rehearsal/design.md:1543-1545`.

2. **An unsubmitted fixture can confirm a different document.** In a fresh session, select Load db-failover-drill. Before pressing Review steps, replace the entire textarea with `## Different on-call runbook` followed by ``Required: `replica-host-reachable` (resource)``. Review steps, accept all, start the scenario and run. **All steps completed without a single checkbox click.** Loading the fixture installs its sample values immediately. Replacing its text retains them, and import copies matching names into the custom runbook. Bind the sample values to the fixture being submitted. `session/reducer.ts:130-145,166-171`, `fixtures.ts:20-27`, `web-rehearsal/requirements.md:197-199`.

3. **Saving an untouched rename can erase an unchecked resource.** Import `## Open` followed by ``Required: `gate` (resource), `gate ` (resource)``. The second quoted name has one trailing ASCII space. Accept all, tick only the first resource and run. It blocks. Open Edit dependencies, rename the second row and press Save without typing. Start the scenario and run again. **All steps completed.** Extraction preserves the space, Save trims it, and the reducer merges the second row into the already checked first row. An unchanged draft should leave the confirmed list intact. `extractor/dependencyExtractor.ts:23,44`, `stages/ReviewStage.tsx:84-102`, `session/reducer.ts:235-253`.

4. **A nonbreaking space on a fence line can hide the next requirement.** Import five lines in order: `## Open`, `~~~example`, three tildes followed immediately by one U+00A0 nonbreaking space, `~~~`, then ``Required: `gate` (resource)``. Accept all and run without checking anything. **All steps completed**, with no checkbox or malformed-line note. Both scanners use `\s*` and close on the nonbreaking space. They then read the actual closer as a fresh opener through end of document. This also reproduced at `7ef58ca`. Restrict closing-fence padding to the permitted spaces and tabs in both scanners. `fences.ts:23-30`, `packages/engine/src/parser.ts:49-52`, `rehearsal-engine/requirements.md:34-43`. [CommonMark fenced code blocks](https://spec.commonmark.org/0.31.2/#fenced-code-blocks)

5. **A fenced example starting on a list marker can hide an entire later step.** Import the following text, accept all and run with no ticks.

   ```markdown
   ## Prepare
   - ~~~text
     example
     ~~~
   ## Release
   Required: `gate` (resource)
   ```

   **All steps completed.** Review listed `Prepare` and `~~~text`. It omitted `Release` and `gate`. The scanners miss the opener after `- ` and interpret the indented closer as the beginning of a new fence. This also reproduced at `7ef58ca`. The simplified fence rule needs to account for a fenced block inside a supported top-level list item. `packages/engine/src/parser.ts:32-41,94-113`, `fences.ts:23-35`, `extractor/dependencyExtractor.ts:68-76`. [CommonMark list items](https://spec.commonmark.org/0.31.2/#list-items)

### P2

1. **The stricter declaration parser drops a previously accepted resource after a paste.** Use `## Open` and ``Required: `gate` (resource)``, replacing only the space after the colon with U+00A0. At `7ef58ca`, Accept all and an unchecked run blocked on `gate`. At `609ce79`, Review flags line 2 as malformed, Accept all marks the step reviewed, and the run completes with no checkbox. The same regression occurs with a nonbreaking space between the quoted name and `(resource)`. The warning is visible, but its suggested syntax looks like the pasted line. Preserve horizontal space characters accepted in these separator positions while validating the whole declaration. `extractor/dependencyExtractor.ts:19,23,39-55`, `web-rehearsal/design.md:317-320`.

2. **A declaration inside a multiline inline-code example blocks rehearsal.** Import the following text, accept all and run without checking anything.

   ```markdown
   ## Open
   Example: ``sample
   Required: `old-cache` (resource)
   end``.
   ```

   Scenario offers `old-cache` and the run blocks on it. The two-backtick span encloses the entire example, including the literal single backticks. The extractor excludes fenced lines but examines every other physical line independently. Extend US-W2.2a and add a test covering a declaration inside a multiline span and a real declaration immediately after it. `fences.ts:15-30`, `extractor/dependencyExtractor.ts:67-81`, `web-rehearsal/requirements.md:41-43,98-107`. [CommonMark code spans](https://spec.commonmark.org/0.31.2/#code-spans)

### P3

1. **An older copy can overwrite a newer result.** On one run, click Copy twice. Let the second write succeed, then reject the first. The visible `Copied.` and its announcement change to copy failure even though the latest copy succeeded. A pending copy on run 2 can also announce after switching to run 1 and back to run 2. The callback checks the run number, which is identical again in both cases. Invalidate outstanding feedback on a newer action or view change. `components/ReportPanel.tsx:38-43,78-95`, `web-rehearsal/requirements.md:408-411`.

2. **Building the toggle map now copies it once per dependency.** Import a step with 4,000 distinct resource names and press Review steps. The map construction alone measured about **1.4 seconds** at `609ce79` versus **1 millisecond** for the same names at `7ef58ca`, before rendering. Pruning repeats the copying. Build each fresh map in one pass while retaining the own-property handling for `__proto__`. `session/toggles.ts:17-24,29-43`, `session/reducer.ts:166-171`.

3. **The web design and task list still prescribe three superseded behaviors.** Following the extractor algorithm recreates the retired-prose bug. Following the older pruning rule preserves open-proposal ticks after a rename. Following the bulk-accept and row instructions restores discarded proposals and puts Remove on open rows. Update those passages where an implementer would read them. `web-rehearsal/design.md:210-212,317-320,1483-1486`, `web-rehearsal/tasks.md:307-308`. The current rules are at `web-rehearsal/requirements.md:81-96,111-133,156-160,208-217`.

4. **Saved documents still omit the parsed-step count near their revision.** Run the cache fixture twice, open run 1 and expand its full source. The disclosure gives 51 lines, and the revision bar gives the revision ID. Neither shows the fixture’s four-step count there. The earlier completed-run source has the same omission. The Review screen itself is fixed. `App.tsx:163-165`, `stages/DeadStepStage.tsx:195-205`, `stages/RehearsalStage.tsx:154-167`, `web-rehearsal/requirements.md:45-50`.

## Verification

- Confirmed `main` at `609ce795855c3c6af3a36686ac5002c1c9107824`, directly after `7ef58ca`. `git diff --check` passed. The working tree was clean at the end.
- Ran both workspace TypeScript checks with `--noEmit`. Ran all Vitest suites with in-memory configuration, the thread pool and the test cache disabled. **82 engine tests and 546 web tests passed.** The default fork pool requires a temporary file that the read-only sandbox blocks.
- Ran the production build with output writes disabled. The generated HTML, JavaScript, CSS and source map matched the existing `dist` files byte for byte. Replayed the reported UI sequences against that bundle in jsdom and checked import state through the reducer and selectors.
- Checked 7,200 fence combinations covering marker type, length, indentation and trailing characters. Ordinary spaces and tabs, shorter closers, mixed markers and four-space indentation behaved as expected. The closing-rule discrepancies were the tested nonbreaking-space and form-feed suffixes.
- Read the four supplied December 2 verification logs. The install result and the 1280, 900 and 360 pixel Chromium walk are from the supplied checks. I did not rerun installation or browser layout measurements. No file was created, edited or deleted, and no commit was made.