// thirdReview.test.ts: reducer, selector, extractor and fence level regression tests for
// the third outside review of 2026-12-02 (S1 to S11). Each test names its item and fails
// on the code as it was at 609ce79. The rendered side is in thirdReview.test.tsx.
// No DOM, no React.

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { parseRunbook } from "@graveyard-drill/engine";
import { initialState, reduce } from "../src/session/reducer.js";
import { selectCurrentScenario, selectDependencyNames } from "../src/session/selectors.js";
import {
  extractDependencies,
  findMalformedRequiredLines,
  findMarkedRequiredLines,
} from "../src/extractor/dependencyExtractor.js";
import { fencedLineFlags, unclosedFenceLine } from "../src/fences.js";
import { getToggle, mapFromNames, pruneToNames } from "../src/session/toggles.js";
import { cacheFlushRaw, CACHE_FLUSH_SCENARIO } from "../src/fixtures.js";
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

function missing(state: SessionState): string[] {
  return (lastRun(state).trace.blockedAt?.missingDependencies ?? []).map((d) => d.name);
}

describe("S1: ticks belong to confirmed dependencies only", () => {
  const A_ONLY = lines("## One", "Required: `A` (resource)", "");
  const A_AND_B = lines("## One", "Required: `A` (resource), `B` (resource)", "");

  it("the review sequence: A accepted and ticked, then a document with A and B, only B accepted, then A accepted", () => {
    // Revision 1: accept A, tick it, run.
    let s = dispatch(
      review(A_ONLY),
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_RESOURCE", name: "A" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(s).trace.outcome).toBe("completed");

    // Revision 2 declares A and B. Accept only B, mark reviewed, run.
    s = dispatch(
      s,
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: A_AND_B },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "B", kind: "resource" } },
      { type: "MARK_STEP_REVIEWED", stepId: "step-1" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(s).trace.outcome).toBe("blocked");
    expect(missing(s)).toEqual(["B"]);
    // The stored scenario must not list A, which was never confirmed in this revision.
    expect(lastRun(s).scenario.availableResources).toEqual([]);
    expect(getToggle(s.scenarioResources, "A")).toBe(false);

    // Accept A afterwards, tick only B: the run must block on A.
    s = dispatch(
      s,
      { type: "RETURN_TO_REVIEW" },
      { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "A", kind: "resource" } },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_RESOURCE", name: "B" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(s).trace.outcome).toBe("blocked");
    expect(missing(s)).toEqual(["A"]);
    expect(lastRun(s).scenario.availableResources).toEqual(["B"]);
  });

  it("a requirement first accepted after a run starts unchecked, and REPLAY waits for the scenario screen", () => {
    const s0 = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: A_AND_B },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "B", kind: "resource" } },
      { type: "MARK_STEP_REVIEWED", stepId: "step-1" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_RESOURCE", name: "A" },
      { type: "TOGGLE_RESOURCE", name: "B" },
      { type: "RUN_REHEARSAL" }
    );
    // A was ticked while it was only an open proposal. It is not confirmed, so the run
    // dropped it and the stored scenario lists B only.
    expect(lastRun(s0).trace.outcome).toBe("completed");
    expect(lastRun(s0).scenario.availableResources).toEqual(["B"]);
    // Changed in T-W27 (V2): the dependency actions work only on the review stage and
    // REPLAY only on a result stage, so A is accepted after going back to review. REPLAY
    // is refused there (no run is recorded), and the user starts the scenario again.
    const accepted = dispatch(
      s0,
      { type: "RETURN_TO_REVIEW" },
      { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "A", kind: "resource" } }
    );
    expect(reduce(accepted, { type: "REPLAY" })).toBe(accepted);
    const s1 = dispatch(accepted, { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
    expect(s1.history).toHaveLength(2);
    expect(lastRun(s1).trace.outcome).toBe("blocked");
    expect(missing(s1)).toEqual(["A"]);
  });

  it("a name accepted again after an edit keeps its tick", () => {
    const s = dispatch(
      review(A_ONLY),
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_RESOURCE", name: "A" },
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: A_ONLY + "One more line.\n" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    expect(getToggle(s.scenarioResources, "A")).toBe(true);
    expect(selectCurrentScenario(s).availableResources).toEqual(["A"]);
  });

  it("selectCurrentScenario lists a ticked name only when it is confirmed", () => {
    const s = {
      ...review(A_ONLY),
      scenarioResources: { A: true, ghost: true },
      scenarioAssumptions: { A: true },
    };
    expect(selectCurrentScenario(s)).toEqual({
      name: "unnamed scenario",
      availableResources: ["A"],
      confirmedAssumptions: [],
    });
  });
});

describe("S2: the sample scenario belongs to the fixture text", () => {
  const OTHER = lines("## Different on-call runbook", "Required: `replica-host-reachable` (resource)", "");

  it("a fixture loaded and then replaced is not seeded: the run blocks", () => {
    const s = dispatch(
      initialState,
      { type: "LOAD_FIXTURE", fixtureId: "db-failover-drill" },
      { type: "SET_RAW_TEXT", text: OTHER },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(s).trace.outcome).toBe("blocked");
    expect(missing(s)).toEqual(["replica-host-reachable"]);
    expect(s.scenarioName).toBe("unnamed scenario");
    expect(s.seededRevisionIds ?? []).toEqual([]);
  });

  it("the unchanged fixture is seeded once: a removed tick is not put back", () => {
    let s = dispatch(
      initialState,
      { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    expect(getToggle(s.scenarioResources, "cache-host-reachable")).toBe(true);
    s = dispatch(
      s,
      { type: "TOGGLE_RESOURCE", name: "cache-host-reachable" },
      { type: "RETURN_TO_REVIEW" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    expect(getToggle(s.scenarioResources, "cache-host-reachable")).toBe(false);
    expect(s.seededRevisionIds).toHaveLength(1);
  });

  it("a fixture text with one more character is not a fixture", () => {
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw.replace(/\r\n?/g, "\n") + "\n" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    expect(selectCurrentScenario(s).availableResources).toEqual([]);
    expect(s.scenarioName).toBe("unnamed scenario");
  });

  it("the README walk: blocked at step three, then blocked again on the new name with the earlier ticks kept", () => {
    let s = dispatch(
      initialState,
      { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(s).trace.outcome).toBe("blocked");
    expect(missing(s)).toEqual(["cache-flush-permission"]);
    expect(lastRun(s).scenario.availableResources).toEqual(CACHE_FLUSH_SCENARIO.availableResources);
    expect(lastRun(s).scenario.confirmedAssumptions).toEqual(CACHE_FLUSH_SCENARIO.confirmedAssumptions);

    const edited = cacheFlushRaw
      .replace(/\r\n?/g, "\n")
      .replace("`cache-flush-permission` (resource)", "`flush-approval` (resource)");
    expect(edited).not.toBe(cacheFlushRaw.replace(/\r\n?/g, "\n"));
    s = dispatch(
      s,
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: edited },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(s).trace.outcome).toBe("blocked");
    expect(missing(s)).toEqual(["flush-approval"]);
    expect(lastRun(s).scenario.availableResources).toEqual(CACHE_FLUSH_SCENARIO.availableResources);
    expect(lastRun(s).scenario.confirmedAssumptions).toEqual(CACHE_FLUSH_SCENARIO.confirmedAssumptions);
  });

  it("the db-failover walk still completes", () => {
    const s = dispatch(
      initialState,
      { type: "LOAD_FIXTURE", fixtureId: "db-failover-drill" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(s).trace.outcome).toBe("completed");
  });
});

describe("S3: dependency names are trimmed where they enter", () => {
  const SPACED = lines("## Open", "Required: `gate` (resource), `gate ` (resource)", "");

  it("the extractor trims the name and two items with the same trimmed name are one proposal", () => {
    expect(extractDependencies(firstStep(SPACED))).toEqual([{ name: "gate", kind: "resource", sourceLine: 2 }]);
    expect(extractDependencies(firstStep("## S\nRequired: `  a b  ` (assumption)\n"))).toEqual([
      { name: "a b", kind: "assumption", sourceLine: 2 },
    ]);
  });

  it("a name that is empty after trimming makes the line malformed", () => {
    const step = firstStep(lines("## S", "Required: `   ` (resource)", ""));
    expect(extractDependencies(step)).toEqual([]);
    expect(findMalformedRequiredLines(step)).toEqual([2]);
  });

  it("the review sequence: one confirmed row, and an untouched rename changes nothing", () => {
    const s = review(SPACED);
    expect(s.reviewedSteps[0]?.confirmed).toEqual([{ name: "gate", kind: "resource" }]);
    const same = reduce(s, {
      type: "RENAME_DEPENDENCY",
      stepId: "step-1",
      oldName: "gate",
      newDep: { name: "gate ", kind: "resource" },
    });
    expect(same).toBe(s);
    const exact = reduce(s, {
      type: "RENAME_DEPENDENCY",
      stepId: "step-1",
      oldName: "gate",
      newDep: { name: "gate", kind: "resource" },
    });
    expect(exact).toBe(s);
    // Ticking nothing still blocks on gate.
    const run = dispatch(s, { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
    expect(lastRun(run).trace.outcome).toBe("blocked");
    expect(missing(run)).toEqual(["gate"]);
  });

  it("a rename or an add to an empty name changes nothing, and a padded name is stored trimmed", () => {
    const s = review(SPACED);
    expect(
      reduce(s, { type: "RENAME_DEPENDENCY", stepId: "step-1", oldName: "gate", newDep: { name: "  ", kind: "resource" } })
    ).toBe(s);
    expect(reduce(s, { type: "ADD_DEPENDENCY", stepId: "step-1", dep: { name: " ", kind: "resource" } })).toBe(s);
    const added = reduce(s, { type: "ADD_DEPENDENCY", stepId: "step-1", dep: { name: " new ", kind: "assumption" } });
    expect(added.reviewedSteps[0]?.confirmed).toEqual([
      { name: "gate", kind: "resource" },
      { name: "new", kind: "assumption" },
    ]);
  });

  it("two identical declarations on different lines stay two proposals, one per line", () => {
    const step = firstStep(lines("## S", "Required: `A` (resource)", "text", "Required: `A ` (resource)", ""));
    expect(extractDependencies(step).map((p) => p.sourceLine)).toEqual([2, 4]);
  });
});

describe("S4: a closing fence line may be followed by spaces and tabs only", () => {
  const NBSP_DOC = lines("## Open", "~~~example", "~~~\u00A0", "~~~", "Required: `gate` (resource)");

  it("the review document: a no-break space after three tildes is not a closer", () => {
    expect(fencedLineFlags(NBSP_DOC.split("\n"))).toEqual([false, true, true, true, false]);
    expect(unclosedFenceLine(NBSP_DOC.split("\n"))).toBeNull();
  });

  it("the Required line after the real closer is read and the run blocks on gate", () => {
    expect(extractDependencies(firstStep(NBSP_DOC))).toEqual([{ name: "gate", kind: "resource", sourceLine: 5 }]);
    const run = dispatch(review(NBSP_DOC), { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
    expect(lastRun(run).trace.outcome).toBe("blocked");
    expect(missing(run)).toEqual(["gate"]);
  });

  it("property: any trailing text with a character that is not a space or a tab leaves the fence open", () => {
    const NOT_PADDING = ["\u00A0", "\f", "\v", "\u2003", "\u3000", "\uFEFF", "x", "."];
    const PADDING = [" ", "\t"];
    const arbTrail = fc
      .tuple(
        fc.array(fc.constantFrom(...PADDING), { maxLength: 3 }),
        fc.constantFrom(...NOT_PADDING),
        fc.array(fc.constantFrom(...PADDING, ...NOT_PADDING), { maxLength: 3 })
      )
      .map(([a, bad, b]) => a.join("") + bad + b.join(""));
    fc.assert(
      fc.property(fc.constantFrom("~", "`"), fc.integer({ min: 3, max: 5 }), arbTrail, (char, n, trail) => {
        const fence = char.repeat(n);
        const doc = ["## First", fence + "example", fence + trail, "## Hidden"];
        expect(fencedLineFlags(doc)).toEqual([false, true, true, true]);
        expect(unclosedFenceLine(doc)).toBe(2);
      }),
      { numRuns: 200 }
    );
  });

  it("property: spaces and tabs only still close the fence", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("~", "`"),
        fc.integer({ min: 3, max: 5 }),
        fc.array(fc.constantFrom(" ", "\t"), { maxLength: 6 }),
        (char, n, trail) => {
          const fence = char.repeat(n);
          const doc = ["## First", fence + "example", fence + trail.join(""), "## Second"];
          expect(fencedLineFlags(doc)).toEqual([false, true, true, false]);
          expect(unclosedFenceLine(doc)).toBeNull();
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe("S5: a fence that opens after a top level list marker", () => {
  const PREPARE = lines(
    "## Prepare",
    "- ~~~text",
    "  example",
    "  ~~~",
    "## Release",
    "Required: `gate` (resource)",
    ""
  );

  it("both scanners agree: the list item and Release are steps", () => {
    expect(parseRunbook(PREPARE).steps.map((s) => s.title)).toEqual(["Prepare", "~~~text", "Release"]);
    expect(fencedLineFlags(PREPARE.split("\n"))).toEqual([false, true, true, true, false, false, false]);
  });

  it("a Required line inside such a block proposes nothing", () => {
    const doc = lines("## S", "- ~~~text", "  Required: `inside` (resource)", "  ~~~", "");
    const steps = parseRunbook(doc).steps;
    expect(steps.map((st) => st.title)).toEqual(["S", "~~~text"]);
    for (const st of steps) expect(extractDependencies(st)).toEqual([]);
  });

  it("the run blocks on gate in Release", () => {
    const s = review(PREPARE);
    expect(s.reviewedSteps.map((rs) => rs.parsed.title)).toEqual(["Prepare", "~~~text", "Release"]);
    const run = dispatch(s, { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
    expect(lastRun(run).trace.outcome).toBe("blocked");
    expect(missing(run)).toEqual(["gate"]);
    const blocked = lastRun(run).trace.blockedAt;
    expect(blocked?.stepId).toBe("step-5");
  });

  // Changed in T-W26 (U2): a line left of the content column ends a list item fence, so
  // the lines after the opener are indented to the content column here.
  it("the closer may be indented by the marker width plus three spaces, not more", () => {
    expect(fencedLineFlags(["- ~~~", "  x", " ".repeat(5) + "~~~", "  y"])).toEqual([true, true, true, false]);
    expect(fencedLineFlags(["- ~~~", "  x", " ".repeat(6) + "~~~", "  y"])).toEqual([true, true, true, true]);
  });
});

describe("S6: a fence still open at the last line is reported", () => {
  it("returns the line that opened it, or null", () => {
    expect(unclosedFenceLine(["## a", "```text", "x"])).toBe(2);
    expect(unclosedFenceLine(["## a", "```text", "x", "```"])).toBeNull();
    // Changed in T-W26 (U2): the line inside is indented, because "x" at the left edge
    // now ends the list item and its fence.
    expect(unclosedFenceLine(["- ~~~", "  x"])).toBe(1);
    expect(unclosedFenceLine(["~~~", "a", "~~~", "b", "```", "c"])).toBe(5);
    expect(unclosedFenceLine([])).toBeNull();
  });
});

describe("S7: any horizontal white space separates the parts of a Required line", () => {
  const SEPARATORS = ["\u00A0", "\u1680", "\u2000", "\u2003", "\u200A", "\u202F", "\u205F", "\u3000", "\t", " "];

  it("a no-break space after the colon blocks on gate when unchecked, with no malformed note", () => {
    const doc = lines("## Open", "Required:\u00A0`gate` (resource)", "");
    const step = firstStep(doc);
    expect(extractDependencies(step)).toEqual([{ name: "gate", kind: "resource", sourceLine: 2 }]);
    expect(findMalformedRequiredLines(step)).toEqual([]);
    const run = dispatch(review(doc), { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
    expect(lastRun(run).trace.outcome).toBe("blocked");
    expect(missing(run)).toEqual(["gate"]);
  });

  it("a no-break space between the closing backtick and the bracket works too", () => {
    const doc = lines("## Open", "Required: `gate`\u00A0(resource)", "");
    expect(extractDependencies(firstStep(doc)).map((p) => p.name)).toEqual(["gate"]);
  });

  it("property: every separator works after the colon, before the bracket, around commas and at the end", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...SEPARATORS),
        fc.constantFrom(...SEPARATORS),
        fc.constantFrom(...SEPARATORS),
        fc.constantFrom(...SEPARATORS),
        (a, b, c, d) => {
          const line = `Required:${a}\`one\`${b}(resource)${c},${d}\`two\`${b}(assumption)${a}`;
          const step = firstStep(lines("## S", line, ""));
          expect(extractDependencies(step).map((p) => `${p.kind}:${p.name}`)).toEqual([
            "resource:one",
            "assumption:two",
          ]);
          expect(findMalformedRequiredLines(step)).toEqual([]);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("the colon still needs a separator, and prose after the declaration is still malformed", () => {
    for (const line of ["Required:`gate` (resource)", "Required: `gate` (resource) and more"]) {
      const step = firstStep(lines("## S", line));
      expect(extractDependencies(step), line).toEqual([]);
      expect(findMalformedRequiredLines(step), line).toEqual([2]);
    }
  });

  it("fence padding stays strict: a no-break space after a closer does not close", () => {
    expect(fencedLineFlags(["```", "x", "```\u00A0"])).toEqual([true, true, true]);
    expect(unclosedFenceLine(["```", "x", "```\u00A0"])).toBe(1);
  });
});

describe("S8: indented and marked Required lines", () => {
  it("a Required line under a list item step is read when it is indented with spaces or a tab", () => {
    for (const indent of ["  ", "    ", "\t"]) {
      const doc = lines("- Deploy", `${indent}Required: \`x\` (resource)`, "");
      const step = firstStep(doc);
      expect(extractDependencies(step), JSON.stringify(indent)).toEqual([
        { name: "x", kind: "resource", sourceLine: 2 },
      ]);
    }
    const run = dispatch(review(lines("- Deploy", "  Required: `x` (resource)", "")), { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
    expect(missing(run)).toEqual(["x"]);
  });

  it("Required: after a list marker or a quote marker is not a declaration and is reported", () => {
    const quote = firstStep(lines("## S", "> Required: `x` (resource)", ""));
    expect(extractDependencies(quote)).toEqual([]);
    expect(findMarkedRequiredLines(quote)).toEqual([2]);
    expect(findMalformedRequiredLines(quote)).toEqual([]);

    const bullet = firstStep(lines("## S", "  - Required: `x` (resource)", "  1. Required: `y` (resource)", ""));
    expect(extractDependencies(bullet)).toEqual([]);
    expect(findMarkedRequiredLines(bullet)).toEqual([2, 3]);

    const nested = firstStep(lines("## S", "> - Required: `x` (resource)", ""));
    expect(findMarkedRequiredLines(nested)).toEqual([2]);
  });

  it("a marked line inside a fence is code and is not reported", () => {
    const step = firstStep(lines("## S", "```", "> Required: `x` (resource)", "```", ""));
    expect(findMarkedRequiredLines(step)).toEqual([]);
  });
});

describe("S9: a Required line inside a multi-line code span still counts (deliberate)", () => {
  it("proposes the declaration inside the span and the real one after it", () => {
    const doc = lines("## Open", "Example: ``sample", "Required: `old-cache` (resource)", "end``.", "Required: `gate` (resource)", "");
    const names = extractDependencies(firstStep(doc)).map((p) => `${p.name}@${String(p.sourceLine)}`);
    expect(names).toEqual(["old-cache@3", "gate@5"]);
  });
});

describe("S11: a toggle map is built and pruned in one pass", () => {
  const NAMES = Array.from({ length: 4000 }, (_, i) => `n${String(i).padStart(4, "0")}`);

  it("mapFromNames keeps the value of every name and defaults the rest to false", () => {
    const source = { n0000: true, n3999: true, n1234: false, __proto__x: true };
    const map = mapFromNames(source, [...NAMES, "__proto__"]);
    expect(Object.keys(map)).toHaveLength(4001);
    expect(getToggle(map, "n0000")).toBe(true);
    expect(getToggle(map, "n3999")).toBe(true);
    expect(getToggle(map, "n1234")).toBe(false);
    expect(getToggle(map, "__proto__x")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(map, "__proto__")).toBe(true);
    expect(getToggle(map, "__proto__")).toBe(false);
  });

  it("pruneToNames keeps only the listed names, own property handling included", () => {
    const names = [...NAMES, "__proto__"];
    let map = mapFromNames({ n0007: true, __proto__: true } as Record<string, boolean>, names);
    map = Object.defineProperty({ ...map }, "__proto__", { value: true, enumerable: true, writable: true, configurable: true });
    const pruned = pruneToNames(map, ["n0007", "__proto__", "absent"]);
    expect(Object.keys(pruned).sort()).toEqual(["__proto__", "n0007"]);
    expect(getToggle(pruned, "n0007")).toBe(true);
    expect(getToggle(pruned, "__proto__")).toBe(true);
  });

  it("a step with 4000 resource names imports, accepts, advances and runs with the right ticks", () => {
    const doc = lines("## Big", ...NAMES.map((n) => `Required: \`${n}\` (resource)`), "");
    let s = dispatch(review(doc), { type: "ADVANCE_TO_SCENARIO" });
    expect(selectDependencyNames(s).resources).toHaveLength(4000);
    expect(Object.keys(s.scenarioResources)).toHaveLength(4000);
    s = dispatch(s, { type: "TOGGLE_RESOURCE", name: "n0042" }, { type: "RUN_REHEARSAL" });
    expect(lastRun(s).scenario.availableResources).toEqual(["n0042"]);
    const absent = missing(s);
    expect(absent).toHaveLength(3999);
    expect(absent[0]).toBe("n0000");
    expect(absent).not.toContain("n0042");
  });
});
