// fifthReview.test.ts: V4 and V7 of the fifth outside review, 2026-12-02 (T-17).
// V4: a line left of the content column of a list item ends the list item and its fence
// before it is tested as a closer, and is then read at the top level. V7: a heading whose
// title is empty after trimming is not a step boundary. Each test fails on the parser as
// it was at e919b2d.

import { describe, it, expect } from "vitest";
import { parseRunbook } from "../src/parser.js";

function titles(text: string): string[] {
  return parseRunbook(text).steps.map((s) => s.title);
}

function lines(...parts: string[]): string {
  return parts.join("\n");
}

describe("V4: the list bound is tested before the closing fence", () => {
  // The review document. Line 3 is made of the fence characters and starts left of the
  // content column, so it ends the list item and opens a top level fence. Line 4 closes
  // that fence. Release and its requirement are outside it.
  const DOC = lines(
    "- Example",
    "  ~~~text",
    "~~~",
    "~~~",
    "## Release",
    "Required: `gate` (resource)"
  );

  it("Release is a step and so is the list item", () => {
    const parsed = parseRunbook(DOC);
    expect(parsed.steps.map((s) => s.title)).toEqual(["Example", "Release"]);
    expect(parsed.steps[0]?.sourceLines).toEqual({ startLine: 1, endLine: 4 });
    const release = parsed.steps[1];
    expect(release?.id).toBe("step-5");
    expect(release?.sourceLines).toEqual({ startLine: 5, endLine: 6 });
    expect(release?.bodyText).toContain("Required: `gate` (resource)");
  });

  it("a bare delimiter after the end of a list fence opens a fence that hides what follows it", () => {
    // Line 3 ends the list fence and opens a top level fence that is never closed.
    expect(titles(lines("- Example", "  ~~~text", "~~~", "## Hidden"))).toEqual(["Example"]);
  });

  it("an indented delimiter at or right of the content column still closes the list fence", () => {
    expect(titles(lines("- Example", "  ~~~text", "  ~~~", "## After"))).toEqual(["Example", "After"]);
    expect(titles(lines("- ~~~text", "  x", "  ~~~", "## After"))).toEqual(["~~~text", "After"]);
  });

  it("a blank line inside the list fence does not end it", () => {
    expect(titles(lines("- Example", "  ~~~text", "", "  ## inside", "  ~~~", "## After"))).toEqual([
      "Example",
      "After",
    ]);
  });

  it("a fence that is not bound to a list item is closed by a bare delimiter as before", () => {
    expect(titles(lines("## One", "~~~", "## inside", "~~~", "## Two"))).toEqual(["One", "Two"]);
  });
});

describe("V7: a heading with an empty title is not a step boundary", () => {
  it("the review document: one step, and the Required line belongs to no step", () => {
    const doc = lines(" ##  ", "Required: `gate` (resource)", "## Deploy");
    const parsed = parseRunbook(doc);
    expect(parsed.steps.map((s) => s.title)).toEqual(["Deploy"]);
    expect(parsed.steps[0]?.id).toBe("step-3");
    expect(parsed.steps[0]?.bodyText).not.toContain("gate");
  });

  it("a nameless heading after a step stays inside that step", () => {
    const doc = lines("## One", "##   ", "text", "## Two");
    const parsed = parseRunbook(doc);
    expect(parsed.steps.map((s) => s.title)).toEqual(["One", "Two"]);
    expect(parsed.steps[0]?.sourceLines).toEqual({ startLine: 1, endLine: 3 });
  });

  it("a no-break space and a tab alone are not a title either", () => {
    expect(titles(lines("## \u00A0", "###\t", "## Real"))).toEqual(["Real"]);
  });

  it("a heading with a title is still a step, with the title trimmed", () => {
    expect(titles(lines("##  Padded  ", "### x"))).toEqual(["Padded", "x"]);
  });
});
