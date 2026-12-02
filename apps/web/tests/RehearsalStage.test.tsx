// RehearsalStage.test.tsx: component tests for the rehearsal trace view.

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { RehearsalStage } from "../src/stages/RehearsalStage.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { dbFailoverRaw, DB_FAILOVER_SCENARIO } from "../src/fixtures.js";
import { REHEARSAL_HEADING } from "../src/copy.js";
import type { SessionState } from "../src/session/types.js";
import { getToggle } from "../src/session/toggles.js";

// Changed in T-W26 (U7): a toggle changes something only on the scenario stage, so the
// sample ticks are made after ADVANCE_TO_SCENARIO. The text is exactly the fixture, so
// that action already applies the sample; only a name not ticked yet is clicked.
function runToCompletion(): SessionState {
  let s = reduce(initialState, { type: "SET_RAW_TEXT", text: dbFailoverRaw });
  s = reduce(s, { type: "SUBMIT_IMPORT" });
  s = reduce(s, { type: "ACCEPT_ALL_PROPOSALS" });
  s = reduce(s, { type: "ADVANCE_TO_SCENARIO" });
  s = reduce(s, { type: "SET_SCENARIO_NAME", name: DB_FAILOVER_SCENARIO.name });
  for (const r of DB_FAILOVER_SCENARIO.availableResources) {
    if (!getToggle(s.scenarioResources, r)) s = reduce(s, { type: "TOGGLE_RESOURCE", name: r });
  }
  for (const a of DB_FAILOVER_SCENARIO.confirmedAssumptions) {
    if (!getToggle(s.scenarioAssumptions, a)) s = reduce(s, { type: "TOGGLE_ASSUMPTION", name: a });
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

function beat(el: Element | null | undefined): string {
  if (!(el instanceof HTMLElement)) throw new Error("expected an element");
  return el.style.getPropertyValue("--walk-step");
}

function runLongRunbook(): SessionState {
  const text = Array.from(
    { length: 12 },
    (_, i) => `## Step ${String(i + 1)}\n\nDo thing ${String(i + 1)}.\n`
  ).join("\n");
  let s = reduce(initialState, { type: "SET_RAW_TEXT", text });
  s = reduce(s, { type: "SUBMIT_IMPORT" });
  s = reduce(s, { type: "ACCEPT_ALL_PROPOSALS" });
  s = reduce(s, { type: "ADVANCE_TO_SCENARIO" });
  s = reduce(s, { type: "RUN_REHEARSAL" });
  return s;
}

describe("RehearsalStage walk (completed)", () => {
  it("has no walk class unless the walk is asked for", () => {
    const state = runToCompletion();
    const { container } = render(
      <RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />
    );
    expect(container.firstElementChild?.classList.contains("rehearsal-stage")).toBe(true);
    expect(container.firstElementChild?.classList.contains("graveyard-walk")).toBe(false);
  });

  it("sets the walk class on the stage root when the walk is on", () => {
    const state = runToCompletion();
    const { container } = render(
      <RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    expect(container.firstElementChild?.classList.contains("graveyard-walk")).toBe(true);
  });

  it("walks the stones in order, draws each thread with the stone below it, then shows the outcome", () => {
    const state = runToCompletion();
    const n = state.history[0]?.steps.length ?? -1;
    expect(n).toBeGreaterThan(2);
    const { container } = render(
      <RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const markers = Array.from(container.querySelectorAll(".step-marker"));
    expect(markers.map(beat)).toEqual(Array.from({ length: n }, (_, i) => String(i)));
    const threads = Array.from(container.querySelectorAll(".thread-line"));
    expect(threads.map(beat)).toEqual(Array.from({ length: n - 1 }, (_, i) => String(i + 1)));
    const outcome = container.querySelector(".rehearsal-stage__outcome");
    expect(outcome?.classList.contains("walk-in")).toBe(true);
    expect(beat(outcome)).toBe(String(n));
  });

  it("gives each trace entry the beat of its step, in order", () => {
    const state = runToCompletion();
    const { container } = render(
      <RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const items = Array.from(container.querySelectorAll(".trace-list__item"));
    expect(items).toHaveLength(state.history[0]?.trace.entries.length ?? -1);
    const beats = items.map((li) => Number(beat(li)));
    expect(beats[0]).toBe(0);
    expect(beats).toEqual([...beats].sort((a, b) => a - b));
  });

  it("brings the heading in with the outcome message, one beat after the last stone", () => {
    const state = runToCompletion();
    const n = state.history[0]?.steps.length ?? -1;
    const { container } = render(
      <RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const heading = screen.getByRole("heading", { level: 2, name: REHEARSAL_HEADING });
    expect(heading.classList.contains("stage-heading")).toBe(true);
    expect(heading.classList.contains("walk-in")).toBe(true);
    expect(beat(heading)).toBe(String(n));
    expect(beat(heading)).toBe(beat(container.querySelector(".rehearsal-stage__outcome")));
    const markers = Array.from(container.querySelectorAll(".step-marker"));
    expect(Number(beat(markers[n - 1]))).toBeLessThan(Number(beat(heading)));
    // Present from the first render, first in the stage, with its text.
    expect(container.firstElementChild?.firstElementChild).toBe(heading);
    expect(heading.textContent).toBe(REHEARSAL_HEADING);
  });

  it("shows the heading at once when the walk is off", () => {
    const state = runToCompletion();
    const { container } = render(
      <RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />
    );
    const heading = screen.getByRole("heading", { level: 2, name: REHEARSAL_HEADING });
    expect(container.querySelector(".graveyard-walk")).toBeNull();
    expect(heading.closest(".graveyard-walk")).toBeNull();
  });

  it("has the outcome text, the labels and the announcement at once", () => {
    const state = runToCompletion();
    const onAnnounce = vi.fn();
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={onAnnounce} walk />);
    expect(screen.getByText(/All steps completed/i)).toBeDefined();
    expect(screen.getAllByRole("img", { name: /\(passed\)/ }).length).toBeGreaterThan(0);
    expect(onAnnounce).toHaveBeenCalledTimes(1);
  });

  it("shortens the beat for a long runbook so the whole walk stays within about 4 seconds", () => {
    const state = runLongRunbook();
    expect(state.history[0]?.steps).toHaveLength(12);
    const { container } = render(
      <RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const beatMs = Number(
      (container.firstElementChild as HTMLElement).style.getPropertyValue("--walk-beat").replace("ms", "")
    );
    // 12 stones and the outcome make 13 beats.
    expect(beatMs).toBe(307);
    expect(beatMs * 13).toBeLessThanOrEqual(4000);
  });

  it("keeps the full 650ms beat for a short runbook", () => {
    const state = runToCompletion();
    const { container } = render(
      <RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const n = state.history[0]?.steps.length ?? 0;
    const expected = Math.min(650, Math.floor(4000 / (n + 1)));
    expect((container.firstElementChild as HTMLElement).style.getPropertyValue("--walk-beat")).toBe(
      `${String(expected)}ms`
    );
  });
});

describe("RehearsalStage announcement sentence", () => {
  it("announces a blocked run with the step number", () => {
    const state = runToBlock();
    const onAnnounce = vi.fn();
    render(<RehearsalStage dispatch={vi.fn()} state={state} onAnnounce={onAnnounce} />);
    expect(onAnnounce).toHaveBeenCalledWith(
      "Rehearsal blocked at step 3, Obtain flush permission from the on-call lead. 1 missing dependency."
    );
  });
});
