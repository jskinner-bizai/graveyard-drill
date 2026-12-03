// fourthReview.test.ts: reducer, extractor, fence and note level tests for the fourth
// outside review of 2026-12-02 (U1 to U7, T-W26). The rule (US-W2.2b): every Required
// line of a document is either the source line of a proposal or the line of exactly one
// note, never both. Each test fails on the code as it was at adb76d7. The rendered side
// is in fourthReview.test.tsx. No DOM, no React.

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { parseRunbook } from "@graveyard-drill/engine";
import { initialState, reduce } from "../src/session/reducer.js";
import { selectRunbookTitle } from "../src/session/selectors.js";
import { extractDependencies } from "../src/extractor/dependencyExtractor.js";
import { requiredLineNotes } from "../src/extractor/requiredLines.js";
import type { RequiredLineNote } from "../src/extractor/requiredLines.js";
import { fencedLineFlags, fenceOpenerLines, unclosedFenceLine } from "../src/fences.js";
import { getToggle } from "../src/session/toggles.js";
import { cacheFlushRaw, dbFailoverRaw } from "../src/fixtures.js";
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

function run(text: string): SessionState {
  return dispatch(review(text), { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
}

function lastRun(state: SessionState): NonNullable<SessionState["history"][number]> {
  const entry = state.history[state.history.length - 1];
  if (entry === undefined) throw new Error("test setup: no run");
  return entry;
}

function missing(state: SessionState): string[] {
  return (lastRun(state).trace.blockedAt?.missingDependencies ?? []).map((d) => d.name);
}

function notesOf(text: string): RequiredLineNote[] {
  return requiredLineNotes(text, parseRunbook(text).steps);
}

function proposalLines(text: string): number[] {
  return parseRunbook(text).steps.flatMap((s) => extractDependencies(s).map((p) => p.sourceLine));
}

// The tail shared by the three review documents of P1-1.
const TAIL = ["## Release", "Required: `gate` (resource)", "~~~text", "example", "~~~"];
const P1_1_DOCS: Record<string, string> = {
  "an unindented heading after a list item fence": lines("## Prepare", "- ~~~text", "  example", ...TAIL),
  "a tab after the list marker": lines("## Prepare", "-\t~~~text", "    example", "      ~~~", ...TAIL),
  "a fence on a continuation line": lines("## Prepare", "- Example", "    ~~~text", "    demo", "  ~~~", ...TAIL),
};

describe("U2 (P1-1): list item fences do not hide Release", () => {
  for (const [label, doc] of Object.entries(P1_1_DOCS)) {
    it(`${label}: Release is a step, gate is proposed, and the run blocks on gate`, () => {
      const s = review(doc);
      expect(s.reviewedSteps.map((rs) => rs.parsed.title)).toContain("Release");
      const release = s.reviewedSteps.find((rs) => rs.parsed.title === "Release");
      expect(release?.proposals.map((p) => p.name)).toEqual(["gate"]);
      expect(notesOf(doc)).toEqual([]);
      const r = run(doc);
      expect(lastRun(r).trace.outcome).toBe("blocked");
      expect(missing(r)).toEqual(["gate"]);
    });
  }

  it("a tab after the marker: the closer may be indented up to seven spaces, not eight", () => {
    expect(fencedLineFlags(["-\t~~~", "    x", " ".repeat(7) + "~~~", "    y"])).toEqual([true, true, true, false]);
    expect(fencedLineFlags(["-\t~~~", "    x", " ".repeat(8) + "~~~", "    y"])).toEqual([true, true, true, true]);
  });

  it("a line left of the content column ends the fence and is read normally", () => {
    expect(fencedLineFlags(["- ~~~", "  x", "Required: `gate` (resource)"])).toEqual([true, true, false]);
    expect(unclosedFenceLine(["- ~~~", "  x", "Required: `gate` (resource)"])).toBeNull();
    // A blank line does not end it.
    expect(fencedLineFlags(["- ~~~", "", "  x"])).toEqual([true, true, true]);
  });

  it("a fence opens on a continuation line, up to three columns past the content column", () => {
    expect(fencedLineFlags(["- Example", "    ~~~", "    x", "  ~~~", "y"])).toEqual([false, true, true, true, false]);
    expect(fencedLineFlags(["- Example", "      ~~~", "y"])).toEqual([false, false, false]);
  });

  it("the opener of every fenced line is named", () => {
    expect(fenceOpenerLines(["## a", "- ~~~", "  x", "  ~~~", "```", "y"])).toEqual([null, 2, 2, 2, 5, 5]);
  });
});

describe("U3 (P1-2): a heading may have up to three leading spaces", () => {
  const DOC = lines(" ## Preflight", "Required: `gate` (resource)", "## Deploy");

  it("the review document gives two steps and the run blocks on gate", () => {
    const s = review(DOC);
    expect(s.reviewedSteps.map((rs) => rs.parsed.title)).toEqual(["Preflight", "Deploy"]);
    const r = run(DOC);
    expect(lastRun(r).trace.outcome).toBe("blocked");
    expect(missing(r)).toEqual(["gate"]);
  });

  // Changed in T-W28 (W1): the title is read from the parsed text, so each text is
  // submitted first, as a user does with Review steps.
  it("the title lookup allows up to three spaces too", () => {
    const submitted = (rawText: string): SessionState =>
      reduce({ ...initialState, rawText }, { type: "SUBMIT_IMPORT" });
    expect(selectRunbookTitle(submitted(lines("   # Spaced Title", "## S")))).toBe("Spaced Title");
    expect(selectRunbookTitle(submitted(lines("    # Code", "## S")))).toBe("Untitled runbook");
  });
});

describe("U4 (P2-1): any horizontal white space before Required:", () => {
  it("a no-break space before Required: is indentation and the run blocks on gate", () => {
    const doc = lines("## Open", "\u00A0Required: `gate` (resource)");
    expect(proposalLines(doc)).toEqual([2]);
    expect(notesOf(doc)).toEqual([]);
    const r = run(doc);
    expect(lastRun(r).trace.outcome).toBe("blocked");
    expect(missing(r)).toEqual(["gate"]);
  });

  it("a hyphen and a no-break space before Required: gets the marker note", () => {
    const doc = lines("## Open", "-\u00A0Required: `gate` (resource)");
    expect(proposalLines(doc)).toEqual([]);
    const notes = notesOf(doc);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.line).toBe(2);
    expect(notes[0]?.reason).toBe("marked");
  });

  it("every space separator works as indentation", () => {
    for (const sp of ["\u00A0", "\u1680", "\u2000", "\u2007", "\u200A", "\u202F", "\u205F", "\u3000", "\t", " "]) {
      const doc = lines("## Open", `${sp}${sp}Required: \`gate\` (resource)`);
      expect(proposalLines(doc), JSON.stringify(sp)).toEqual([2]);
    }
  });
});

describe("U5 (P2-2): a marked line before the first step gets exactly one note", () => {
  it("the review document", () => {
    const doc = lines("# Release", "> Required: `gate` (resource)", "## Deploy");
    expect(proposalLines(doc)).toEqual([]);
    expect(notesOf(doc)).toEqual([{ line: 2, reason: "before-first-step", stepId: null, openedAt: null }]);
  });
});

describe("U1: every Required line is accounted for", () => {
  it("each reason, with its step or its fence", () => {
    const doc = lines(
      "required: `early` (resource)",
      "## One",
      "Required: `ok` (resource)",
      "Required: oops",
      "- note",
      "  > Required: `quoted` (resource)",
      "```",
      "Required: `fenced` (resource)",
      "```"
    );
    expect(notesOf(doc)).toEqual([
      { line: 1, reason: "before-first-step", stepId: null, openedAt: null },
      { line: 4, reason: "malformed", stepId: "step-2", openedAt: null },
      { line: 6, reason: "marked", stepId: "step-5", openedAt: null },
      { line: 8, reason: "fenced", stepId: null, openedAt: 7 },
    ]);
    expect(proposalLines(doc)).toEqual([3]);
  });

  it("with no step at all, every Required line is before the first step", () => {
    const doc = lines("Required: `gate` (resource)", "", "Required: nonsense");
    expect(parseRunbook(doc).steps).toEqual([]);
    expect(notesOf(doc).map((n) => `${String(n.line)}:${n.reason}`)).toEqual(["1:before-first-step", "3:before-first-step"]);
  });

  it("a Required line inside an unclosed fence names the line that opened it", () => {
    const doc = lines("## Open", "~~~", "Required: `gate` (resource)");
    expect(notesOf(doc)).toEqual([{ line: 3, reason: "fenced", stepId: null, openedAt: 2 }]);
  });

  it("the two fixtures give no note at all and the same proposals as before", () => {
    for (const raw of [cacheFlushRaw, dbFailoverRaw]) {
      const text = raw.replace(/\r\n?/g, "\n");
      expect(notesOf(text)).toEqual([]);
    }
    expect(proposalLines(cacheFlushRaw.replace(/\r\n?/g, "\n"))).toHaveLength(6);
    expect(proposalLines(dbFailoverRaw.replace(/\r\n?/g, "\n"))).toHaveLength(8);
  });

  // The test's own reading of a Required line, written apart from the source.
  const WS = "[ \\t\\u00A0\\u1680\\u2000-\\u200A\\u202F\\u205F\\u3000]";
  const IS_REQUIRED = new RegExp(`^${WS}*(?:>${WS}*|(?:[-*+]|[0-9]+[.)])${WS}+)*required:`, "i");

  const SPACES = [" ", "\t", "\u00A0", "\u2003", "\u202F", "\u3000"];
  const arbWord = fc.constantFrom("alpha", "beta", "gamma");
  const arbSpaces = fc.array(fc.constantFrom(...SPACES), { maxLength: 3 }).map((a) => a.join(""));
  const arbMarkerSep = fc.constantFrom(" ", "\t", " \t", "  ", "\u00A0");

  const arbHeading = fc
    .tuple(fc.integer({ min: 0, max: 4 }), fc.constantFrom("#", "##", "###"), arbWord)
    .map(([n, hashes, w]) => `${" ".repeat(n)}${hashes} ${w}`);
  const arbListItem = fc
    .tuple(fc.constantFrom("-", "*", "+", "1.", "2)"), arbMarkerSep, arbWord)
    .map(([m, sep, w]) => `${m}${sep}${w}`);
  const arbQuote = arbWord.map((w) => `> ${w}`);
  const arbFenceLine = fc
    .tuple(
      fc.constantFrom("", " ", "  ", "   ", "    ", "      ", "\t", "- ", "-\t", "1. ", "* \t"),
      fc.constantFrom("~~~", "```", "~~~~", "````"),
      fc.constantFrom("", "text", " `x`", "\u00A0")
    )
    .map(([lead, fence, info]) => `${lead}${fence}${info}`);
  const arbBlank = fc.constantFrom("", "  ", "\t");
  const arbProse = fc.constantFrom("Some prose.", "  indented prose", "    deep prose", "x");
  const arbRequired = fc
    .tuple(
      arbSpaces,
      fc.array(fc.tuple(fc.constantFrom("-", "*", "+", "1.", ">"), arbSpaces), { maxLength: 2 }),
      fc.constantFrom("Required:", "required:", "REQUIRED:"),
      fc.constantFrom(
        " `gate` (resource)",
        "\u00A0`a` (assumption), `b` (resource).",
        " `gate` (resource), `gate` (resource)",
        " nonsense",
        "`x` (resource)",
        " `y` (other)",
        ""
      )
    )
    .map(([lead, marks, word, body]) => lead + marks.map(([m, s]) => m + s).join("") + word + body);

  const arbDoc = fc
    .array(fc.oneof(arbHeading, arbListItem, arbQuote, arbFenceLine, arbBlank, arbProse, arbRequired, arbRequired), {
      maxLength: 24,
    })
    .map((parts) => parts.join("\n"));

  it("property: every Required line is a proposal line or a note line, never both, and nothing else is", () => {
    fc.assert(
      fc.property(arbDoc, (doc) => {
        const steps = parseRunbook(doc).steps;
        const proposed = new Set(steps.flatMap((s) => extractDependencies(s).map((p) => p.sourceLine)));
        const notes = requiredLineNotes(doc, steps);
        const noted = new Set(notes.map((n) => n.line));
        expect(noted.size).toBe(notes.length);
        doc.split("\n").forEach((line, i) => {
          const n = i + 1;
          const count = (proposed.has(n) ? 1 : 0) + (noted.has(n) ? 1 : 0);
          expect(count, `line ${String(n)}: ${JSON.stringify(line)} in ${JSON.stringify(doc)}`).toBe(
            IS_REQUIRED.test(line) ? 1 : 0
          );
        });
        // A step note names the step whose range holds the line.
        for (const note of notes) {
          if (note.stepId === null) continue;
          const step = steps.find((s) => s.id === note.stepId);
          expect(step).toBeDefined();
          if (step === undefined) continue;
          expect(note.line).toBeGreaterThanOrEqual(step.sourceLines.startLine);
          expect(note.line).toBeLessThanOrEqual(step.sourceLines.endLine);
        }
      }),
      { numRuns: 500 }
    );
  });
});

describe("U6 (P3-1): a long declaration on one line", () => {
  const NAMES = Array.from({ length: 4000 }, (_, i) => `resource-${String(i).padStart(4, "0")}`);
  const LINE = "Required: " + NAMES.map((n) => `\`${n}\` (resource)`).join(", ");

  it("4,000 names on one Required line give 4,000 proposals in order and no note", () => {
    const doc = lines("## Big", LINE, "");
    const proposals = extractDependencies(parseRunbook(doc).steps[0] ?? { id: "", title: "", sourceLines: { startLine: 1, endLine: 1 }, bodyText: "" });
    expect(proposals).toHaveLength(4000);
    expect(proposals[0]?.name).toBe("resource-0000");
    expect(proposals[3999]?.name).toBe("resource-3999");
    expect(proposals.every((p) => p.sourceLine === 2)).toBe(true);
    expect(notesOf(doc)).toEqual([]);
  });

  it("the same name twice on that line is one proposal", () => {
    const doc = lines("## Big", LINE + ", `resource-0007` (resource), `resource-0007` (assumption)", "");
    const proposals = extractDependencies(parseRunbook(doc).steps[0] ?? { id: "", title: "", sourceLines: { startLine: 1, endLine: 1 }, bodyText: "" });
    expect(proposals).toHaveLength(4001);
    expect(proposals[4000]).toEqual({ name: "resource-0007", kind: "assumption", sourceLine: 2 });
  });
});

describe("U7 (P3-2): a toggle changes something only on the scenario stage, for a confirmed name", () => {
  const ONE = lines("## One", "Required: `A` (resource)", "");

  it("the review sequence: a toggle dispatched on Review does not tick A, so the run blocks", () => {
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: ONE },
      { type: "SUBMIT_IMPORT" },
      { type: "TOGGLE_RESOURCE", name: "A" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(lastRun(s).trace.outcome).toBe("blocked");
    expect(missing(s)).toEqual(["A"]);
  });

  it("on the scenario stage, an unconfirmed name or the other kind changes nothing", () => {
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: lines("## One", "Required: `A` (resource), `B` (resource)", "") },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "A", kind: "resource" } },
      { type: "MARK_STEP_REVIEWED", stepId: "step-1" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    expect(reduce(s, { type: "TOGGLE_RESOURCE", name: "B" })).toBe(s);
    expect(reduce(s, { type: "TOGGLE_ASSUMPTION", name: "A" })).toBe(s);
    expect(reduce(s, { type: "TOGGLE_RESOURCE", name: "ghost" })).toBe(s);
    expect(getToggle(reduce(s, { type: "TOGGLE_RESOURCE", name: "A" }).scenarioResources, "A")).toBe(true);
  });

  it("a confirmed name on a step that is not reviewed changes nothing", () => {
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: ONE },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_DEPENDENCY", stepId: "step-1", dep: { name: "A", kind: "resource" } }
    );
    const onScenario = { ...s, stage: "scenario" as const };
    expect(reduce(onScenario, { type: "TOGGLE_RESOURCE", name: "A" })).toBe(onScenario);
  });

  it("a toggle on a result screen changes nothing", () => {
    const s = run(ONE);
    expect(s.stage).toBe("dead-step");
    expect(reduce(s, { type: "TOGGLE_RESOURCE", name: "A" })).toBe(s);
  });
});
