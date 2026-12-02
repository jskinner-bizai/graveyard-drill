// fenceTrailing.test.ts: S4 and S5 of the third outside review, 2026-12-02 (T-15).
// S4: a closing fence line may be followed by spaces and tabs only. S5: a fence can open
// directly after a top level list marker, and the list item is still a step.

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { parseRunbook } from "../src/parser.js";

// Characters that \s matches and that are not a space or a tab, and one that \s does not.
const NOT_PADDING = ["\u00A0", "\f", "\v", "\u2003", "\u3000", "\uFEFF", "x", "."];
const PADDING = [" ", "\t"];

function titles(text: string): string[] {
  return parseRunbook(text).steps.map((s) => s.title);
}

describe("S4: only spaces and tabs may follow the closing fence characters", () => {
  const arbMixed = fc
    .tuple(
      fc.array(fc.constantFrom(...PADDING), { maxLength: 3 }),
      fc.constantFrom(...NOT_PADDING),
      fc.array(fc.constantFrom(...PADDING, ...NOT_PADDING), { maxLength: 3 })
    )
    .map(([before, bad, after]) => before.join("") + bad + after.join(""));

  it("any trailing text with a character that is not a space or a tab leaves the fence open", () => {
    fc.assert(
      fc.property(fc.constantFrom("~", "`"), fc.integer({ min: 3, max: 5 }), arbMixed, (char, n, trail) => {
        const fence = char.repeat(n);
        const text = ["## First", fence + "example", fence + trail, "## Hidden"].join("\n");
        expect(titles(text)).toEqual(["First"]);
      }),
      { numRuns: 200 }
    );
  });

  it("trailing spaces and tabs only still close the fence", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("~", "`"),
        fc.integer({ min: 3, max: 5 }),
        fc.array(fc.constantFrom(...PADDING), { maxLength: 6 }),
        (char, n, trail) => {
          const fence = char.repeat(n);
          const text = ["## First", fence + "example", fence + trail.join(""), "## Second"].join("\n");
          expect(titles(text)).toEqual(["First", "Second"]);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("the review document: a no-break space after the closer keeps the fence open to the end", () => {
    const text = ["## Open", "~~~example", "~~~\u00A0", "~~~", "Required: `gate` (resource)"].join("\n");
    // The fourth line is the real closer. Nothing after it is a step, and the Required
    // line is plain text of the step, not inside a fence, in the web scanner.
    expect(titles(text)).toEqual(["Open"]);
    const open = parseRunbook(text).steps[0];
    expect(open?.sourceLines).toEqual({ startLine: 1, endLine: 5 });
  });
});

describe("S5: a fence that opens after a list marker", () => {
  const REVIEW_DOC = [
    "## Prepare",
    "- ~~~text",
    "  example",
    "  ~~~",
    "## Release",
    "Required: `gate` (resource)",
  ].join("\n");

  it("Release is a step, and so is the list item", () => {
    const parsed = parseRunbook(REVIEW_DOC);
    expect(parsed.steps.map((s) => s.title)).toEqual(["Prepare", "~~~text", "Release"]);
    expect(parsed.steps[2]?.sourceLines).toEqual({ startLine: 5, endLine: 6 });
    expect(parsed.steps[2]?.bodyText).toContain("`gate`");
  });

  // Changed in T-16 (U2): a line that starts left of the content column of the list item
  // ends its fence, so the lines inside are indented to the content column here.
  it("lines inside the block start no step", () => {
    const text = ["- ~~~text", "  ## inside", "  - inside item", "  ~~~", "## After"].join("\n");
    expect(titles(text)).toEqual(["~~~text", "After"]);
  });

  it("works for an ordered marker and for a backtick fence", () => {
    expect(titles(["1. ```sh", "   ## inside", "   ```", "## After"].join("\n"))).toEqual(["```sh", "After"]);
    expect(titles(["2) ~~~", "   ## inside", "   ~~~", "## After"].join("\n"))).toEqual(["~~~", "After"]);
  });

  it("the closer may be indented by the marker width plus three spaces, not more", () => {
    // The marker and its space are 2 wide, so up to 5 spaces close the block. The last
    // line is indented to the content column so that it does not end the block itself.
    const closes = ["- ~~~", "  ## inside", " ".repeat(5) + "~~~", "  ## After"].join("\n");
    expect(titles(closes)).toEqual(["~~~", "After"]);
    const stays = ["- ~~~", "  ## inside", " ".repeat(6) + "~~~", "  ## After"].join("\n");
    expect(titles(stays)).toEqual(["~~~"]);
  });

  it("a list line that is not an opener changes nothing", () => {
    const text = ["- plain item", "- ~~ not a fence", "## After"].join("\n");
    expect(titles(text)).toEqual(["plain item", "~~ not a fence", "After"]);
  });
});
