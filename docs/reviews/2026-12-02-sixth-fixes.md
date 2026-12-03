# FAIL

At `main` `4f138db`, two states produced by older reducers can still record **All steps completed** incorrectly. One drops a requirement and the other carries a tick the user never made. Both require passing state between reducer versions in memory. I found no P1 or P2 reachable from a fresh session through the built app. The README walk passed, including the second stop at step three after editing the runbook.

| Earlier finding | Status at `4f138db` | Replay and evidence |
|---|---|---|
| P1-1. Missing `parsedText` loses an edited requirement | Fixed | Ran `## Deploy` to completion with `e919b2d`. Passed that state to the current reducer, returned to Import, appended the `gate` declaration and dispatched `RETURN_TO_REVIEW`. Review proposed `gate` on line 2. Run 2 blocked, and both saved texts matched their revision IDs. Advance, Run and Replay each returned the identical state when tried before reparsing. `apps/web/src/session/selectors.ts:45`, `apps/web/src/session/reducer.ts:241`, `apps/web/tests/sixthReview.test.ts:66` |
| P2-1. Return before the first parse gives a false preamble note | Fixed | From the initial state, `SET_RAW_TEXT` with `## Deploy` and its `gate` declaration, then `RETURN_TO_REVIEW`, produced a line 2 proposal, zero notes and a blocked run. `LOAD_FIXTURE` then Return matched ordinary submission for both fixtures. Blank input with no parse returned the identical state. `apps/web/src/session/reducer.ts:472`, `apps/web/tests/sixthReview.test.ts:119`, `:131`, `:142` |
| P2-2. Pasted U+2028 and U+2029 give wrong notes | Fixed for the three pasted documents | The separator after `Deploy` put `gate` on line 3 and the run blocked. The separator inside the quoted name split the declaration, correctly producing one malformed note on line 2. In the list-fence document, `Deploy` owned `gate` on line 5 and the run blocked. `apps/web/src/session/reducer.ts:65`, `apps/web/src/extractor/requiredLines.ts:35`, `packages/engine/src/parser.ts:187`, `apps/web/tests/sixthReview.test.ts:208` |
| P2-3. Start, Run, Replay or Edit dependencies can be enabled and ineffective | Partly fixed | Replayed `SET_RAW_TEXT("## B")` before Start, Run and Replay, and a blank edit before Edit dependencies on a blocked result. The edits were refused and all four controls worked. `LOAD_FIXTURE` was also refused off Import. Injected mismatched states now disable the affected buttons. The requested route back is still missing from an inherited Review or Scenario. `apps/web/src/session/eligibility.ts:23`, `:100`, `:131`, `apps/web/tests/sixthReview.test.ts:162`, `:177` |
| P3-1. A refused dependency action prunes a carried tick | Fixed | Ticked `gate`, ran, appended `edit` on line 3 and submitted again. Remove, Rename, Accept, Add and Mark reviewed on step `absent` each returned the identical state. After Accept all, the tick survived and the second run completed. `apps/web/src/session/eligibility.ts:46`, `:53`, `:63`, `:78`, `:87`, `apps/web/tests/sixthReview.test.ts:247`, `:274` |
| P3-2. Accept manufactures an unproposed dependency | Fixed | On `## Deploy`, accepting a resource named `" "` changed nothing. Marking the step reviewed and running completed with zero dependencies. Wrong-kind and already-closed proposals were also refused. Adding `" gate "` by hand created `gate` and blocked unchecked. `apps/web/src/session/eligibility.ts:46`, `:78`, `apps/web/tests/sixthReview.test.ts:298`, `:312`, `:334` |
| P3-3. A bare list marker creates a nameless step | Fixed on import | Replayed both `"-  "` and `"1)  "` above the `gate` declaration and `## Deploy`. Each produced only `Deploy`, one before-first-step note on line 2 and a completed run. `packages/engine/src/parser.ts:161`, `:171`, `apps/web/tests/sixthReview.test.ts:345` |
| P3-4. The model accepts an ineligible tick or a run after an editor change | Fixed | Fed the checker a Scenario with no confirmed `gate` and a transition granting that tick. It reported an error. It also rejected a run whose stored text and revision agreed with each other while the editor differed before dispatch. `apps/web/tests/modelProperty.test.ts:156`, `:172`, `:206`, `:293`, `:339` |
| P3-5. The copy catalog and reducer task prescribe stale behavior | Partly fixed | The marked preamble correction produced a proposal, and the unclosed list-fence banner correctly excluded its opening step. Both strings now match the catalog. T-W3 uses every step, stores the parsed text and calls for reparsing on return. Its instructions for retaining reviews and ticks still disagree with the reducer in the cases below. `.kiro/specs/web-rehearsal/design.md:1403`, `:1411`, `.kiro/specs/web-rehearsal/tasks.md:94`, `:104`, `:116`, `apps/web/src/copy.ts:68`, `:75` |

## P1

**1. Resubmitting an inherited document can still drop a step and its requirement.** With `fed52c5`, dispatch `SET_RAW_TEXT` with the following JSON string decoded, then `SUBMIT_IMPORT`.

```json
"## A\nbody\u2028## B\u2028Required: `gate` (resource)"
```

Pass the resulting Review state unchanged to `4f138db`. Dispatch `RETURN_TO_IMPORT`, `SUBMIT_IMPORT`, `ACCEPT_ALL_PROPOSALS`, `ADVANCE_TO_SCENARIO` and `RUN_REHEARSAL`. The current parser finds both `A` and `B`, but submission retains the older reviewed-step array because the source string and its hash still match. Review has no `gate` proposal or note. History contains only `A` and reports completion. Direct `RETURN_TO_REVIEW` also fails. A fresh paste proposes `gate` on line 4 and blocks on `B`.

**Reachability:** Cross-version state only. Once supplied, even resubmission through the ordinary controls fails to repair it. Validate that a retained review was built under the current parsing rules before reusing it or allowing a run. The same reuse also preserves a pre-W6 nameless list step on an LF-only document. `apps/web/src/session/eligibility.ts:36`, `:100`, `apps/web/src/session/reducer.ts:234`, `:241`, `:246`, `apps/web/src/session/selectors.ts:185`

**2. An older fixture load can pre-tick a requirement in a custom runbook.** With `609ce79`, submit `## Deploy`, return to Import and load `cache-flush-drill`. Stop there, before opening Scenario or running anything. Pass that Import state unchanged to `4f138db`. Replace the editor text with the following document, then dispatch `RETURN_TO_REVIEW`, accept all, start Scenario and run.

```markdown
## Deploy
Required: `cache-host-reachable` (resource)
```

The run completes with `cache-host-reachable` available despite zero checkbox actions in either revision. The older loader set the fixture tick. The current reducer discards the unverified review but copies the tick by name into the custom document. A fresh current session blocks on the same input.

**Reachability:** Cross-version state only. When rebuilding a legacy review, carry a tick only if its origin can be established. `apps/web/src/session/reducer.ts:248`, `:252`, `:255`, `apps/web/src/session/toggles.ts:42`

## P2

**1. A successful legacy reparse can show a false fence warning and the wrong source line.** Submit the following decoded string with `e919b2d`, pass the state to `4f138db` and dispatch `RETURN_TO_REVIEW`.

```json
"## Deploy\n~~~\u2028~~~\nRequired: `gate` (resource)"
```

The current parser closes the fence on line 3 and correctly proposes `gate` on line 4. Review simultaneously says the fence on line 2 was never closed and displays the declaration on numbered row 3. The unchecked run blocks. Reparsing keeps the historical source string verbatim, while the banner and gutter split only on LF.

**Reachability:** Cross-version state only. Fresh paste shows four rows and no warning. Use the same line boundaries for reparsing, the banner and the numbered source. `apps/web/src/session/reducer.ts:234`, `:262`, `apps/web/src/stages/ReviewStage.tsx:324`, `apps/web/src/components/LineGutter.tsx:23`

**2. An inherited Review or Scenario has no control that can resume the session.** With `e919b2d`, submit `## Deploy` with the line ``Required: `gate` (resource)`` and accept all. Render that Review state under `4f138db`, or advance with the old reducer first and render its Scenario state. Review disables Start and offers Edit runbook only when there are zero steps. Scenario’s only button is disabled Run rehearsal. The stage trail is plain text. A direct `RETURN_TO_REVIEW` repairs either state, but the user cannot issue it from those screens.

**Reachability:** Requires supplying an older state. A fresh page starts at Import. Expose the existing recovery action when the current review cannot advance or run. `apps/web/src/stages/ReviewStage.tsx:365`, `:408`, `apps/web/src/stages/ScenarioStage.tsx:101`, `apps/web/src/App.tsx:37`, `:146`

## P3

**1. The marker note’s suggested edit can remove the declaration’s owning step.** Paste the following document through the normal screens.

```markdown
- Required: `gate` (resource)
## Done
```

Line 1 correctly gets a marker note. Following its instruction to start the line with `Required:` removes the first list step. With zero or two leading spaces, the next review gives a preamble note instead, and the run still completes. Keeping a named list item such as `- Deploy` and placing the indented declaration below it produces a proposal and blocks. The reason is accurate, but the correction is incomplete when the marker itself creates the step. **Reachability:** Fresh screens. `apps/web/src/copy.ts:63`, `apps/web/src/extractor/requiredLines.ts:50`, `packages/engine/src/parser.ts:161`

**2. Return accepts a blank editor when a matching blank parse is supplied.** Start with `initialState`, set `rawText` and `parsedText` to `" "`, and set `parsed` to `parseRunbook(" ")`. `RETURN_TO_REVIEW` returns a new object on Review. W2 says a blank return changes nothing. The check accepts as soon as the two texts match. **Reachability:** Hand-built state only. Ordinary submission refuses blank text. `apps/web/src/session/eligibility.ts:41`, `apps/web/src/session/reducer.ts:472`, `.kiro/specs/web-rehearsal/requirements.md:95`

**3. Some controls still implement their own eligibility rules.** Submit the two-line `Deploy` and `gate` document, accept `gate`, open Rename and save a changed name. Review independently checks the confirmed row and trimmed name before dispatch. Mark reviewed uses its own visibility check, and Scenario builds its checkboxes separately from `canToggle`. I found agreement across all 18 action types on fresh screen paths. The remaining gap is the shared implementation W2 explicitly requires. **Reachability:** These controls are on normal screens. No refused click or necessary disabled control reproduced there. `apps/web/src/stages/ReviewStage.tsx:125`, `:289`, `apps/web/src/stages/ScenarioStage.tsx:26`, `apps/web/src/session/eligibility.ts:63`, `:87`, `:118`, `.kiro/specs/web-rehearsal/design.md:256`

**4. Several spec instructions still give the wrong result when followed.** T-W3 says a matching revision ID preserves the review, which fails for P1-1. It also says changed-text Return keeps the toggle maps intact. Replacing a ticked `gate` with `new-gate` and returning actually changes `{gate: true}` to `{new-gate: false}`. T-W11 says one reviewed step enables Run. In a Scenario built from `## A\n## B` with only `A` reviewed, Run is correctly disabled. The design also still names `state.rawText` as the Review gutter source and notes input, although Review uses the parsed text. **Reachability:** Documentation defects. The changed-text and partial-review checks used direct dispatch or supplied state. `.kiro/specs/web-rehearsal/tasks.md:94`, `:116`, `:350`, `:357`, `.kiro/specs/web-rehearsal/design.md:1627`, `:1803`, `apps/web/src/session/reducer.ts:255`, `apps/web/src/stages/ReviewStage.tsx:322`

## Verification

- Confirmed `main` at `4f138dbd9640c81690a21716205969e13e5b3d0b`, directly after `fed52c5`. Both TypeScript checks and `git diff --check` passed. Independently reran **122 engine tests and 736 web tests**, all passing, with test caches disabled. An in-memory production build matched the existing HTML, JavaScript, CSS and source map byte for byte.
- Drove the production bundle in jsdom. Both fixtures showed **zero notes**. Cache blocked at step three on `cache-flush-permission`. After Edit runbook, changing it to `flush-approval`, reviewing and accepting again, the same three sample ticks remained and step three blocked on the new unchecked name. Database completed all six steps. Blocked and completed Replay, Edit dependencies, opening an earlier run, Back to latest run and manual Add and Remove all worked.
- Exercised **240,000 direct actions in 3,000 fresh sessions** across all 18 action types. Every refusal preserved object identity. All 13,024 runs matched independent checks of steps, dependencies, first missing requirement, outcome, stored text and revision. The cross-version reproductions used states produced by the actual historical reducers.
- Checked **46,400 generated documents containing 148,842 recognized Required lines**. Each had the expected proposal or note, including its reason and fence opener where applicable. Replayed the earlier dedent, tab, continuation-fence, false-closer and multiline-code-span documents.
- Tested what pasted text can contain. CRLF, CR, LF, U+2028 and U+2029 all separated a heading from its declaration and produced an unchecked block. Literal VT, FF, NEL and U+001C through U+001E can also arrive in a textarea paste. They stayed inside the same logical line, so the same layout produced no proposal or note and completed. They are outside the five documented endings. Tab and every documented Unicode space separator worked as leading indentation. U+FEFF, U+200B, U+180E and U+2060 also survived paste but are outside the documented indentation class. These checks used simulated clipboard input in the production bundle.
- Read all four supplied verification logs. Installation and native headless Chromium were supplied checks. I independently reran the suites, in-memory build and jsdom walks. The working tree remained clean. No file was created, edited or deleted, and no commit was made.