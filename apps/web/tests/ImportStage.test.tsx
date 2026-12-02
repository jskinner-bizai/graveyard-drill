// ImportStage.test.tsx: component tests for the import stage.

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ImportStage } from "../src/stages/ImportStage.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { cacheFlushRaw } from "../src/fixtures.js";
import type { Action, SessionState } from "../src/session/types.js";

function renderImport(dispatchFn: (a: Action) => void = vi.fn()) {
  return render(<ImportStage dispatch={dispatchFn} state={initialState} />);
}

// A parsed runbook with the user back on the import screen, as after Edit runbook.
function parsedAndBackOnImport(): SessionState {
  let s = reduce(initialState, { type: "SET_RAW_TEXT", text: cacheFlushRaw });
  s = reduce(s, { type: "SUBMIT_IMPORT" });
  return reduce(s, { type: "RETURN_TO_IMPORT" });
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

describe("ImportStage revision line", () => {
  it("shows the revision id and the step count while the text is the text of the revision", () => {
    const state = parsedAndBackOnImport();
    const revisionId = state.parsed?.revisionId ?? "";
    expect(revisionId).not.toBe("");
    render(<ImportStage dispatch={vi.fn()} state={state} />);
    expect(screen.getByText(`Revision: ${revisionId}`)).toBeDefined();
    expect(screen.getByText("4 steps found.")).toBeDefined();
    expect(screen.queryByText(/has changed since/)).toBeNull();
  });

  it("shows no revision line before anything has been parsed", () => {
    const state = { ...initialState, rawText: "## Step one\nbody" };
    const { container } = render(<ImportStage dispatch={vi.fn()} state={state} />);
    expect(container.querySelector(".import-stage__meta")).toBeNull();
  });

  it("replaces the revision id and step count with a changed-text line once the text differs", () => {
    const parsedState = parsedAndBackOnImport();
    const revisionId = parsedState.parsed?.revisionId ?? "";
    const edited = reduce(parsedState, {
      type: "SET_RAW_TEXT",
      text: `${parsedState.rawText}\nOne more sentence.\n`,
    });
    const { container } = render(<ImportStage dispatch={vi.fn()} state={edited} />);
    const meta = container.querySelector(".import-stage__meta");
    expect(meta?.textContent).toBe(
      `The text has changed since revision ${revisionId}. It will be read again on Review steps.`
    );
    expect(screen.queryByText(/^Revision:/)).toBeNull();
    expect(screen.queryByText(/steps? found/)).toBeNull();
  });

  it("shows the revision line again when the text is changed back", () => {
    const parsedState = parsedAndBackOnImport();
    const original = parsedState.rawText;
    let state = reduce(parsedState, { type: "SET_RAW_TEXT", text: `${original}x` });
    state = reduce(state, { type: "SET_RAW_TEXT", text: original });
    render(<ImportStage dispatch={vi.fn()} state={state} />);
    expect(screen.getByText(/^Revision: /)).toBeDefined();
    expect(screen.queryByText(/has changed since/)).toBeNull();
  });
});
