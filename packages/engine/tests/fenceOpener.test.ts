// fenceOpener.test.ts: R1 of the second outside review, 2026-12-02. A line of three or
// more backticks with another backtick later on the line is a code span, not a fence
// opener, so it must never hide the step heading that follows it.

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { parseRunbook } from "../src/parser.js";

const arbWord = fc.stringMatching(/^[a-z]{1,8}$/);
const arbTicks = fc.integer({ min: 3, max: 6 });
const arbPad = fc.integer({ min: 0, max: 3 });

describe("R1: a backtick code span line opens no fence", () => {
  it("the step heading after a generated code span line is still found", () => {
    fc.assert(
      fc.property(arbPad, arbTicks, arbWord, arbTicks, (pad, open, word, close) => {
        const spanLine = " ".repeat(pad) + "`".repeat(open) + word + "`".repeat(close);
        const text = ["## First", spanLine, "## Second", "body"].join("\n");
        const titles = parseRunbook(text).steps.map((s) => s.title);
        expect(titles).toEqual(["First", "Second"]);
      }),
      { numRuns: 100 }
    );
  });

  it("a backtick opener with a clean info string still hides the heading inside", () => {
    fc.assert(
      fc.property(arbPad, arbTicks, arbWord, (pad, open, word) => {
        const openLine = " ".repeat(pad) + "`".repeat(open) + word;
        const closeLine = "`".repeat(open);
        const text = ["## First", openLine, "## inside", closeLine, "## Second"].join("\n");
        const titles = parseRunbook(text).steps.map((s) => s.title);
        expect(titles).toEqual(["First", "Second"]);
      }),
      { numRuns: 100 }
    );
  });
});
