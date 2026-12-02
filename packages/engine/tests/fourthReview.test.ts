// fourthReview.test.ts: U2 and U3 of the fourth outside review, 2026-12-02 (T-16).
// U2: list item fences (a tab in the marker width, a fence that ends at a line left of
// the content column, a fence on a continuation line). U3: a step heading may have up to
// three leading spaces. Each test fails on the parser as it was at adb76d7.

import { describe, it, expect } from "vitest";
import { parseRunbook } from "../src/parser.js";

function titles(text: string): string[] {
  return parseRunbook(text).steps.map((s) => s.title);
}

function lines(...parts: string[]): string {
  return parts.join("\n");
}

// The tail shared by the three review documents: Release with its requirement, then a
// standalone fenced example.
const TAIL = ["## Release", "Required: `gate` (resource)", "~~~text", "example", "~~~"];

describe("U2: the three review documents keep Release as a step", () => {
  it("an unindented heading ends a fence opened after a list marker", () => {
    const doc = lines("## Prepare", "- ~~~text", "  example", ...TAIL);
    expect(titles(doc)).toEqual(["Prepare", "~~~text", "Release"]);
    const release = parseRunbook(doc).steps[2];
    expect(release?.sourceLines).toEqual({ startLine: 4, endLine: 8 });
    expect(release?.bodyText).toContain("Required: `gate` (resource)");
  });

  it("a tab after the marker counts to column four, so a closer with six spaces closes", () => {
    const doc = lines("## Prepare", "-\t~~~text", "    example", "      ~~~", ...TAIL);
    expect(titles(doc)).toEqual(["Prepare", "~~~text", "Release"]);
    expect(parseRunbook(doc).steps[2]?.id).toBe("step-5");
  });

  it("a fence opened on a continuation line closes on its own closer", () => {
    const doc = lines("## Prepare", "- Example", "    ~~~text", "    demo", "  ~~~", ...TAIL);
    expect(titles(doc)).toEqual(["Prepare", "Example", "Release"]);
    expect(parseRunbook(doc).steps[2]?.id).toBe("step-6");
  });
});

describe("U2: the rules behind the review documents", () => {
  // Corrected in T-17 (V4). The test used to expect the eight space case to end with the
  // bare tildes as the closer. A line left of the content column now ends the list item
  // and its fence before it is tested as a closer, so the bare tildes open a new fence in
  // both cases and After is hidden in both. The seven and eight space lines are told
  // apart by the fence scanners in the web tests (fencedLineFlags).
  it("a hyphen and a tab: the bare tildes after the block open a fence of their own", () => {
    expect(titles(lines("-\t~~~", "    x", " ".repeat(7) + "~~~", "~~~", "## After"))).toEqual(["~~~"]);
    expect(titles(lines("-\t~~~", "    x", " ".repeat(8) + "~~~", "~~~", "## After"))).toEqual(["~~~"]);
  });

  it("a space and a tab after the hyphen also run to column four", () => {
    expect(titles(lines("- \t~~~", "    x", " ".repeat(7) + "~~~", "## After"))).toEqual(["~~~", "After"]);
  });

  it("a blank line inside a list item fence does not end it", () => {
    expect(titles(lines("- ~~~", "", "  ## inside", "  ~~~", "## After"))).toEqual(["~~~", "After"]);
  });

  it("a line left of the content column ends the fence and can be a list item step", () => {
    expect(titles(lines("1. ~~~", "   code", "  ## not inside any more", "- Next"))).toEqual([
      "~~~",
      "not inside any more",
      "Next",
    ]);
  });

  it("a continuation opener more than three columns past the content column is not a fence", () => {
    expect(titles(lines("- Item", "      ~~~", "## After"))).toEqual(["Item", "After"]);
  });

  it("a continuation fence ends at a line left of the content column", () => {
    expect(titles(lines("- Item", "  ~~~", "  ## inside", "## After"))).toEqual(["Item", "After"]);
  });

  it("a heading ends the list item, so a later indented fence is not bound to it", () => {
    // After the heading, four spaces and three tildes are not a fence opener at all.
    expect(titles(lines("- Item", "  ## Heading", "    ~~~", "## After"))).toEqual(["Item", "Heading", "After"]);
  });

  it("a fence that opens at the left edge after a list item is a plain fence", () => {
    expect(titles(lines("- Item", "~~~", "## inside", "~~~", "## After"))).toEqual(["Item", "After"]);
  });
});

describe("U3: a step heading may have up to three leading spaces", () => {
  it("the review document: one leading space on the first heading gives two steps", () => {
    const doc = lines(" ## Preflight", "Required: `gate` (resource)", "## Deploy");
    const steps = parseRunbook(doc).steps;
    expect(steps.map((s) => s.title)).toEqual(["Preflight", "Deploy"]);
    expect(steps[0]?.id).toBe("step-1");
    expect(steps[0]?.bodyText).toContain("`gate`");
  });

  it("two and three spaces are a heading, four are not", () => {
    expect(titles(lines("  ## Two", "   ### Three", "    ## Four"))).toEqual(["Two", "Three"]);
  });

  it("a tab before the hashes is not a heading", () => {
    expect(titles(lines("\t## Tab", "## Real"))).toEqual(["Real"]);
  });
});
