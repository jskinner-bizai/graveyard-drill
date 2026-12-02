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
    // The titles also appear in the numbered document, so query the step card headings.
    const headings = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent ?? "");
    for (const rs of state.reviewedSteps) {
      const needle = rs.parsed.title.slice(0, 10);
      expect(headings.some((h) => h.startsWith("Step ") && h.includes(needle))).toBe(true);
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

describe("ReviewStage group labels", () => {
  it("shows a Proposed label on every step that still has an open proposal", () => {
    const state = stateInReview();
    const { container } = render(<ReviewStage dispatch={vi.fn()} state={state} />);
    const withProposals = state.reviewedSteps.filter((rs) => rs.proposals.length > 0).length;
    expect(withProposals).toBe(4);
    expect(container.querySelectorAll(".review-step__proposal-label")).toHaveLength(withProposals);
    expect(container.querySelectorAll(".review-step__confirmed-label")).toHaveLength(0);
  });

  it("shows no empty Proposed label after Accept all, only Confirmed", () => {
    let state = stateInReview();
    state = reduce(state, { type: "ACCEPT_ALL_PROPOSALS" });
    const { container } = render(<ReviewStage dispatch={vi.fn()} state={state} />);
    // The proposals are still on each step, but all of them are confirmed now.
    expect(state.reviewedSteps.every((rs) => rs.proposals.length > 0)).toBe(true);
    expect(container.querySelectorAll(".review-step__proposal-label")).toHaveLength(0);
    expect(container.querySelectorAll(".review-step__confirmed-label")).toHaveLength(
      state.reviewedSteps.filter((rs) => rs.confirmed.length > 0).length
    );
    expect(screen.queryByText("Proposed")).toBeNull();
  });

  it("keeps the Proposed label while one of two proposals is open, and drops it when none is", () => {
    let state = stateInReview();
    const second = state.reviewedSteps[1];
    if (second === undefined) throw new Error("expected a second step");
    expect(second.proposals).toHaveLength(2);
    const [first, other] = second.proposals;
    if (first === undefined || other === undefined) throw new Error("expected two proposals");

    state = reduce(state, {
      type: "ACCEPT_DEPENDENCY",
      stepId: second.parsed.id,
      dep: { name: first.name, kind: first.kind },
    });
    const view = render(<ReviewStage dispatch={vi.fn()} state={state} />);
    let cards = view.container.querySelectorAll(".review-step");
    expect(cards[1]?.querySelector(".review-step__proposal-label")).not.toBeNull();
    expect(cards[1]?.querySelector(".review-step__confirmed-label")).not.toBeNull();
    view.unmount();

    state = reduce(state, {
      type: "ACCEPT_DEPENDENCY",
      stepId: second.parsed.id,
      dep: { name: other.name, kind: other.kind },
    });
    const view2 = render(<ReviewStage dispatch={vi.fn()} state={state} />);
    cards = view2.container.querySelectorAll(".review-step");
    expect(cards[1]?.querySelector(".review-step__proposal-label")).toBeNull();
    expect(cards[1]?.querySelector(".review-step__confirmed-label")).not.toBeNull();
  });
});
