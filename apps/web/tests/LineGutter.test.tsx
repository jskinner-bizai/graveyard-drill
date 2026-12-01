// LineGutter.test.tsx: tests for the LineGutter component layout and aria semantics.

import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { LineGutter } from "../src/components/LineGutter.js";
import { readSource } from "./readSource.js";

const gutterCss = readSource("components/LineGutter.css");

function makeText(n: number): string {
  return Array.from({ length: n }, (_, i) => `line ${String(i + 1)}`).join("\n");
}

describe("LineGutter: 12-line text, highlight lines 5-6, 3 context lines", () => {
  const rawText = makeText(12);
  const highlight = { startLine: 5, endLine: 6 };
  const contextLines = 3;

  it("renders rows 2 to 9 (startLine - context to endLine + context)", () => {
    render(<LineGutter rawText={rawText} highlight={highlight} contextLines={contextLines} />);
    // Row 2 is the first visible (5 - 3 = 2).
    expect(screen.getByText("2")).toBeDefined();
    // Row 9 is the last visible (6 + 3 = 9).
    expect(screen.getByText("9")).toBeDefined();
    // Row 1 must not appear.
    expect(screen.queryByText("1")).toBeNull();
    // Row 10 must not appear.
    expect(screen.queryByText("10")).toBeNull();
  });

  it("only rows 5 and 6 are inside the labelled mark element", () => {
    render(<LineGutter rawText={rawText} highlight={highlight} contextLines={contextLines} />);
    const mark = screen.getByRole("mark");
    const insideNumbers = within(mark).getAllByText(/^\d+$/).map((el) => el.textContent ?? "");
    expect(insideNumbers.sort()).toEqual(["5", "6"]);
  });

  it("the mark has an aria-label containing the line numbers", () => {
    render(<LineGutter rawText={rawText} highlight={highlight} contextLines={contextLines} />);
    const mark = screen.getByRole("mark");
    const label = mark.getAttribute("aria-label") ?? "";
    expect(label).toContain("5");
    expect(label).toContain("6");
  });

  it("context rows are not inside the mark element", () => {
    render(<LineGutter rawText={rawText} highlight={highlight} contextLines={contextLines} />);
    const mark = screen.getByRole("mark");
    // Row 2, 3, 4 are before; 7, 8, 9 are after - they should not be in the mark.
    expect(within(mark).queryByText("2")).toBeNull();
    expect(within(mark).queryByText("4")).toBeNull();
    expect(within(mark).queryByText("7")).toBeNull();
    expect(within(mark).queryByText("9")).toBeNull();
  });
});

describe("LineGutter: no highlight", () => {
  it("renders all lines when highlight is null", () => {
    const rawText = makeText(5);
    render(<LineGutter rawText={rawText} highlight={null} />);
    // All line numbers should appear.
    for (let i = 1; i <= 5; i++) {
      expect(screen.getByText(String(i))).toBeDefined();
    }
  });

  it("renders no mark element when highlight is null", () => {
    const rawText = makeText(5);
    render(<LineGutter rawText={rawText} highlight={null} />);
    expect(screen.queryByRole("mark")).toBeNull();
  });
});

describe("LineGutter: long lines wrap at spaces", () => {
  const long =
    "Confirm the timestamp of the last execution before you continue with the next part of the step";

  it("keeps a long line whole in one content element, with its number in the same row", () => {
    const { container } = render(<LineGutter rawText={long} highlight={null} />);
    const rows = container.querySelectorAll(".line-gutter__row");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.querySelector(".line-gutter__number")?.textContent).toBe("1");
    expect(rows[0]?.querySelector(".line-gutter__content")?.textContent).toBe(long);
  });

  it("wraps at spaces and breaks a word only when it is wider than the row", () => {
    expect(gutterCss).toMatch(/\.line-gutter__content\s*\{[^}]*white-space:\s*pre-wrap/);
    expect(gutterCss).toMatch(/\.line-gutter__content\s*\{[^}]*overflow-wrap:\s*break-word/);
    expect(gutterCss).toMatch(/\.line-gutter__content\s*\{[^}]*word-break:\s*normal/);
    expect(gutterCss).not.toContain("break-all");
    // The content may shrink below its text width, so the row wraps instead of scrolling.
    expect(gutterCss).toMatch(/\.line-gutter__content\s*\{[^}]*min-width:\s*0/);
  });

  it("aligns each number with the first row of its wrapped line", () => {
    expect(gutterCss).toMatch(/\.line-gutter__row\s*\{[^}]*align-items:\s*flex-start/);
    expect(gutterCss).toMatch(/\.line-gutter__number\s*\{[^}]*line-height:\s*inherit/);
  });
});

describe("LineGutter: highlighted range", () => {
  it("marks exactly the rows of the range as highlighted", () => {
    const { container } = render(
      <LineGutter rawText={makeText(12)} highlight={{ startLine: 5, endLine: 6 }} />
    );
    const marked = container.querySelectorAll(".line-gutter__row--highlighted");
    expect(marked).toHaveLength(2);
    const numbers = Array.from(marked).map(
      (row) => row.querySelector(".line-gutter__number")?.textContent ?? ""
    );
    expect(numbers).toEqual(["5", "6"]);
  });

  it("gives the range a left border in the unresolved colour as well as the tint", () => {
    expect(gutterCss).toMatch(
      /\.line-gutter__row--highlighted\s*\{[^}]*background:\s*var\(--color-unresolved-highlight\)[^}]*border-left-color:\s*var\(--color-unresolved\)/
    );
    // Every row reserves the same border width, so plain and highlighted rows line up.
    expect(gutterCss).toMatch(/\.line-gutter__row\s*\{[^}]*border-left:\s*3px solid transparent/);
  });
});
