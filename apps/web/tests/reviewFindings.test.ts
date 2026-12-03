// reviewFindings.test.ts: reducer and selector level regression tests for the outside
// review of 2026-12-02 (findings F1 to F6, F13, F14, F16). Each test fails on the code
// as it was at d9101ea. The rendered side of F1 and F2 is in reviewFindings.test.tsx.
// No DOM, no React.

import { describe, it, expect } from "vitest";
import { parseRunbook } from "@graveyard-drill/engine";
import { initialState, reduce } from "../src/session/reducer.js";
import {
  selectConfirmedLine,
  selectCurrentScenario,
  selectDependencyNames,
  selectLanternTarget,
  selectOpenProposals,
  selectRevisionBar,
  selectRunbookTitle,
} from "../src/session/selectors.js";
import { extractDependencies } from "../src/extractor/dependencyExtractor.js";
import { reportFileName } from "../src/report.js";
import type { Action, SessionState } from "../src/session/types.js";

function dispatch(state: SessionState, ...actions: Action[]): SessionState {
  return actions.reduce(reduce, state);
}

function lines(...parts: string[]): string {
  return parts.join("\n");
}

// A resource and an assumption with the same name on one step.
const GATE_DOC = lines(
  "# Gate",
  "",
  "## Open the gate",
  "Required: `gate` (resource), `gate` (assumption)",
  ""
);

const SINGLE_DOC = lines("# Single", "", "## Use the thing", "Required: `A` (resource)", "");

function review(text: string): SessionState {
  return dispatch(
    initialState,
    { type: "SET_RAW_TEXT", text },
    { type: "SUBMIT_IMPORT" },
    { type: "ACCEPT_ALL_PROPOSALS" }
  );
}

function onlyStep(state: SessionState): SessionState["reviewedSteps"][number] {
  const rs = state.reviewedSteps[0];
  if (rs === undefined) throw new Error("test setup: no step");
  return rs;
}

describe("F1: a dependency is identified by name and kind", () => {
  it("renaming the resource leaves the assumption with the same name alone", () => {
    const s = dispatch(review(GATE_DOC), {
      type: "RENAME_DEPENDENCY",
      stepId: "step-3",
      oldName: "gate",
      newDep: { name: "newgate", kind: "resource" },
    });
    expect(onlyStep(s).confirmed).toEqual([
      { name: "newgate", kind: "resource" },
      { name: "gate", kind: "assumption" },
    ]);
  });

  it("the scenario shows one box per kind, and ticking only the resource still blocks on the assumption", () => {
    const renamed = dispatch(review(GATE_DOC), {
      type: "RENAME_DEPENDENCY",
      stepId: "step-3",
      oldName: "gate",
      newDep: { name: "newgate", kind: "resource" },
    });
    expect(selectDependencyNames(renamed)).toEqual({
      resources: ["newgate"],
      assumptions: ["gate"],
    });
    const run = dispatch(
      renamed,
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_RESOURCE", name: "newgate" },
      { type: "RUN_REHEARSAL" }
    );
    const last = run.history[run.history.length - 1];
    expect(last?.trace.outcome).toBe("blocked");
    expect(last?.trace.blockedAt?.missingDependencies).toEqual([{ name: "gate", kind: "assumption" }]);
  });

  it("removing one kind keeps the other", () => {
    const s = dispatch(review(GATE_DOC), {
      type: "REMOVE_DEPENDENCY",
      stepId: "step-3",
      dep: { name: "gate", kind: "assumption" },
    });
    expect(onlyStep(s).confirmed).toEqual([{ name: "gate", kind: "resource" }]);
  });

  it("a rename onto a name and kind the step already has merges into one entry", () => {
    const s = dispatch(review(GATE_DOC), {
      type: "ADD_DEPENDENCY",
      stepId: "step-3",
      dep: { name: "other", kind: "resource" },
    }, {
      type: "RENAME_DEPENDENCY",
      stepId: "step-3",
      oldName: "other",
      newDep: { name: "gate", kind: "resource" },
    });
    expect(onlyStep(s).confirmed).toEqual([
      { name: "gate", kind: "resource" },
      { name: "gate", kind: "assumption" },
    ]);
  });
});

describe("F2: a removed dependency does not get an old confirmation back", () => {
  it("A confirmed and run, renamed to B and back to A: A starts unchecked and the run blocks", () => {
    let s = dispatch(
      review(SINGLE_DOC),
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_RESOURCE", name: "A" },
      { type: "RUN_REHEARSAL" }
    );
    expect(s.history[0]?.trace.outcome).toBe("completed");

    s = dispatch(
      s,
      { type: "RETURN_TO_REVIEW" },
      { type: "RENAME_DEPENDENCY", stepId: "step-3", oldName: "A", newDep: { name: "B", kind: "resource" } },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(s.history[1]?.trace.outcome).toBe("blocked");
    expect(Object.keys(s.scenarioResources)).not.toContain("A");

    s = dispatch(
      s,
      { type: "RETURN_TO_REVIEW" },
      { type: "RENAME_DEPENDENCY", stepId: "step-3", oldName: "B", newDep: { name: "A", kind: "resource" } },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    expect(s.scenarioResources["A"]).not.toBe(true);
    expect(selectCurrentScenario(s).availableResources).toEqual([]);
    s = dispatch(s, { type: "RUN_REHEARSAL" });
    expect(s.history[2]?.trace.outcome).toBe("blocked");
  });

  // Changed in T-W26 (U7): the toggles are clicked on the scenario screen.
  it("removing the only requirement drops the toggle", () => {
    // Changed in T-W27 (V2): the dependency actions work only on the review stage, so the
    // user goes back to review before removing the requirement.
    const s = dispatch(
      review(SINGLE_DOC),
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_RESOURCE", name: "A" },
      { type: "RETURN_TO_REVIEW" },
      { type: "REMOVE_DEPENDENCY", stepId: "step-3", dep: { name: "A", kind: "resource" } }
    );
    expect(Object.keys(s.scenarioResources)).toEqual([]);
  });

  it("a toggle stays while another step still requires the name", () => {
    const doc = lines("## One", "Required: `A` (resource)", "## Two", "Required: `A` (resource)");
    const s = dispatch(
      review(doc),
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_RESOURCE", name: "A" },
      { type: "RETURN_TO_REVIEW" },
      { type: "REMOVE_DEPENDENCY", stepId: "step-1", dep: { name: "A", kind: "resource" } }
    );
    expect(s.scenarioResources["A"]).toBe(true);
  });
});

describe("F4: Accept all proposed does not bring back a discarded proposal", () => {
  it("a removed proposal stays out after Accept all proposed", () => {
    const s = dispatch(
      review(GATE_DOC),
      { type: "REMOVE_DEPENDENCY", stepId: "step-3", dep: { name: "gate", kind: "assumption" } },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    expect(onlyStep(s).confirmed).toEqual([{ name: "gate", kind: "resource" }]);
    expect(selectOpenProposals(onlyStep(s))).toEqual([]);
  });

  it("a renamed proposal does not reappear under its old name", () => {
    const s = dispatch(
      review(SINGLE_DOC),
      { type: "RENAME_DEPENDENCY", stepId: "step-3", oldName: "A", newDep: { name: "B", kind: "resource" } },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    expect(onlyStep(s).confirmed).toEqual([{ name: "B", kind: "resource" }]);
  });

  it("the disposition survives a second submit of the same text", () => {
    const s = dispatch(
      review(SINGLE_DOC),
      { type: "REMOVE_DEPENDENCY", stepId: "step-3", dep: { name: "A", kind: "resource" } },
      { type: "RETURN_TO_IMPORT" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    expect(onlyStep(s).confirmed).toEqual([]);
  });
});

describe("F6: the extractor ignores fenced code blocks", () => {
  const FENCED_DOC = lines(
    "# Fenced",
    "",
    "## Step one",
    "Required: `real` (resource)",
    "",
    "```text",
    "Required: `fenced-name` (resource)",
    "```",
    ""
  );

  it("extractDependencies proposes only the line outside the fence", () => {
    const step = parseRunbook(FENCED_DOC).steps[0];
    if (step === undefined) throw new Error("test setup");
    expect(extractDependencies(step).map((p) => p.name)).toEqual(["real"]);
  });

  it("Accept all proposed does not turn a fenced line into a requirement", () => {
    const s = review(FENCED_DOC);
    expect(onlyStep(s).confirmed).toEqual([{ name: "real", kind: "resource" }]);
  });

  it("a tilde fence and an unclosed fence are ignored too", () => {
    const doc = lines("## S", "~~~", "Required: `a` (resource)", "~~~", "```", "Required: `b` (resource)");
    const step = parseRunbook(doc).steps[0];
    if (step === undefined) throw new Error("test setup");
    expect(extractDependencies(step)).toEqual([]);
  });
});

describe("F13: the source line stays on the confirmed row", () => {
  it("Accept keeps the line of the proposal", () => {
    const s0 = dispatch(initialState, { type: "SET_RAW_TEXT", text: SINGLE_DOC }, { type: "SUBMIT_IMPORT" });
    const s = dispatch(s0, {
      type: "ACCEPT_DEPENDENCY",
      stepId: "step-3",
      dep: { name: "A", kind: "resource" },
    });
    expect(selectConfirmedLine(onlyStep(s), { name: "A", kind: "resource" })).toBe(4);
  });

  it("Accept all proposed keeps the line", () => {
    const s = review(SINGLE_DOC);
    expect(selectConfirmedLine(onlyStep(s), { name: "A", kind: "resource" })).toBe(4);
  });

  it("the line moves with a rename, and a dependency added by hand has none", () => {
    const s = dispatch(
      review(SINGLE_DOC),
      { type: "RENAME_DEPENDENCY", stepId: "step-3", oldName: "A", newDep: { name: "B", kind: "resource" } },
      { type: "ADD_DEPENDENCY", stepId: "step-3", dep: { name: "C", kind: "assumption" } }
    );
    expect(selectConfirmedLine(onlyStep(s), { name: "B", kind: "resource" })).toBe(4);
    expect(selectConfirmedLine(onlyStep(s), { name: "C", kind: "assumption" })).toBeNull();
    expect(selectConfirmedLine(onlyStep(s), { name: "A", kind: "resource" })).toBeNull();
  });
});

describe("F3: a document with no step has a way back", () => {
  it("the lantern rests on the way back and the review has no steps", () => {
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: "Just some prose.\nNo headings here." },
      { type: "SUBMIT_IMPORT" }
    );
    expect(s.stage).toBe("review");
    expect(s.reviewedSteps).toHaveLength(0);
    expect(selectLanternTarget(s)).toBe("review-back");
    const back = dispatch(s, { type: "RETURN_TO_IMPORT" });
    expect(back.stage).toBe("import");
    expect(back.rawText).toBe("Just some prose.\nNo headings here.");
  });
});

describe("F5: the revision label names the viewed document", () => {
  it("opening run 1 after a later revision shows run 1's revision id", () => {
    let s = dispatch(
      review(SINGLE_DOC),
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" },
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: SINGLE_DOC + "One more line.\n" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" },
      { type: "SELECT_HISTORY_ENTRY", runNumber: 1 }
    );
    const first = s.history[0];
    const second = s.history[1];
    expect(first?.revisionId).not.toBe(second?.revisionId);
    expect(selectRevisionBar(s)).toBe(first?.revisionId);
    s = dispatch(s, { type: "SELECT_HISTORY_ENTRY", runNumber: 2 });
    expect(selectRevisionBar(s)).toBe(second?.revisionId);
  });

  it("the import screen shows no revision while the text differs from the parsed revision", () => {
    const parsed = dispatch(review(SINGLE_DOC), { type: "RETURN_TO_IMPORT" });
    expect(selectRevisionBar(parsed)).toBe(parsed.parsed?.revisionId);
    const edited = dispatch(parsed, { type: "SET_RAW_TEXT", text: SINGLE_DOC + "edit\n" });
    expect(selectRevisionBar(edited)).toBeNull();
  });
});

describe("F14: a report file name carries the run number", () => {
  // Changed in T-W26 (U7): the tick for the second run is made on the scenario screen,
  // not on the dead step screen. Changed in T-W27 (V2): the second run is made with Run
  // rehearsal on that screen, since REPLAY works only on a result stage.
  it("a blocked run and a completed run of the same scenario and revision do not share a name", () => {
    const s = dispatch(
      review(SINGLE_DOC),
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" },
      { type: "RETURN_TO_REVIEW" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_RESOURCE", name: "A" },
      { type: "RUN_REHEARSAL" }
    );
    const first = s.history[0];
    const second = s.history[1];
    if (first === undefined || second === undefined) throw new Error("test setup");
    expect(first.trace.outcome).toBe("blocked");
    expect(second.trace.outcome).toBe("completed");
    expect(first.revisionId).toBe(second.revisionId);
    expect(reportFileName(first)).not.toBe(reportFileName(second));
    expect(reportFileName(second)).toContain("run-2");
  });
});

describe("F16: the report title skips fenced blocks", () => {
  // Changed in T-W28 (W1): the title is read from the parsed text, so the text is
  // submitted first, as a user does with Review steps.
  it("a hash line inside a fence is not the title", () => {
    const text = lines("```sh", "# not the title", "```", "", "# Real Title", "", "## Step", "");
    const s = dispatch(initialState, { type: "SET_RAW_TEXT", text }, { type: "SUBMIT_IMPORT" });
    expect(selectRunbookTitle(s)).toBe("Real Title");
  });

  it("a document whose only hash line is fenced has no title", () => {
    const text = lines("```", "# nope", "```", "## Step");
    const s = dispatch(initialState, { type: "SET_RAW_TEXT", text }, { type: "SUBMIT_IMPORT" });
    expect(selectRunbookTitle(s)).toBe("Untitled runbook");
  });
});
