// ImportStage.test.tsx: component tests for the import stage.

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ImportStage } from "../src/stages/ImportStage.js";
import { initialState } from "../src/session/reducer.js";
import type { Action } from "../src/session/types.js";

function renderImport(dispatchFn: (a: Action) => void = vi.fn()) {
  return render(<ImportStage dispatch={dispatchFn} state={initialState} />);
}

describe("ImportStage", () => {
  it("renders the text area", () => {
    renderImport();
    expect(screen.getByRole("textbox")).toBeDefined();
  });

  it("renders the Load cache-flush-drill button", () => {
    renderImport();
    expect(screen.getByText("Load cache-flush-drill")).toBeDefined();
  });

  it("renders the Load db-failover-drill button", () => {
    renderImport();
    expect(screen.getByText("Load db-failover-drill")).toBeDefined();
  });

  it("'Review steps' is disabled when text area is empty", () => {
    renderImport();
    const btn = screen.getByText("Review steps").closest("button");
    expect(btn).not.toBeNull();
    expect((btn as HTMLButtonElement).disabled).toBe(true);
  });

  it("clicking 'Load cache-flush-drill' dispatches LOAD_FIXTURE", async () => {
    const dispatch = vi.fn();
    renderImport(dispatch);
    const user = userEvent.setup();
    await user.click(screen.getByText("Load cache-flush-drill"));
    expect(dispatch).toHaveBeenCalledWith({
      type: "LOAD_FIXTURE",
      fixtureId: "cache-flush-drill",
    });
  });

  it("clicking 'Load db-failover-drill' dispatches LOAD_FIXTURE", async () => {
    const dispatch = vi.fn();
    renderImport(dispatch);
    const user = userEvent.setup();
    await user.click(screen.getByText("Load db-failover-drill"));
    expect(dispatch).toHaveBeenCalledWith({
      type: "LOAD_FIXTURE",
      fixtureId: "db-failover-drill",
    });
  });

  it("clicking 'Review steps' dispatches SUBMIT_IMPORT when text is present", async () => {
    const dispatch = vi.fn();
    const state = { ...initialState, rawText: "## Step one\nbody" };
    render(<ImportStage dispatch={dispatch} state={state} />);
    const user = userEvent.setup();
    await user.click(screen.getByText("Review steps"));
    expect(dispatch).toHaveBeenCalledWith({ type: "SUBMIT_IMPORT" });
  });
});
