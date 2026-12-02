// secondReview.test.ts: reducer, selector and extractor level regression tests for the
// second outside review of 2026-12-02 (R1, R2, R3, R5, R7, R11). Each test names the
// item. The rendered side is in secondReview.test.tsx. No DOM, no React.

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { parseRunbook } from "@graveyard-drill/engine";
import { initialState, reduce } from "../src/session/reducer.js";
import {
  selectConfirmedLine,
  selectCurrentScenario,
  selectDependencyNames,
} from "../src/session/selectors.js";
import { extractDependencies, findMalformedRequiredLines } from "../src/extractor/dependencyExtractor.js";
import { fencedLineFlags } from "../src/fences.js";
import { cacheFlushRaw, dbFailoverRaw } from "../src/fixtures.js";
import { getToggle } from "../src/session/toggles.js";
import type { Action, SessionState } from "../src/session/types.js";

function dispatch(state: SessionState, ...actions: Action[]): SessionState {
  return actions.reduce(reduce, state);
}

function lines(...parts: string[]): string {
  return parts.join("\n");
}

function review(text: string): SessionState {
  return dispatch(
    initialState,
    { type: "SET_RAW_TEXT", text },
    { type: "SUBMIT_IMPORT" },
    { type: "ACCEPT_ALL_PROPOSALS" }
  );
}

function firstStep(text: string): ReturnType<typeof parseRunbook>["steps"][number] {
  const step = parseRunbook(text).steps[0];
  if (step === undefined) throw new Error("test setup: no step");
  return step;
}

function lastRun(state: SessionState): NonNullable<SessionState["history"][number]> {
  const entry = state.history[state.history.length - 1];
  if (entry === undefined) throw new Error("test setup: no run");
  return entry;
}

describe("R1: a code span line is not a fence opener", () => {
  const DOC = lines("## Open", "```quiet mode```", "Required: `gate` (resource)", "");

  it("the fence helper does not flag the code span line or the lines after it", () => {
    expect(fencedLineFlags(DOC.split("\n"))).toEqual([false, false, false, false]);
  });

  it("the fence helper still opens on a clean info string and on a tilde line with backticks", () => {
    expect(fencedLineFlags(["```quiet mode", "x", "```", "y"])).toEqual([true, true, true, false]);
    expect(fencedLineFlags(["~~~ `info`", "x", "~~~", "y"])).toEqual([true, true, true, false]);
  });

  it("the extractor still proposes the Required line after the code span", () => {
    expect(extractDependencies(firstStep(DOC))).toEqual([
      { name: "gate", kind: "resource", sourceLine: 3 },
    ]);
  });

  it("the run blocks on gate", () => {
    const run = dispatch(review(DOC), { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
    const entry = lastRun(run);
    expect(entry.trace.outcome).toBe("blocked");
    expect(entry.trace.blockedAt?.missingDependencies).toEqual([{ name: "gate", kind: "resource" }]);
  });

  it("property: a generated code span line never hides the Required line after it", () => {
    const word = fc.stringMatching(/^[a-z]{1,8}$/);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 3, max: 6 }), word, fc.integer({ min: 3, max: 6 }), (pad, open, text, close) => {
        const span = " ".repeat(pad) + "`".repeat(open) + text + "`".repeat(close);
        const doc = lines("## S", span, "Required: `gate` (resource)");
        expect(fencedLineFlags(doc.split("\n"))).toEqual([false, false, false]);
        expect(extractDependencies(firstStep(doc)).map((p) => p.name)).toEqual(["gate"]);
      }),
      { numRuns: 100 }
    );
  });
});

describe("R2: removing a row does not move a rename onto another dependency", () => {
  const ABC = lines("## S", "Required: `A` (resource), `B` (resource), `C` (resource)", "");

  it("renaming B to B after A was removed leaves B and C, and ticking B alone blocks on C", () => {
    const s = dispatch(
      review(ABC),
      { type: "REMOVE_DEPENDENCY", stepId: "step-1", dep: { name: "A", kind: "resource" } },
      { type: "RENAME_DEPENDENCY", stepId: "step-1", oldName: "B", newDep: { name: "B", kind: "resource" } }
    );
    expect(s.reviewedSteps[0]?.confirmed).toEqual([
      { name: "B", kind: "resource" },
      { name: "C", kind: "resource" },
    ]);
    expect(selectDependencyNames(s).resources).toEqual(["B", "C"]);
    const run = dispatch(s, { type: "ADVANCE_TO_SCENARIO" }, { type: "TOGGLE_RESOURCE", name: "B" }, { type: "RUN_REHEARSAL" });
    expect(lastRun(run).trace.blockedAt?.missingDependencies).toEqual([{ name: "C", kind: "resource" }]);
  });
});

describe("R3: an unaccepted proposal does not keep a tick alive", () => {
  const TWO = lines("## One", "Required: `A` (resource)", "## Two", "Required: `A` (resource)", "");

  it("A ticked, first A renamed to B and back: A starts unchecked and the run blocks", () => {
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: TWO },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "A", kind: "resource" } },
      { type: "MARK_STEP_REVIEWED", stepId: "step-1" },
      { type: "MARK_STEP_REVIEWED", stepId: "step-3" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_RESOURCE", name: "A" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(s).trace.outcome).toBe("completed");

    s = dispatch(
      s,
      { type: "RETURN_TO_REVIEW" },
      { type: "RENAME_DEPENDENCY", stepId: "step-1", oldName: "A", newDep: { name: "B", kind: "resource" } },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(selectDependencyNames(s).resources).toEqual(["B"]);
    expect(lastRun(s).trace.outcome).toBe("blocked");

    s = dispatch(
      s,
      { type: "RETURN_TO_REVIEW" },
      { type: "RENAME_DEPENDENCY", stepId: "step-1", oldName: "B", newDep: { name: "A", kind: "resource" } },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    expect(getToggle(s.scenarioResources, "A")).toBe(false);
    expect(selectCurrentScenario(s).availableResources).toEqual([]);
    s = dispatch(s, { type: "RUN_REHEARSAL" });
    expect(lastRun(s).trace.outcome).toBe("blocked");
  });
});

describe("R5: a Required declaration is validated as a whole line", () => {
  const PROSE = "Required: ignore the retired example `old-cache` (resource).";

  it("prose that mentions an item proposes nothing and is reported as malformed", () => {
    const step = firstStep(lines("## S", PROSE, ""));
    expect(extractDependencies(step)).toEqual([]);
    expect(findMalformedRequiredLines(step)).toEqual([2]);
  });

  it("accepts commas, a final full stop and extra spaces", () => {
    const step = firstStep(
      lines("## S", "Required:   `a` (resource) ,  `b` (assumption).  ", "Required: `c` (resource)", "")
    );
    expect(extractDependencies(step).map((p) => `${p.kind}:${p.name}@${String(p.sourceLine)}`)).toEqual([
      "resource:a@2",
      "assumption:b@2",
      "resource:c@3",
    ]);
    expect(findMalformedRequiredLines(step)).toEqual([]);
  });

  it("rejects trailing prose, a stray comma, a missing kind, no space and an empty list", () => {
    const bad = [
      "Required: `a` (resource) and more",
      "Required: `a` (resource),",
      "Required: `a` (resource), `b`",
      "Required:`a` (resource)",
      "Required: none",
      "Required: `a` (other)",
      "Required: `a` (resource). `b` (resource)",
    ];
    for (const line of bad) {
      const step = firstStep(lines("## S", line));
      expect(extractDependencies(step), line).toEqual([]);
      expect(findMalformedRequiredLines(step), line).toEqual([2]);
    }
  });

  it("does not report a Required line inside a fence", () => {
    const step = firstStep(lines("## S", "```", "Required: nonsense", "```"));
    expect(findMalformedRequiredLines(step)).toEqual([]);
  });

  // Changed in T-W25 (S8): an indented Required line is a declaration (it is how a
  // Required line is written under a list item), so an invalid indented one is reported.
  it("reads an indented Required line as a declaration, and reports an invalid indented one", () => {
    const ok = firstStep(lines("## S", "  Required: `indented` (resource)"));
    expect(extractDependencies(ok).map((p) => p.name)).toEqual(["indented"]);
    expect(findMalformedRequiredLines(ok)).toEqual([]);
    const bad = firstStep(lines("## S", "  Required: indented"));
    expect(extractDependencies(bad)).toEqual([]);
    expect(findMalformedRequiredLines(bad)).toEqual([2]);
  });

  it("the ten Required lines of the two fixtures give the same proposals as before", () => {
    const proposals = (text: string): string[] =>
      parseRunbook(text).steps.flatMap((s) => extractDependencies(s).map((p) => `${p.kind}:${p.name}`));
    expect(proposals(cacheFlushRaw)).toEqual([
      "resource:cache-host-reachable",
      "resource:app-read-only-mode",
      "assumption:ops-team-notified",
      "resource:cache-flush-permission",
      "resource:cache-host-reachable",
      "resource:cache-flush-permission",
    ]);
    expect(proposals(dbFailoverRaw)).toEqual([
      "resource:primary-host-unresponsive",
      "resource:replica-host-reachable",
      "resource:replication-lag-below-threshold",
      "assumption:ops-team-paged",
      "resource:replica-host-reachable",
      "assumption:maintenance-window-active",
      "resource:replica-host-reachable",
      "resource:replica-host-reachable",
    ]);
    for (const text of [cacheFlushRaw, dbFailoverRaw]) {
      for (const step of parseRunbook(text).steps) {
        expect(findMalformedRequiredLines(step)).toEqual([]);
      }
    }
  });
});

describe("R7: Accept carries the line of the row that was clicked", () => {
  const TWICE = lines("## S", "Required: `A` (resource)", "Some text.", "Required: `A` (resource)", "");

  it("Accept with the later line shows the later line", () => {
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: TWICE },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "A", kind: "resource" }, sourceLine: 4 }
    );
    const rs = s.reviewedSteps[0];
    if (rs === undefined) throw new Error("test setup");
    expect(selectConfirmedLine(rs, { name: "A", kind: "resource" })).toBe(4);
  });

  it("Accept without a line, and Accept all, keep the first line", () => {
    const one = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: TWICE },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "A", kind: "resource" } }
    );
    const all = review(TWICE);
    for (const s of [one, all]) {
      const rs = s.reviewedSteps[0];
      if (rs === undefined) throw new Error("test setup");
      expect(selectConfirmedLine(rs, { name: "A", kind: "resource" })).toBe(2);
    }
  });
});

describe("R11: names such as __proto__ work as toggle keys", () => {
  const NAMES = ["__proto__", "constructor", "toString"];

  for (const name of NAMES) {
    it(`${name}: one click ticks it and it survives the removal of another resource`, () => {
      // Changed in T-W26 (U7): a toggle changes something only on the scenario stage, so
      // the test opens the scenario screen before each click.
      const doc = lines("## S", `Required: \`${name}\` (resource), \`other\` (resource)`, "");
      let s = dispatch(review(doc), { type: "ADVANCE_TO_SCENARIO" }, { type: "TOGGLE_RESOURCE", name });
      expect(getToggle(s.scenarioResources, name)).toBe(true);
      expect(selectCurrentScenario(s).availableResources).toEqual([name]);

      // Changed in T-W27 (V2): the dependency actions work only on the review stage, so the
      // user goes back to review before removing a requirement.
      s = dispatch(
        s,
        { type: "RETURN_TO_REVIEW" },
        { type: "REMOVE_DEPENDENCY", stepId: "step-1", dep: { name: "other", kind: "resource" } }
      );
      expect(getToggle(s.scenarioResources, name)).toBe(true);
      expect(selectCurrentScenario(s).availableResources).toEqual([name]);

      s = dispatch(s, { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
      expect(lastRun(s).trace.outcome).toBe("completed");

      // A second click on the scenario screen unticks it.
      s = dispatch(s, { type: "RETURN_TO_REVIEW" }, { type: "ADVANCE_TO_SCENARIO" }, { type: "TOGGLE_RESOURCE", name });
      expect(getToggle(s.scenarioResources, name)).toBe(false);
    });
  }

  it("an untouched name reads as unchecked, not as the inherited value", () => {
    expect(getToggle({}, "__proto__")).toBe(false);
    expect(getToggle({}, "constructor")).toBe(false);
    expect(getToggle({}, "toString")).toBe(false);
  });
});
