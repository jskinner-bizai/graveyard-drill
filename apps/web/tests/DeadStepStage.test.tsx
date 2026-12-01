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

  it("heads the history 'Run history' with a single run", () => {
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Run history" })).toBeDefined();
    expect(screen.queryByText(/earlier runs/i)).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Run 1:/ })).toHaveLength(1);
  });

  it("shows an Unresolved badge in the trace for the missing dependency", () => {
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    // The legend also lists the word, so look for the badge by its data attribute.
    const badges = screen
      .getAllByText("Unresolved")
      .filter((el) => el.getAttribute("data-label") === "Unresolved");
    expect(badges).toHaveLength(1);
    expect(screen.getByText("(resource: cache-flush-permission)")).toBeDefined();
  });
});

describe("DeadStepStage accessible state", () => {
  it("exposes the blocked, passed and not reached steps by role and label", () => {
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    expect(screen.getAllByRole("img", { name: /\(blocked\)/ })).toHaveLength(1);
    expect(screen.getAllByRole("img", { name: /\(passed\)/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("img", { name: /\(not reached\)/ }).length).toBeGreaterThan(0);
  });

  it("labels the highlighted source passage with its line numbers", () => {
    const state = runToDeadStep();
    const blockedAt = state.history[0]?.trace.blockedAt;
    if (blockedAt === null || blockedAt === undefined) throw new Error("expected a blocked run");
    render(<DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    const { startLine, endLine } = blockedAt.sourceLines;
    expect(
      screen.getByLabelText(`Source passage, lines ${String(startLine)} to ${String(endLine)}`)
    ).toBeDefined();
  });

  it("names the missing dependency with a visually hidden prefix", () => {
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    const prefix = screen.getByText(/Missing dependency:/);
    expect(prefix.classList.contains("sr-only")).toBe(true);
  });

  it("titles the broken thread 'Blocked transition'", () => {
    const state = runToDeadStep();
    render(<DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    expect(screen.getByTitle("Blocked transition")).toBeDefined();
  });
});
