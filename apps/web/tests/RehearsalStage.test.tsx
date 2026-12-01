// RehearsalStage.test.tsx: component tests for the rehearsal trace view.

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { RehearsalStage } from "../src/stages/RehearsalStage.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { dbFailoverRaw, DB_FAILOVER_SCENARIO } from "../src/fixtures.js";
import type { SessionState } from "../src/session/types.js";

function runToCompletion(): SessionState {
  let s = reduce(initialState, { type: "SET_RAW_TEXT", text: dbFailoverRaw });
  s = reduce(s, { type: "SUBMIT_IMPORT" });
  s = reduce(s, { type: "ACCEPT_ALL_PROPOSALS" });
  s = reduce(s, { type: "SET_SCENARIO_NAME", name: DB_FAILOVER_SCENARIO.name });
  for (const r of DB_FAILOVER_SCENARIO.availableResources) {
    s = reduce(s, { type: "TOGGLE_RESOURCE", name: r });
  }
  for (const a of DB_FAILOVER_SCENARIO.confirmedAssumptions) {
    s = reduce(s, { type: "TOGGLE_ASSUMPTION", name: a });
  }
  s = reduce(s, { type: "RUN_REHEARSAL" });
  return s;
}

function runToBlock(): SessionState {
  let s = reduce(initialState, { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" });
  s = reduce(s, { type: "SUBMIT_IMPORT" });
  s = reduce(s, { type: "ACCEPT_ALL_PROPOSALS" });
  s = reduce(s, { type: "ADVANCE_TO_SCENARIO" });
  s = reduce(s, { type: "RUN_REHEARSAL" });
  // Force stage to rehearsal for display testing.
  return { ...s, stage: "rehearsal" as const };
}

describe("RehearsalStage (completed)", () => {
  it("renders the completed outcome message", () => {
    const state = runToCompletion();
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    expect(screen.getByText(/All steps completed/i)).toBeDefined();
  });

  it("renders the disclaimer text exactly once", () => {
    const state = runToCompletion();
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    // Should be exactly one element with this text, not two.
    const matches = screen.getAllByText(/passing rehearsal does not mean production is safe/i);
    expect(matches).toHaveLength(1);
  });

  it("renders the Replay button", () => {
    const state = runToCompletion();
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Replay" })).toBeDefined();
  });
});

describe("RehearsalStage (blocked)", () => {
  it("renders the blocked outcome message", () => {
    const state = runToBlock();
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    expect(screen.getByText(/Rehearsal stopped/i)).toBeDefined();
  });
});

describe("RehearsalStage announcement", () => {
  it("calls onAnnounce with the completed text on mount", () => {
    const state = runToCompletion();
    const onAnnounce = vi.fn();
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={onAnnounce} />);
    expect(onAnnounce).toHaveBeenCalledWith(expect.stringMatching(/Rehearsal completed/));
  });
});

describe("RehearsalStage history", () => {
  it("shows history entries with run numbers after multiple runs", () => {
    let state = runToCompletion();
    state = reduce(state, { type: "REPLAY" });
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    expect(screen.getAllByText(/Run \d+/i).length).toBeGreaterThan(0);
  });

  it("heads the list 'Run history' when it holds only the current run", () => {
    const state = runToCompletion();
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Run history" })).toBeDefined();
    expect(screen.queryByText(/earlier runs/i)).toBeNull();
    // The single run is still listed, so US-W6.3 and US-W6.4 have something to select.
    expect(screen.getAllByRole("button", { name: /^Run 1:/ })).toHaveLength(1);
  });

  it("keeps the same heading with two runs", () => {
    let state = runToCompletion();
    state = reduce(state, { type: "REPLAY" });
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Run history" })).toBeDefined();
    expect(screen.getAllByRole("button", { name: /^Run \d+:/ })).toHaveLength(2);
  });
});

describe("RehearsalStage accessible state", () => {
  it("marks passed steps by role and label, and none as blocked", () => {
    const state = runToCompletion();
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    const passed = screen.getAllByRole("img", { name: /\(passed\)/ });
    expect(passed).toHaveLength(state.history[0]?.steps.length ?? -1);
    expect(screen.queryByRole("img", { name: /\(blocked\)/ })).toBeNull();
  });

  it("names the four trace labels as text in the legend", () => {
    const state = runToCompletion();
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />);
    const items = screen.getAllByRole("listitem").map((el) => el.textContent ?? "");
    for (const label of ["Observed", "Assumed", "Simulated", "Unresolved"]) {
      expect(items).toContain(label);
    }
  });
});
