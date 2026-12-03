// sixthReview.test.ts: W3 and W6 of the sixth outside review, 2026-12-02 (T-18).
// W3: U+2028 and U+2029 are line breaks, as CR LF and a lone CR are. W6: a list item whose
// title is empty after trimming is not a step boundary. Each test fails on the parser as
// it was at fed52c5.

import { describe, it, expect } from "vitest";
import { parseRunbook } from "../src/parser.js";

function titles(text: string): string[] {
  return parseRunbook(text).steps.map((s) => s.title);
}

function lines(...parts: string[]): string {
  return parts.join("\n");
}

describe("W3: U+2028 and U+2029 are line breaks", () => {
  it("the first review document: Deploy is a step and holds the Required line", () => {
    const doc = "## Deploy\u2028\nRequired: `gate` (resource)\n## Done";
    const parsed = parseRunbook(doc);
    expect(parsed.steps.map((s) => s.title)).toEqual(["Deploy", "Done"]);
    const deploy = parsed.steps[0];
    expect(deploy?.id).toBe("step-1");
    // The separator and the line feed after it are two breaks, so line 2 is empty.
    expect(deploy?.sourceLines).toEqual({ startLine: 1, endLine: 3 });
    expect(deploy?.bodyText).toBe(lines("## Deploy", "", "Required: `gate` (resource)"));
  });

  it("the second review document: the separator cuts the line where it stands", () => {
    const doc = "## Deploy\nRequired: `gate\u2029` (resource)";
    const parsed = parseRunbook(doc);
    expect(parsed.steps.map((s) => s.title)).toEqual(["Deploy"]);
    expect(parsed.steps[0]?.bodyText).toBe(lines("## Deploy", "Required: `gate", "` (resource)"));
    expect(parsed.steps[0]?.sourceLines).toEqual({ startLine: 1, endLine: 3 });
  });

  it("the third review document: the heading after the separator ends the list item", () => {
    const doc = "- Example\n  ## Deploy\u2028\n    ~~~\n  Required: `gate` (resource)\n    ~~~\n## Done";
    const parsed = parseRunbook(doc);
    expect(parsed.steps.map((s) => s.title)).toEqual(["Example", "Deploy", "Done"]);
    const deploy = parsed.steps[1];
    expect(deploy?.id).toBe("step-2");
    expect(deploy?.bodyText).toContain("  Required: `gate` (resource)");
  });

  it("a separator alone is a break, the same as a lone CR", () => {
    for (const sep of ["\u2028", "\u2029", "\r"]) {
      expect(titles(`## One${sep}## Two`), JSON.stringify(sep)).toEqual(["One", "Two"]);
    }
  });

  it("the revision id is a hash of the text as given", () => {
    expect(parseRunbook("## One\u2028## Two").revisionId).not.toBe(parseRunbook("## One\n## Two").revisionId);
  });
});

describe("W6: a list item with an empty title is not a step boundary", () => {
  it("two spaces after a bare hyphen: no step, and the Required line belongs to no step", () => {
    const doc = lines("-  ", "Required: `gate` (resource)", "## Deploy");
    const parsed = parseRunbook(doc);
    expect(parsed.steps.map((s) => s.title)).toEqual(["Deploy"]);
    expect(parsed.steps[0]?.id).toBe("step-3");
    expect(parsed.steps[0]?.bodyText).not.toContain("gate");
  });

  it("the same with an ordered marker and with a tab", () => {
    expect(titles(lines("1)  ", "Required: `gate` (resource)", "## Deploy"))).toEqual(["Deploy"]);
    expect(titles(lines("2.\t\t", "## Deploy"))).toEqual(["Deploy"]);
    expect(titles(lines("*   ", "+ \u00A0", "## Deploy"))).toEqual(["Deploy"]);
  });

  it("a nameless list item after a step stays inside that step", () => {
    const parsed = parseRunbook(lines("## One", "-  ", "text", "## Two"));
    expect(parsed.steps.map((s) => s.title)).toEqual(["One", "Two"]);
    expect(parsed.steps[0]?.sourceLines).toEqual({ startLine: 1, endLine: 3 });
  });

  it("a list item with a title is still a step, with the title trimmed", () => {
    expect(titles(lines("-  Padded  ", "1) x"))).toEqual(["Padded", "x"]);
  });
});
