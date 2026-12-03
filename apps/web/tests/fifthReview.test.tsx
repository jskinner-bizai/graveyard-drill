// fifthReview.test.tsx: rendered side of the fifth outside review of 2026-12-02 (T-W27).
// The review screen shows the text the steps were parsed from, never a newer text in the
// editor (V1), and Run rehearsal says what the reducer allows (V2). The reducer level
// side is in fifthReview.test.ts.

import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { ReviewStage } from "../src/stages/ReviewStage.js";
import { ScenarioStage } from "../src/stages/ScenarioStage.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { REVIEW_UNCLOSED_FENCE } from "../src/copy.js";
import type { Action, SessionState } from "../src/session/types.js";

afterEach(() => {
  cleanup();
});

function dispatch(state: SessionState, ...actions: Action[]): SessionState {
  return actions.reduce(reduce, state);
}

function lines(...parts: string[]): string {
  return parts.join("\n");
}

// Changed in T-W28 (W2): the editor text only changes on the import stage, so each case
// goes back to the import screen before the editor text is changed, the way a user does.
// The review screen is then rendered with that state.
describe("V1 rendered: the review screen reads the parsed text", () => {
  it("shows the numbered parsed text and its proposals, not the editor text", () => {
    const parsed = lines("## Deploy", "Required: `gate` (resource)");
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: parsed },
      { type: "SUBMIT_IMPORT" },
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: lines("## Deploy", "Only in the editor") }
    );
    expect(s.rawText).toContain("Only in the editor");
    const { container } = render(<ReviewStage dispatch={vi.fn()} state={s} />);
    const text = container.textContent ?? "";
    expect(text).toContain("Required: `gate` (resource)");
    expect(text).not.toContain("Only in the editor");
    expect(container.querySelectorAll(".review-step__dep-name")).toHaveLength(1);
  });

  it("the unclosed fence note and the line notes follow the parsed text", () => {
    const unclosed = lines("## A", "```text", "Required: `gate` (resource)");
    const closed = lines("## A", "```text", "x", "```", "Required: `gate` (resource)");

    // Parsed text has the open fence, the editor text does not: the note stays.
    const a = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: unclosed },
      { type: "SUBMIT_IMPORT" },
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: closed }
    );
    expect(a.rawText).toBe(closed);
    const first = render(<ReviewStage dispatch={vi.fn()} state={a} />);
    expect(first.container.querySelector(".review-stage__fence-note")?.textContent).toBe(REVIEW_UNCLOSED_FENCE(2));
    expect(first.container.querySelectorAll(".review-stage__line-note")).toHaveLength(1);
    first.unmount();

    // Parsed text is closed, the editor text has the open fence: no note.
    const b = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: closed },
      { type: "SUBMIT_IMPORT" },
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: unclosed }
    );
    expect(b.rawText).toBe(unclosed);
    const second = render(<ReviewStage dispatch={vi.fn()} state={b} />);
    expect(second.container.querySelector(".review-stage__fence-note")).toBeNull();
    expect(second.container.querySelectorAll(".review-stage__line-note")).toHaveLength(0);
  });
});

describe("V2 rendered: Run rehearsal is enabled only when every step is reviewed", () => {
  const TWO = lines("## One", "## Two");

  it("is enabled when every step is reviewed", () => {
    const s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: TWO },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    render(<ScenarioStage dispatch={vi.fn()} state={s} />);
    expect((screen.getByRole("button", { name: /Run rehearsal/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("is disabled when one step is not reviewed, as the reducer would refuse the run", () => {
    const reviewed = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: TWO },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    const s: SessionState = {
      ...reviewed,
      reviewedSteps: reviewed.reviewedSteps.map((rs, i) => (i === 1 ? { ...rs, reviewed: false } : rs)),
    };
    render(<ScenarioStage dispatch={vi.fn()} state={s} />);
    expect((screen.getByRole("button", { name: /Run rehearsal/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(reduce(s, { type: "RUN_REHEARSAL" })).toBe(s);
  });
});
