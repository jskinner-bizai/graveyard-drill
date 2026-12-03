// sixthReview.test.ts: reducer, note and extractor level tests for the sixth outside
// review of 2026-12-02 (W1 to W6, T-W28). Each test fails on the code as it was at
// fed52c5. The review sequences are dispatched straight at the reducer, because the
// reducer holds the rules by itself. The rendered side (every button against the
// reducer) is in sixthReview.test.tsx. No DOM, no React.

import { describe, it, expect } from "vitest";
import { parseRunbook } from "@graveyard-drill/engine";
import { initialState, reduce } from "../src/session/reducer.js";
import { selectHasParse, selectParsedText } from "../src/session/selectors.js";
import { getToggle } from "../src/session/toggles.js";
import { extractDependencies } from "../src/extractor/dependencyExtractor.js";
import { requiredLineNotes } from "../src/extractor/requiredLines.js";
import type { Action, FixtureId, HistoryEntry, SessionState } from "../src/session/types.js";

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

function notesOf(state: SessionState): ReturnType<typeof requiredLineNotes> {
  return requiredLineNotes(selectParsedText(state), state.parsed?.steps ?? []);
}

function proposals(state: SessionState): string[] {
  return state.reviewedSteps.flatMap((rs) => rs.proposals.map((p) => `${rs.parsed.id}:${p.name}@${String(p.sourceLine)}`));
}

const RUN: Action[] = [{ type: "ACCEPT_ALL_PROPOSALS" }, { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" }];

/** The shape the e919b2d reducer produced: a parse and no parsedText field at all. */
function oldShape(state: SessionState): SessionState {
  const copy: Partial<SessionState> = { ...state };
  delete copy.parsedText;
  return copy as SessionState;
}

describe("W1 (P1-1): a state with a parse and no parsed text is not parsed", () => {
  const ONE = "## Deploy";
  const TWO = lines("## Deploy", "Required: `gate` (resource)");

  // Run 1 of the review: ## Deploy run to completion, then the parsed text taken away, as a
  // state of the older reducer has it.
  function oldCompletedRun(): SessionState {
    const s = dispatch(initialState, { type: "SET_RAW_TEXT", text: ONE }, { type: "SUBMIT_IMPORT" }, ...RUN);
    expect(lastRun(s).trace.outcome).toBe("completed");
    const old = oldShape(s);
    expect("parsedText" in old).toBe(false);
    expect(old.parsed).not.toBeNull();
    return old;
  }

  it("the review sequence: gate is proposed after the return, and run 2 blocks on it", () => {
    let s = dispatch(
      oldCompletedRun(),
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: TWO },
      { type: "RETURN_TO_REVIEW" }
    );
    expect(s.stage).toBe("review");
    expect(s.parsedText).toBe(TWO);
    expect(proposals(s)).toEqual(["step-1:gate@2"]);
    s = dispatch(s, ...RUN);
    expect(s.history).toHaveLength(2);
    expect(lastRun(s).trace.outcome).toBe("blocked");
    expect(missing(s)).toEqual(["gate"]);
    for (const entry of s.history) {
      expect(parseRunbook(entry.rawText).revisionId).toBe(entry.revisionId);
    }
  });

  it("is not parsed: selectHasParse is false and there is no parsed text", () => {
    const old = oldCompletedRun();
    expect(selectHasParse(old)).toBe(false);
    expect(selectParsedText(old)).toBe("");
  });

  it("ADVANCE_TO_SCENARIO, RUN_REHEARSAL and REPLAY change nothing", () => {
    const old = oldCompletedRun();
    expect(reduce(old, { type: "REPLAY" })).toBe(old);
    const onScenario: SessionState = { ...old, stage: "scenario" };
    expect(reduce(onScenario, { type: "RUN_REHEARSAL" })).toBe(onScenario);
    const onReview: SessionState = { ...old, stage: "review" };
    expect(reduce(onReview, { type: "ADVANCE_TO_SCENARIO" })).toBe(onReview);
  });

  it("RETURN_TO_REVIEW parses the editor text even when it is the text of the old parse", () => {
    const old = oldCompletedRun();
    const back = reduce(old, { type: "RETURN_TO_REVIEW" });
    expect(back.stage).toBe("review");
    expect(back.parsedText).toBe(ONE);
    expect(back.reviewedSteps).not.toBe(old.reviewedSteps);
    expect(back.reviewedSteps.every((rs) => !rs.reviewed)).toBe(true);
  });

  it("the initial state has a parsed text of null, and every parse sets it", () => {
    expect(initialState.parsedText).toBeNull();
    const s = dispatch(initialState, { type: "SET_RAW_TEXT", text: ONE }, { type: "SUBMIT_IMPORT" });
    expect(s.parsedText).toBe(ONE);
  });
});

describe("W2 (P2-3, P2-1): the editor text only changes on the import stage", () => {
  const DOC = lines("## Deploy", "Required: `gate` (resource)");

  it("the review sequence: SET_RAW_TEXT then RETURN_TO_REVIEW on a fresh state gives the step, the proposal and no note", () => {
    const s = dispatch(initialState, { type: "SET_RAW_TEXT", text: DOC }, { type: "RETURN_TO_REVIEW" });
    expect(s.stage).toBe("review");
    expect(s.parsedText).toBe(DOC);
    expect(s.reviewedSteps.map((rs) => rs.parsed.title)).toEqual(["Deploy"]);
    expect(proposals(s)).toEqual(["step-1:gate@2"]);
    expect(notesOf(s)).toEqual([]);
    const run = dispatch(s, ...RUN);
    expect(missing(run)).toEqual(["gate"]);
  });

  for (const fixtureId of ["cache-flush-drill", "db-failover-drill"] as FixtureId[]) {
    it(`LOAD_FIXTURE ${fixtureId} then RETURN_TO_REVIEW gives no note, and the same review as Review steps`, () => {
      const loaded = reduce(initialState, { type: "LOAD_FIXTURE", fixtureId });
      const back = reduce(loaded, { type: "RETURN_TO_REVIEW" });
      const submitted = reduce(loaded, { type: "SUBMIT_IMPORT" });
      expect(back.stage).toBe("review");
      expect(notesOf(back)).toEqual([]);
      expect(back.reviewedSteps).toEqual(submitted.reviewedSteps);
      expect(back.parsed).toEqual(submitted.parsed);
    });
  }

  it("RETURN_TO_REVIEW with a blank text and no parse changes nothing", () => {
    expect(reduce(initialState, { type: "RETURN_TO_REVIEW" })).toBe(initialState);
    const blank = reduce(initialState, { type: "SET_RAW_TEXT", text: " \n\t" });
    expect(reduce(blank, { type: "RETURN_TO_REVIEW" })).toBe(blank);
  });

  // The states of every stage after the import stage, reached the way a user does.
  const review = dispatch(initialState, { type: "SET_RAW_TEXT", text: "## A" }, { type: "SUBMIT_IMPORT" });
  const reviewed = reduce(review, { type: "ACCEPT_ALL_PROPOSALS" });
  const scenario = reduce(reviewed, { type: "ADVANCE_TO_SCENARIO" });
  const completed = reduce(scenario, { type: "RUN_REHEARSAL" });
  const blocked = dispatch(
    initialState,
    { type: "SET_RAW_TEXT", text: DOC },
    { type: "SUBMIT_IMPORT" },
    ...RUN
  );
  const history: SessionState = { ...completed, stage: "history" };
  const LATER = [review, reviewed, scenario, completed, blocked, history];

  it("SET_RAW_TEXT and LOAD_FIXTURE change nothing on any stage but import", () => {
    expect(completed.stage).toBe("rehearsal");
    expect(blocked.stage).toBe("dead-step");
    for (const s of LATER) {
      for (const action of [
        { type: "SET_RAW_TEXT", text: "## B" },
        { type: "SET_RAW_TEXT", text: "" },
        { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" },
        { type: "LOAD_FIXTURE", fixtureId: "db-failover-drill" },
      ] as Action[]) {
        expect(reduce(s, action), `${action.type} on ${s.stage}`).toBe(s);
      }
    }
  });

  it("the review sequences of P2-3: after the refused edit, Start, Run and Replay each work", () => {
    const edit: Action = { type: "SET_RAW_TEXT", text: "## B" };
    expect(reduce(reduce(reviewed, edit), { type: "ADVANCE_TO_SCENARIO" }).stage).toBe("scenario");
    expect(reduce(reduce(scenario, edit), { type: "RUN_REHEARSAL" }).history).toHaveLength(1);
    expect(reduce(reduce(completed, edit), { type: "REPLAY" }).history).toHaveLength(2);
    expect(reduce(reduce(blocked, edit), { type: "REPLAY" }).history).toHaveLength(2);
    // A blank editor text on a blocked result is refused too, so Edit dependencies works.
    const back = reduce(reduce(blocked, { type: "SET_RAW_TEXT", text: "" }), { type: "RETURN_TO_REVIEW" });
    expect(back.stage).toBe("review");
    expect(back.reviewedSteps).toBe(blocked.reviewedSteps);
  });

  it("on the import stage the text still changes, and RETURN_TO_REVIEW reads the new text", () => {
    const s = dispatch(completed, { type: "RETURN_TO_IMPORT" }, { type: "SET_RAW_TEXT", text: DOC });
    expect(s.rawText).toBe(DOC);
    const back = reduce(s, { type: "RETURN_TO_REVIEW" });
    expect(back.parsedText).toBe(DOC);
    expect(proposals(back)).toEqual(["step-1:gate@2"]);
  });
});

describe("W3 (P2-2): U+2028 and U+2029 are line breaks", () => {
  function submit(text: string): SessionState {
    return dispatch(initialState, { type: "SET_RAW_TEXT", text }, { type: "SUBMIT_IMPORT" });
  }

  it("SET_RAW_TEXT turns each separator into a line feed, as CR LF and CR", () => {
    const s = reduce(initialState, { type: "SET_RAW_TEXT", text: "a\u2028b\u2029c\r\nd\re" });
    expect(s.rawText).toBe("a\nb\nc\nd\ne");
  });

  it("the first review document: Deploy is a step and the run blocks on gate", () => {
    const s = submit("## Deploy\u2028\nRequired: `gate` (resource)\n## Done");
    expect(s.rawText).toBe(lines("## Deploy", "", "Required: `gate` (resource)", "## Done"));
    expect(s.reviewedSteps.map((rs) => rs.parsed.title)).toEqual(["Deploy", "Done"]);
    expect(proposals(s)).toEqual(["step-1:gate@3"]);
    expect(notesOf(s)).toEqual([]);
    const run = dispatch(s, ...RUN);
    expect(lastRun(run).trace.outcome).toBe("blocked");
    expect(missing(run)).toEqual(["gate"]);
  });

  it("the second review document: the name is cut by the break, so line 2 gets the not a valid declaration note", () => {
    const s = submit("## Deploy\nRequired: `gate\u2029` (resource)");
    expect(s.rawText).toBe(lines("## Deploy", "Required: `gate", "` (resource)"));
    expect(s.reviewedSteps[0]?.parsed.sourceLines).toEqual({ startLine: 1, endLine: 3 });
    expect(proposals(s)).toEqual([]);
    expect(notesOf(s)).toEqual([{ line: 2, reason: "malformed", stepId: "step-1", openedAt: null }]);
  });

  it("the third review document: the Required line is read and the run blocks on gate", () => {
    const s = submit("- Example\n  ## Deploy\u2028\n    ~~~\n  Required: `gate` (resource)\n    ~~~\n## Done");
    expect(s.reviewedSteps.map((rs) => rs.parsed.title)).toEqual(["Example", "Deploy", "Done"]);
    expect(proposals(s)).toEqual(["step-2:gate@5"]);
    expect(notesOf(s)).toEqual([]);
    const run = dispatch(s, ...RUN);
    expect(missing(run)).toEqual(["gate"]);
  });

  it("requiredLineNotes splits on the separators too, so a text that was not normalised agrees", () => {
    const raw = "## Deploy\u2028Required: `gate` (resource)";
    const steps = parseRunbook(raw).steps;
    expect(steps.flatMap((st) => extractDependencies(st).map((p) => p.sourceLine))).toEqual([2]);
    expect(requiredLineNotes(raw, steps)).toEqual([]);
  });
});

describe("W4 (P3-1): a dependency action for a step that does not exist returns the same state", () => {
  const DOC = lines("## Deploy", "Required: `gate` (resource)");

  it("the review sequence: the invalid removal does not prune the carried tick, and the run completes", () => {
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: DOC },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_RESOURCE", name: "gate" },
      { type: "RUN_REHEARSAL" },
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: lines(DOC, "edit") },
      { type: "SUBMIT_IMPORT" }
    );
    expect(getToggle(s.scenarioResources, "gate")).toBe(true);
    const removed = reduce(s, { type: "REMOVE_DEPENDENCY", stepId: "absent", dep: { name: "gate", kind: "resource" } });
    expect(removed).toBe(s);
    const renamed = reduce(s, {
      type: "RENAME_DEPENDENCY",
      stepId: "absent",
      oldName: "gate",
      newDep: { name: "other", kind: "resource" },
    });
    expect(renamed).toBe(s);
    s = dispatch(removed, ...RUN);
    expect(lastRun(s).trace.outcome).toBe("completed");
  });

  it("every dependency action on an absent step returns the same object", () => {
    const s = dispatch(initialState, { type: "SET_RAW_TEXT", text: DOC }, { type: "SUBMIT_IMPORT" });
    const dep = { name: "gate", kind: "resource" as const };
    for (const action of [
      { type: "ACCEPT_DEPENDENCY", stepId: "absent", dep },
      { type: "REMOVE_DEPENDENCY", stepId: "absent", dep },
      { type: "RENAME_DEPENDENCY", stepId: "absent", oldName: "gate", newDep: { name: "x", kind: "resource" } },
      { type: "ADD_DEPENDENCY", stepId: "absent", dep },
      { type: "MARK_STEP_REVIEWED", stepId: "absent" },
    ] as Action[]) {
      expect(reduce(s, action), action.type).toBe(s);
    }
  });

  it("a removal or rename of a dependency the step does not hold returns the same object", () => {
    const s = dispatch(initialState, { type: "SET_RAW_TEXT", text: DOC }, { type: "SUBMIT_IMPORT" });
    expect(reduce(s, { type: "REMOVE_DEPENDENCY", stepId: "step-1", dep: { name: "gate", kind: "resource" } })).toBe(s);
    expect(
      reduce(s, { type: "RENAME_DEPENDENCY", stepId: "step-1", oldName: "gate", newDep: { name: "x", kind: "resource" } })
    ).toBe(s);
  });
});

describe("W5 (P3-2): Accept confirms an open proposal and nothing else", () => {
  it("the review sequence: Accept of a name that was never proposed changes nothing, and the run completes", () => {
    const s = dispatch(initialState, { type: "SET_RAW_TEXT", text: "## Deploy" }, { type: "SUBMIT_IMPORT" });
    expect(reduce(s, { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: " ", kind: "resource" } })).toBe(s);
    const run = dispatch(
      s,
      { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: " ", kind: "resource" } },
      { type: "MARK_STEP_REVIEWED", stepId: "step-1" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(run).steps[0]?.requiredDependencies).toEqual([]);
    expect(lastRun(run).trace.outcome).toBe("completed");
  });

  it("Accept needs the name and the kind of a proposal on that step, and an open one", () => {
    const doc = lines("## One", "Required: `gate` (resource)", "## Two");
    const s = dispatch(initialState, { type: "SET_RAW_TEXT", text: doc }, { type: "SUBMIT_IMPORT" });
    expect(reduce(s, { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "gate", kind: "assumption" } })).toBe(s);
    expect(reduce(s, { type: "ACCEPT_DEPENDENCY", stepId: "step-3", dep: { name: "gate", kind: "resource" } })).toBe(s);
    const accepted = reduce(s, { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "gate", kind: "resource" } });
    expect(accepted.reviewedSteps[0]?.confirmed).toEqual([{ name: "gate", kind: "resource" }]);
    // Confirmed already: not open, so a second Accept changes nothing.
    expect(reduce(accepted, { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "gate", kind: "resource" } })).toBe(
      accepted
    );
    // Discarded: not open either.
    const discarded = reduce(accepted, {
      type: "REMOVE_DEPENDENCY",
      stepId: "step-1",
      dep: { name: "gate", kind: "resource" },
    });
    expect(
      reduce(discarded, { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "gate", kind: "resource" } })
    ).toBe(discarded);
  });

  it("ADD_DEPENDENCY is the way to add a name by hand, and refuses an empty trimmed name", () => {
    const s = dispatch(initialState, { type: "SET_RAW_TEXT", text: "## Deploy" }, { type: "SUBMIT_IMPORT" });
    expect(reduce(s, { type: "ADD_DEPENDENCY", stepId: "step-1", dep: { name: " \t", kind: "resource" } })).toBe(s);
    const added = reduce(s, { type: "ADD_DEPENDENCY", stepId: "step-1", dep: { name: " gate ", kind: "resource" } });
    expect(added.reviewedSteps[0]?.confirmed).toEqual([{ name: "gate", kind: "resource" }]);
    expect(reduce(added, { type: "ADD_DEPENDENCY", stepId: "step-1", dep: { name: "gate", kind: "resource" } })).toBe(added);
  });
});

describe("W6 (P3-3): a list item with an empty title is not a step", () => {
  for (const marker of ["-  ", "1)  "]) {
    it(`${JSON.stringify(marker)} on line 1: line 2 gets the before the first step note, and Deploy is the only step`, () => {
      const doc = lines(marker, "Required: `gate` (resource)", "## Deploy");
      const s = dispatch(initialState, { type: "SET_RAW_TEXT", text: doc }, { type: "SUBMIT_IMPORT" });
      expect(s.reviewedSteps.map((rs) => rs.parsed.title)).toEqual(["Deploy"]);
      expect(notesOf(s)).toEqual([{ line: 2, reason: "before-first-step", stepId: null, openedAt: null }]);
      const run = dispatch(s, ...RUN);
      expect(lastRun(run).steps.every((st) => st.title.trim().length > 0)).toBe(true);
    });
  }
});
