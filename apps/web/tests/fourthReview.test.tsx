// fourthReview.test.tsx: rendered replays of the fourth outside review of 2026-12-02
// (T-W26). Each test pastes the review document into the real App, chooses Review steps,
// Accept all proposed, Start scenario and Run rehearsal without ticking anything, as the
// review did, or reads the review screen notes. The reducer level side is in
// fourthReview.test.ts.

import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App.js";
import {
  REVIEW_BEFORE_FIRST_STEP_REQUIRED,
  REVIEW_FENCED_REQUIRED,
  REVIEW_MARKED_REQUIRED,
  REVIEW_UNCLOSED_FENCE,
} from "../src/copy.js";

afterEach(() => {
  cleanup();
});

type User = ReturnType<typeof userEvent.setup>;

function lines(...parts: string[]): string {
  return parts.join("\n");
}

function setText(text: string): void {
  fireEvent.change(screen.getByLabelText(/Runbook text/i), { target: { value: text } });
}

async function click(user: User, name: RegExp | string): Promise<void> {
  await user.click(screen.getByRole("button", { name }));
}

async function toReview(user: User, text: string): Promise<void> {
  setText(text);
  await click(user, /Review steps/i);
}

async function runUnticked(user: User, text: string): Promise<void> {
  await toReview(user, text);
  await click(user, /Accept all proposed/i);
  await click(user, /Start scenario/i);
  await click(user, /Run rehearsal/i);
}

const DEAD = /This is where it stops/i;

function lineNotes(): string[] {
  return Array.from(document.querySelectorAll(".review-stage__line-note")).map((el) => el.textContent ?? "");
}

const TAIL = ["## Release", "Required: `gate` (resource)", "~~~text", "example", "~~~", ""];

describe("U2 rendered (P1-1): the three list item fence documents block on gate", () => {
  const DOCS: Array<[string, string]> = [
    ["an unindented heading after a list item fence", lines("## Prepare", "- ~~~text", "  example", ...TAIL)],
    ["a tab after the list marker", lines("## Prepare", "-\t~~~text", "    example", "      ~~~", ...TAIL)],
    ["a fence on a continuation line", lines("## Prepare", "- Example", "    ~~~text", "    demo", "  ~~~", ...TAIL)],
  ];
  for (const [label, doc] of DOCS) {
    it(`${label}: Release is blocked on gate`, async () => {
      const user = userEvent.setup();
      render(<App />);
      await toReview(user, doc);
      expect(screen.getByRole("heading", { level: 3, name: /Release/ })).toBeDefined();
      await click(user, /Accept all proposed/i);
      await click(user, /Start scenario/i);
      expect((screen.getByRole("checkbox", { name: "gate" }) as HTMLInputElement).checked).toBe(false);
      await click(user, /Run rehearsal/i);
      expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
      expect(screen.getByRole("heading", { level: 3, name: /Release/ })).toBeDefined();
    });
  }
});

describe("U3 rendered (P1-2): one leading space on the first heading", () => {
  it("two steps, and the run blocks on gate", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines(" ## Preflight", "Required: `gate` (resource)", "## Deploy", ""));
    expect(screen.getByRole("heading", { level: 3, name: /Preflight/ })).toBeDefined();
    expect(screen.getByRole("heading", { level: 3, name: /Deploy/ })).toBeDefined();
    await click(user, /Accept all proposed/i);
    await click(user, /Start scenario/i);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
    expect(screen.getByRole("heading", { level: 3, name: /Preflight/ })).toBeDefined();
  });
});

describe("U4 rendered (P2-1): a no-break space before Required:", () => {
  it("as indentation, the line is read and the run blocks on gate", async () => {
    const user = userEvent.setup();
    render(<App />);
    await runUnticked(user, lines("## Open", "\u00A0Required: `gate` (resource)", ""));
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
  });

  it("after a hyphen, the line gets the marker note", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines("## Open", "-\u00A0Required: `gate` (resource)", ""));
    const notes = Array.from(document.querySelectorAll(".review-step__note")).map((el) => el.textContent);
    expect(notes).toEqual([REVIEW_MARKED_REQUIRED(2)]);
  });
});

describe("U5 rendered (P2-2): a quoted Required line before the first step", () => {
  it("gets exactly one note, above the step list", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines("# Release", "> Required: `gate` (resource)", "## Deploy", ""));
    expect(lineNotes()).toEqual([REVIEW_BEFORE_FIRST_STEP_REQUIRED(2)]);
    expect(document.querySelectorAll(".review-step__note")).toHaveLength(0);
    const note = document.querySelector(".review-stage__line-note");
    const list = document.querySelector(".review-steps");
    expect(note).not.toBeNull();
    expect(list).not.toBeNull();
    if (note === null || list === null) return;
    expect(note.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("U1 rendered: notes for lines that belong to no step", () => {
  it("are shown when no step was found", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines("Required: `gate` (resource)", "Just prose.", ""));
    expect(screen.getByRole("button", { name: /Edit runbook/i })).toBeDefined();
    expect(lineNotes()).toEqual([REVIEW_BEFORE_FIRST_STEP_REQUIRED(1)]);
  });

  it("a Required line in an unclosed fence is named next to the unclosed fence note", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines("## Open", "```text", "Required: `gate` (resource)", ""));
    expect(document.querySelector(".review-stage__fence-note")?.textContent).toBe(REVIEW_UNCLOSED_FENCE(2));
    expect(lineNotes()).toEqual([REVIEW_FENCED_REQUIRED(3, 2)]);
  });

  it("the two fixtures show no note", async () => {
    const user = userEvent.setup();
    for (const fixture of [/Load cache-flush-drill/i, /Load db-failover-drill/i]) {
      render(<App />);
      await click(user, fixture);
      await click(user, /Review steps/i);
      expect(lineNotes()).toEqual([]);
      expect(document.querySelectorAll(".review-step__note")).toHaveLength(0);
      expect(document.querySelector(".review-stage__fence-note")).toBeNull();
      cleanup();
    }
  });
});
