// DeadStepStage.test.tsx: component tests for the dead-step panel.

import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DeadStepStage } from "../src/stages/DeadStepStage.js";
import { initialState, reduce } from "../src/session/reducer.js";
import type { SessionState } from "../src/session/types.js";

function runToDeadStep(): SessionState {
  let s = reduce(initialState, { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" });
  s = reduce(s, { type: "SUBMIT_IMPORT" });
  s = reduce(s, { type: "ACCEPT_ALL_PROPOSALS" });
  s = reduce(s, { type: "ADVANCE_TO_SCENARIO" });
  s = reduce(s, { type: "RUN_REHEARSAL" });
  return s;
}

describe("DeadStepStage", () => {
  it("renders the blocked step title in the detail heading", () => {
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    // Query the h3 heading specifically to avoid ambiguity with other elements.
    const heading = screen.getByRole("heading", { level: 3, name: /flush permission/i });
    expect(heading).toBeDefined();
  });

  it("renders each missing dependency name in the ghost list", () => {
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    // ghost nodes have a visually hidden prefix; query within the ghost-list section.
    const ghostList = screen.getByRole("heading", { name: /missing/i }).closest("div");
    expect(ghostList).not.toBeNull();
    if (ghostList !== null) {
      expect(within(ghostList).getByText("cache-flush-permission")).toBeDefined();
    }
  });

  it("'Edit runbook' dispatches RETURN_TO_IMPORT", async () => {
    const dispatch = vi.fn();
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={dispatch} state={state} onAnnounce={vi.fn()} />);
    const user = userEvent.setup();
    // The button may contain a LanternBadge child, so match by role with partial name.
    await user.click(screen.getByRole("button", { name: /Edit runbook/i }));
    expect(dispatch).toHaveBeenCalledWith({ type: "RETURN_TO_IMPORT" });
  });

  it("'Edit dependencies' dispatches RETURN_TO_REVIEW", async () => {
    const dispatch = vi.fn();
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={dispatch} state={state} onAnnounce={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit dependencies" }));
    expect(dispatch).toHaveBeenCalledWith({ type: "RETURN_TO_REVIEW" });
  });

  it("'Replay' dispatches REPLAY", async () => {
    const dispatch = vi.fn();
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={dispatch} state={state} onAnnounce={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Replay" }));
    expect(dispatch).toHaveBeenCalledWith({ type: "REPLAY" });
  });

  it("steps after the blocked step show 'Not reached', not 'ghost'", () => {
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    const notReachedElements = screen.getAllByText("Not reached");
    expect(notReachedElements.length).toBeGreaterThan(0);
    expect(screen.queryByText(/\bghost\b/i)).toBeNull();
  });

  it("renders the disclaimer text", () => {
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    expect(
      screen.getByText(/passing rehearsal does not mean production is safe/i)
    ).toBeDefined();
  });
});
