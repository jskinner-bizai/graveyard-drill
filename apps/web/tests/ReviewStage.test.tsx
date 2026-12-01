// ReviewStage.test.tsx: component tests for the review stage.

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReviewStage } from "../src/stages/ReviewStage.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { cacheFlushRaw } from "../src/fixtures.js";
import type { Action, SessionState } from "../src/session/types.js";

function stateInReview(): SessionState {
  let s = reduce(initialState, { type: "SET_RAW_TEXT", text: cacheFlushRaw });
  s = reduce(s, { type: "SUBMIT_IMPORT" });
  return s;
}

describe("ReviewStage", () => {
  it("renders all steps from the fixture", () => {
    const state = stateInReview();
    render(<ReviewStage dispatch={vi.fn()} state={state} />);
    // The cache-flush fixture has 4 steps
    expect(state.reviewedSteps.length).toBe(4);
    for (const rs of state.reviewedSteps) {
      expect(screen.getByText(new RegExp(rs.parsed.title.slice(0, 10)))).toBeDefined();
    }
  });

  it("shows unreviewed count", () => {
    const state = stateInReview();
    render(<ReviewStage dispatch={vi.fn()} state={state} />);
    expect(screen.getByText(/still waiting/i)).toBeDefined();
  });

  it("'Start scenario' is disabled when steps are unreviewed", () => {
    const state = stateInReview();
    render(<ReviewStage dispatch={vi.fn()} state={state} />);
    const btn = screen.getByText("Start scenario").closest("button");
    expect((btn as HTMLButtonElement).disabled).toBe(true);
  });

  it("'Accept all proposed' dispatches ACCEPT_ALL_PROPOSALS", async () => {
    const dispatch = vi.fn();
    const state = stateInReview();
    render(<ReviewStage dispatch={dispatch} state={state} />);
    const user = userEvent.setup();
    await user.click(screen.getByText("Accept all proposed"));
    expect(dispatch).toHaveBeenCalledWith({ type: "ACCEPT_ALL_PROPOSALS" });
  });

  it("'Start scenario' is enabled after all steps reviewed", () => {
    let state = stateInReview();
    state = reduce(state, { type: "ACCEPT_ALL_PROPOSALS" });
    render(<ReviewStage dispatch={vi.fn()} state={state} />);
    const btn = screen.getByText("Start scenario").closest("button");
    expect((btn as HTMLButtonElement).disabled).toBe(false);
  });
});
