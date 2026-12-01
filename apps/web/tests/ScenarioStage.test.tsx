// ScenarioStage.test.tsx: component tests for the scenario stage.

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ScenarioStage } from "../src/stages/ScenarioStage.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { cacheFlushRaw, CACHE_FLUSH_SCENARIO } from "../src/fixtures.js";
import type { SessionState } from "../src/session/types.js";

function stateInScenario(): SessionState {
  let s = reduce(initialState, { type: "SET_RAW_TEXT", text: cacheFlushRaw });
  s = reduce(s, { type: "SUBMIT_IMPORT" });
  s = reduce(s, { type: "ACCEPT_ALL_PROPOSALS" });
  s = reduce(s, { type: "ADVANCE_TO_SCENARIO" });
  return s;
}

describe("ScenarioStage", () => {
  it("renders dependency names as checkboxes", () => {
    const state = stateInScenario();
    render(<ScenarioStage dispatch={vi.fn()} state={state} />);
    // cache-flush has at least cache-host-reachable as a resource
    expect(screen.getByText("cache-host-reachable")).toBeDefined();
  });

  it("toggling a resource checkbox dispatches TOGGLE_RESOURCE", async () => {
    const dispatch = vi.fn();
    const state = stateInScenario();
    render(<ScenarioStage dispatch={dispatch} state={state} />);
    const user = userEvent.setup();
    // Find the checkbox for cache-host-reachable
    const checkbox = screen.getAllByRole("checkbox")[0];
    if (checkbox !== undefined) {
      await user.click(checkbox);
    }
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: "TOGGLE_RESOURCE" })
    );
  });

  it("'Run rehearsal' is enabled when there is at least one reviewed step", () => {
    const state = stateInScenario();
    render(<ScenarioStage dispatch={vi.fn()} state={state} />);
    const btn = screen.getByText("Run rehearsal").closest("button");
    expect((btn as HTMLButtonElement).disabled).toBe(false);
  });

  it("pre-population: when cache-flush-drill is loaded, toggles reflect CACHE_FLUSH_SCENARIO", () => {
    let state = reduce(initialState, { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" });
    state = reduce(state, { type: "SUBMIT_IMPORT" });
    state = reduce(state, { type: "ACCEPT_ALL_PROPOSALS" });
    state = reduce(state, { type: "ADVANCE_TO_SCENARIO" });
    render(<ScenarioStage dispatch={vi.fn()} state={state} />);

    for (const name of CACHE_FLUSH_SCENARIO.availableResources) {
      expect(state.scenarioResources[name]).toBe(true);
    }
    for (const name of CACHE_FLUSH_SCENARIO.confirmedAssumptions) {
      expect(state.scenarioAssumptions[name]).toBe(true);
    }
    // cache-flush-permission should be absent (not in availableResources)
    expect(state.scenarioResources["cache-flush-permission"]).not.toBe(true);
  });
});
