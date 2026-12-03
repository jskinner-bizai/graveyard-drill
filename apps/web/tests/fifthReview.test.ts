// fifthReview.test.ts: reducer, fence and note level tests for the fifth outside review of
// 2026-12-02 (V1 to V7, T-W27). Each test fails on the code as it was at e919b2d. V1 and V2
// replay the review sequences by dispatching straight at the reducer, because the reducer
// has to hold the invariant by itself, whichever buttons the screens show. The model based
// property is in modelProperty.test.ts. No DOM, no React.

import { describe, it, expect } from "vitest";
import { parseRunbook } from "@graveyard-drill/engine";
import { initialState, reduce } from "../src/session/reducer.js";
import { selectAllSteps, selectParsedText, selectRunbookTitle } from "../src/session/selectors.js";
import { extractDependencies } from "../src/extractor/dependencyExtractor.js";
import { requiredLineNotes } from "../src/extractor/requiredLines.js";
import { fenceOpenerLines, fencedLineFlags, unclosedFenceLine } from "../src/fences.js";
import { REVIEW_BEFORE_FIRST_STEP_REQUIRED, REVIEW_UNCLOSED_FENCE } from "../src/copy.js";
import type { Action, HistoryEntry, SessionState } from "../src/session/types.js";

function dispatch(state: SessionState, ...actions: Action[]): SessionState {
  return actions.reduce(reduce, state);
}

function lines(...parts: string[]): string {
  return parts.join("\n");
}

function lastRun(state: SessionState): HistoryEntry {
  const entry = state.history[state.history.length - 1];
  if (entry === undefined) throw new Error("test setup: no run");
  return entry;
}

function missing(state: SessionState): string[] {
  return (lastRun(state).trace.blockedAt?.missingDependencies ?? []).map((d) => d.name);
}

function notesOf(text: string): ReturnType<typeof requiredLineNotes> {
  return requiredLineNotes(text, parseRunbook(text).steps);
}

function proposalLines(text: string): number[] {
  return parseRunbook(text).steps.flatMap((s) => extractDependencies(s).map((p) => p.sourceLine));
}

describe("V1 (P1-1): the steps in the state belong to the text they were parsed from", () => {
  const ONE = "## Deploy";
  const TWO = lines("## Deploy", "Required: `gate` (resource)");

  function afterFirstRun(): SessionState {
    return dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: ONE },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
  }

  it("the review sequence: gate is a proposal after the return and the run blocks on gate", () => {
    let s = afterFirstRun();
    expect(lastRun(s).trace.outcome).toBe("completed");

    s = dispatch(
      s,
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: TWO },
      { type: "RETURN_TO_REVIEW" }
    );
    // RETURN_TO_REVIEW parsed the editor text, as SUBMIT_IMPORT would have.
    expect(s.stage).toBe("review");
    expect(s.parsedText).toBe(TWO);
    expect(s.parsed?.revisionId).toBe(parseRunbook(TWO).revisionId);
    expect(s.reviewedSteps[0]?.proposals.map((p) => p.name)).toEqual(["gate"]);
    expect(s.reviewedSteps[0]?.reviewed).toBe(false);
    expect(notesOf(selectParsedText(s))).toEqual([]);

    s = dispatch(s, { type: "ACCEPT_ALL_PROPOSALS" }, { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
    expect(s.history).toHaveLength(2);
    expect(lastRun(s).trace.outcome).toBe("blocked");
    expect(missing(s)).toEqual(["gate"]);
    expect(lastRun(s).rawText).toBe(TWO);
    for (const entry of s.history) {
      expect(parseRunbook(entry.rawText).revisionId).toBe(entry.revisionId);
      expect(entry.trace.revisionId).toBe(entry.revisionId);
    }
  });

  it("RETURN_TO_REVIEW with the same text keeps the review as it was", () => {
    const s = afterFirstRun();
    const back = dispatch(s, { type: "RETURN_TO_REVIEW" });
    expect(back.stage).toBe("review");
    expect(back.reviewedSteps).toBe(s.reviewedSteps);
  });

  it("RETURN_TO_REVIEW with a blank editor text changes nothing", () => {
    const s = dispatch(afterFirstRun(), { type: "RETURN_TO_IMPORT" }, { type: "SET_RAW_TEXT", text: "  \n" });
    expect(reduce(s, { type: "RETURN_TO_REVIEW" })).toBe(s);
  });

  it("ADVANCE_TO_SCENARIO, RUN_REHEARSAL and REPLAY change nothing while the two texts differ", () => {
    const reviewed = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: ONE },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    const editedReview = { ...reviewed, rawText: TWO };
    expect(reduce(editedReview, { type: "ADVANCE_TO_SCENARIO" })).toBe(editedReview);

    const scenario = dispatch(reviewed, { type: "ADVANCE_TO_SCENARIO" });
    const editedScenario = { ...scenario, rawText: TWO };
    expect(reduce(editedScenario, { type: "RUN_REHEARSAL" })).toBe(editedScenario);

    const result = dispatch(scenario, { type: "RUN_REHEARSAL" });
    const editedResult = { ...result, rawText: TWO };
    expect(reduce(editedResult, { type: "REPLAY" })).toBe(editedResult);
    expect(editedResult.history).toHaveLength(1);
  });

  // Changed in T-W28 (W1, W2): the editor text only changes on the import stage, so the
  // user goes back to it before typing; and a state with no parse has no parsed text, so
  // selectParsedText gives the empty string and never the editor text.
  it("the review text and the title are the parsed text, not the editor text", () => {
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: lines("# First title", "## One") },
      { type: "SUBMIT_IMPORT" },
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: lines("# Second title", "## One", "## Two") }
    );
    expect(s.rawText).toBe(lines("# Second title", "## One", "## Two"));
    expect(selectParsedText(s)).toBe(lines("# First title", "## One"));
    expect(selectRunbookTitle(s)).toBe("First title");
    // A state with no parse has no parsed text.
    expect(selectParsedText(reduce(initialState, { type: "SET_RAW_TEXT", text: "x" }))).toBe("");
  });

  it("SUBMIT_IMPORT on the same text keeps the review, and on another text replaces it", () => {
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: TWO },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "RETURN_TO_IMPORT" }
    );
    expect(dispatch(s, { type: "SUBMIT_IMPORT" }).reviewedSteps).toBe(s.reviewedSteps);
    const replaced = dispatch(s, { type: "SET_RAW_TEXT", text: ONE }, { type: "SUBMIT_IMPORT" });
    expect(replaced.reviewedSteps).not.toBe(s.reviewedSteps);
    expect(replaced.parsedText).toBe(ONE);
  });
});

describe("V2 (P1-2): every action has a precondition", () => {
  const TWO_STEPS = lines("## Prepare", "## Deploy", "Required: `gate` (resource)");

  // Two steps, the first marked reviewed, gate accepted on the second, which is left
  // unreviewed. This is the review sequence.
  function halfReviewed(): SessionState {
    return dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: TWO_STEPS },
      { type: "SUBMIT_IMPORT" },
      { type: "MARK_STEP_REVIEWED", stepId: "step-1" },
      { type: "ACCEPT_DEPENDENCY", stepId: "step-2", dep: { name: "gate", kind: "resource" } }
    );
  }

  it("the review sequence: ADVANCE_TO_SCENARIO is refused and RUN_REHEARSAL records nothing", () => {
    const s = halfReviewed();
    expect(s.reviewedSteps.map((rs) => rs.reviewed)).toEqual([true, false]);
    expect(s.reviewedSteps[1]?.confirmed).toEqual([{ name: "gate", kind: "resource" }]);
    expect(reduce(s, { type: "ADVANCE_TO_SCENARIO" })).toBe(s);
    const run = dispatch(s, { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
    expect(run).toBe(s);
    expect(run.history).toHaveLength(0);
    expect(run.stage).toBe("review");
  });

  it("the review sequence with REPLAY: nothing is recorded on a result stage with an unreviewed step", () => {
    const done = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: lines("## Prepare", "## Deploy") },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(done.history).toHaveLength(1);
    const unreviewed = {
      ...done,
      reviewedSteps: done.reviewedSteps.map((rs, i) => (i === 1 ? { ...rs, reviewed: false } : rs)),
    };
    expect(reduce(unreviewed, { type: "REPLAY" })).toBe(unreviewed);
    // The same with the scenario stage and RUN_REHEARSAL.
    const onScenario = { ...unreviewed, stage: "scenario" as const };
    expect(reduce(onScenario, { type: "RUN_REHEARSAL" })).toBe(onScenario);
  });

  it("a run is made from all steps of the revision", () => {
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: TWO_STEPS },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(s).steps).toHaveLength(2);
    expect(lastRun(s).steps).toEqual(selectAllSteps(s));
    expect(lastRun(s).trace.outcome).toBe("blocked");
    expect(missing(s)).toEqual(["gate"]);
  });

  describe("the table, row by row", () => {
    const DOC = lines("## One", "Required: `A` (resource)", "## Two");
    const importState: SessionState = { ...initialState, rawText: DOC };
    const reviewState = dispatch(importState, { type: "SUBMIT_IMPORT" });
    const reviewedState = dispatch(reviewState, { type: "ACCEPT_ALL_PROPOSALS" });
    const scenarioState = dispatch(reviewedState, { type: "ADVANCE_TO_SCENARIO" });
    const completedState = dispatch(scenarioState, { type: "TOGGLE_RESOURCE", name: "A" }, { type: "RUN_REHEARSAL" });
    const blockedState = dispatch(scenarioState, { type: "RUN_REHEARSAL" });
    const historyState: SessionState = { ...blockedState, stage: "history" };

    it("the fixture states are on the stages the table names", () => {
      expect([importState.stage, reviewState.stage, scenarioState.stage]).toEqual(["import", "review", "scenario"]);
      expect([completedState.stage, blockedState.stage]).toEqual(["rehearsal", "dead-step"]);
    });

    it("SUBMIT_IMPORT only on the import stage", () => {
      for (const s of [reviewState, reviewedState, scenarioState, completedState, blockedState, historyState]) {
        expect(reduce(s, { type: "SUBMIT_IMPORT" }), s.stage).toBe(s);
      }
      expect(reduce(importState, { type: "SUBMIT_IMPORT" }).stage).toBe("review");
    });

    const DEPENDENCY_ACTIONS: Action[] = [
      { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "A", kind: "resource" } },
      { type: "REMOVE_DEPENDENCY", stepId: "step-1", dep: { name: "A", kind: "resource" } },
      { type: "RENAME_DEPENDENCY", stepId: "step-1", oldName: "A", newDep: { name: "B", kind: "resource" } },
      { type: "ADD_DEPENDENCY", stepId: "step-1", dep: { name: "C", kind: "resource" } },
      { type: "MARK_STEP_REVIEWED", stepId: "step-1" },
      { type: "ACCEPT_ALL_PROPOSALS" },
    ];

    it("the dependency actions only on the review stage", () => {
      for (const action of DEPENDENCY_ACTIONS) {
        for (const s of [importState, scenarioState, completedState, blockedState, historyState]) {
          expect(reduce(s, action), `${action.type} on ${s.stage}`).toBe(s);
        }
      }
      const accepted = reduce(reviewState, DEPENDENCY_ACTIONS[0] as Action);
      expect(accepted.reviewedSteps[0]?.confirmed).toEqual([{ name: "A", kind: "resource" }]);
      expect(reduce(reviewState, { type: "ADD_DEPENDENCY", stepId: "step-1", dep: { name: "C", kind: "resource" } })
        .reviewedSteps[0]?.confirmed).toEqual([{ name: "C", kind: "resource" }]);
      expect(reduce(reviewState, { type: "MARK_STEP_REVIEWED", stepId: "step-1" }).reviewedSteps[0]?.reviewed).toBe(true);
    });

    it("ADVANCE_TO_SCENARIO only from the review stage, and only with every step reviewed", () => {
      for (const s of [importState, scenarioState, completedState, blockedState, historyState]) {
        expect(reduce(s, { type: "ADVANCE_TO_SCENARIO" }), s.stage).toBe(s);
      }
      expect(reduce(reviewState, { type: "ADVANCE_TO_SCENARIO" })).toBe(reviewState);
      expect(reduce(reviewedState, { type: "ADVANCE_TO_SCENARIO" }).stage).toBe("scenario");
    });

    it("ADVANCE_TO_SCENARIO is refused when the document has no step", () => {
      const empty = dispatch(initialState, { type: "SET_RAW_TEXT", text: "Just prose." }, { type: "SUBMIT_IMPORT" });
      expect(empty.reviewedSteps).toHaveLength(0);
      expect(reduce(empty, { type: "ADVANCE_TO_SCENARIO" })).toBe(empty);
    });

    it("SET_SCENARIO_NAME and the toggles only on the scenario stage", () => {
      const rename: Action = { type: "SET_SCENARIO_NAME", name: "other" };
      for (const s of [importState, reviewedState, completedState, blockedState]) {
        expect(reduce(s, rename), s.stage).toBe(s);
        expect(reduce(s, { type: "TOGGLE_RESOURCE", name: "A" }), s.stage).toBe(s);
        expect(reduce(s, { type: "TOGGLE_ASSUMPTION", name: "A" }), s.stage).toBe(s);
      }
      expect(reduce(scenarioState, rename).scenarioName).toBe("other");
    });

    it("RUN_REHEARSAL only on the scenario stage", () => {
      for (const s of [importState, reviewedState, completedState, blockedState, historyState]) {
        expect(reduce(s, { type: "RUN_REHEARSAL" }), s.stage).toBe(s);
      }
      expect(reduce(scenarioState, { type: "RUN_REHEARSAL" }).history).toHaveLength(1);
    });

    it("REPLAY only on a result stage", () => {
      for (const s of [importState, reviewedState, scenarioState]) {
        expect(reduce(s, { type: "REPLAY" }), s.stage).toBe(s);
      }
      for (const s of [completedState, blockedState, historyState]) {
        expect(reduce(s, { type: "REPLAY" }).history, s.stage).toHaveLength(2);
      }
    });

    it("SELECT_HISTORY_ENTRY needs a run in the history, and RETURN_TO_IMPORT works anywhere", () => {
      expect(reduce(importState, { type: "SELECT_HISTORY_ENTRY", runNumber: 1 })).toBe(importState);
      expect(reduce(scenarioState, { type: "RETURN_TO_IMPORT" }).stage).toBe("import");
      expect(reduce(blockedState, { type: "RETURN_TO_IMPORT" }).stage).toBe("import");
    });
  });
});

describe("V4 (P2-1): a delimiter left of a list item ends its fence before it is tested as a closer", () => {
  const DOC = lines(
    "- Example",
    "  ~~~text",
    "~~~",
    "~~~",
    "## Release",
    "Required: `gate` (resource)"
  );

  it("the fence helper: line 3 opens a top level fence, line 4 closes it, Release is outside", () => {
    expect(fencedLineFlags(DOC.split("\n"))).toEqual([false, true, true, true, false, false]);
    expect(fenceOpenerLines(DOC.split("\n"))).toEqual([null, 2, 3, 3, null, null]);
    expect(unclosedFenceLine(DOC.split("\n"))).toBeNull();
  });

  it("Release is a step, gate is proposed from line 6, and the review gives no note", () => {
    expect(parseRunbook(DOC).steps.map((s) => s.title)).toEqual(["Example", "Release"]);
    expect(proposalLines(DOC)).toEqual([6]);
    expect(notesOf(DOC)).toEqual([]);
  });

  it("the run blocks on gate", () => {
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: DOC },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(s).trace.outcome).toBe("blocked");
    expect(missing(s)).toEqual(["gate"]);
  });

  it("a delimiter at or right of the content column still closes the list fence", () => {
    expect(fencedLineFlags(["- Example", "  ~~~text", "  ~~~", "y"])).toEqual([false, true, true, false]);
    expect(fencedLineFlags(["- ~~~", "  x", "  ~~~", "y"])).toEqual([true, true, true, false]);
  });

  it("a delimiter left of the content column is never the closer, so the fence seen next hides the rest", () => {
    const doc = ["- Example", "  ~~~text", "~~~", "## Hidden", "Required: `gate` (resource)"];
    expect(fencedLineFlags(doc)).toEqual([false, true, true, true, true]);
    expect(unclosedFenceLine(doc)).toBe(3);
  });

  it("the seven and eight space closers of a hyphen and a tab are still told apart", () => {
    expect(fencedLineFlags(["-\t~~~", "    x", " ".repeat(7) + "~~~", "    y"])).toEqual([true, true, true, false]);
    expect(fencedLineFlags(["-\t~~~", "    x", " ".repeat(8) + "~~~", "    y"])).toEqual([true, true, true, true]);
  });
});

describe("V5 (P3-1): the before the first step note gives a correction that works", () => {
  const MARKED = lines("# Release", "> Required: `gate` (resource)", "## Deploy");

  it("says to write the declaration with no list or quote marker in front", () => {
    const text = REVIEW_BEFORE_FIRST_STEP_REQUIRED(2);
    expect(text).toContain("under the heading or list item of the step that needs it");
    expect(text).toContain("no list or quote marker in front");
    expect(text).not.toContain("Move it");
  });

  it("the note appears for the marked line, and following the advice gives a proposal and no note", () => {
    expect(notesOf(MARKED)).toEqual([{ line: 2, reason: "before-first-step", stepId: null, openedAt: null }]);
    const fixed = lines("# Release", "## Deploy", "Required: `gate` (resource)");
    expect(notesOf(fixed)).toEqual([]);
    expect(proposalLines(fixed)).toEqual([3]);
  });
});

describe("V6 (P3-2): the unclosed fence note speaks of the lines after the opening line", () => {
  const DOC = lines("- ~~~text", "  Required: `gate` (resource)");

  it("the wording", () => {
    expect(REVIEW_UNCLOSED_FENCE(1)).toBe(
      "The code fence opened on line 1 was never closed, so the lines after it to the end were read as code, and steps and Required lines in them were not read."
    );
    expect(REVIEW_UNCLOSED_FENCE(1)).not.toContain("from line 1");
  });

  it("the opening line is a step, and the note names line 2 as the fenced one", () => {
    expect(unclosedFenceLine(DOC.split("\n"))).toBe(1);
    expect(parseRunbook(DOC).steps.map((s) => s.title)).toEqual(["~~~text"]);
    expect(notesOf(DOC)).toEqual([{ line: 2, reason: "fenced", stepId: null, openedAt: 1 }]);
  });
});

describe("V7 (P3-3): a heading with an empty title is not a step boundary", () => {
  it("the review document: one step, and line 2 gets the before the first step note", () => {
    const doc = lines(" ##  ", "Required: `gate` (resource)", "## Deploy");
    expect(parseRunbook(doc).steps.map((s) => s.title)).toEqual(["Deploy"]);
    expect(proposalLines(doc)).toEqual([]);
    expect(notesOf(doc)).toEqual([{ line: 2, reason: "before-first-step", stepId: null, openedAt: null }]);
  });

  it("with one trailing space less the heading has a title and is a step", () => {
    const doc = lines(" ## x", "Required: `gate` (resource)", "## Deploy");
    expect(parseRunbook(doc).steps.map((s) => s.title)).toEqual(["x", "Deploy"]);
    expect(proposalLines(doc)).toEqual([2]);
  });

  it("a nameless heading does not end a list item, as it is not a step", () => {
    // Both headings are indented to the content column of the list item. A heading that is
    // a step ends the item, so the indented delimiter after it opens no fence. A nameless
    // heading is not a step, so the item goes on and the delimiter opens a bound fence.
    expect(fencedLineFlags(["- Item", "  ##  ", "    ~~~", "  x"])).toEqual([false, false, true, true]);
    expect(fencedLineFlags(["- Item", "  ## H", "    ~~~", "  x"])).toEqual([false, false, false, false]);
  });
});
