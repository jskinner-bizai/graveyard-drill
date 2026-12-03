// sixthReview.test.tsx: rendered side of the sixth outside review of 2026-12-02 (W2,
// T-W28). Every button on every stage against the reducer: a button is enabled exactly
// when the reducer accepts its action in that state (US-W1.12). Each case fails on the
// code as it was at fed52c5. The reducer level side is in sixthReview.test.ts.

import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import { ImportStage } from "../src/stages/ImportStage.js";
import { ReviewStage } from "../src/stages/ReviewStage.js";
import { ScenarioStage } from "../src/stages/ScenarioStage.js";
import { RehearsalStage } from "../src/stages/RehearsalStage.js";
import { DeadStepStage } from "../src/stages/DeadStepStage.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { selectViewedEntry } from "../src/session/selectors.js";
import {
  DEAD_BTN_EDIT_DEPS,
  DEAD_BTN_REPLAY,
  REHEARSAL_BTN_REPLAY,
  REPORT_BTN_COPY,
  REPORT_BTN_EXPORT,
  REVIEW_BTN_ADD,
} from "../src/copy.js";
import type { Action, SessionState } from "../src/session/types.js";

afterEach(() => {
  cleanup();
});

function dispatchAll(state: SessionState, ...actions: Action[]): SessionState {
  return actions.reduce(reduce, state);
}

const DOC = "## Deploy\nRequired: `gate` (resource)";

// The screen App shows for a state.
function renderStage(state: SessionState, dispatch: (a: Action) => void): HTMLElement {
  const props = { dispatch, state };
  switch (state.stage) {
    case "import":
      return render(<ImportStage {...props} />).container;
    case "review":
      return render(<ReviewStage {...props} />).container;
    case "scenario":
      return render(<ScenarioStage {...props} />).container;
    default: {
      const blocked = selectViewedEntry(state)?.trace.outcome === "blocked";
      return blocked
        ? render(<DeadStepStage {...props} onAnnounce={vi.fn()} />).container
        : render(<RehearsalStage {...props} onAnnounce={vi.fn()} />).container;
    }
  }
}

// The buttons that dispatch, in document order. The report buttons copy and download
// and dispatch nothing; jsdom has no clipboard, so they are left out.
function dispatchingButtons(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll("button")).filter((b) => {
    const text = b.textContent ?? "";
    return text !== REPORT_BTN_COPY && text !== REPORT_BTN_EXPORT;
  });
}

function byText(container: HTMLElement, text: string): HTMLButtonElement | null {
  return Array.from(container.querySelectorAll("button")).find((b) => b.textContent === text) ?? null;
}

// States of every stage, reached the way a user does, plus the states the review built by
// dispatching straight at the reducer (an editor text that differs from the parsed text
// off the import stage, a blank editor text on a result, a parse without its text).
function states(): Array<{ label: string; state: SessionState }> {
  const importText = reduce(initialState, { type: "SET_RAW_TEXT", text: DOC });
  const review = reduce(importText, { type: "SUBMIT_IMPORT" });
  const reviewed = reduce(review, { type: "ACCEPT_ALL_PROPOSALS" });
  const scenario = reduce(reviewed, { type: "ADVANCE_TO_SCENARIO" });
  const blocked = reduce(scenario, { type: "RUN_REHEARSAL" });
  const completed = dispatchAll(
    scenario,
    { type: "TOGGLE_RESOURCE", name: "gate" },
    { type: "RUN_REHEARSAL" }
  );
  const twoRuns = dispatchAll(completed, { type: "REPLAY" }, { type: "SELECT_HISTORY_ENTRY", runNumber: 1 });
  const editedOnImport = dispatchAll(completed, { type: "RETURN_TO_IMPORT" }, { type: "SET_RAW_TEXT", text: "## B" });
  const noSteps = dispatchAll(initialState, { type: "SET_RAW_TEXT", text: "Prose." }, { type: "SUBMIT_IMPORT" });
  const oldShape: Partial<SessionState> = { ...blocked };
  delete oldShape.parsedText;
  return [
    { label: "import, empty", state: initialState },
    { label: "import, text", state: importText },
    { label: "import, edited after a run", state: editedOnImport },
    { label: "review, unreviewed", state: review },
    { label: "review, reviewed", state: reviewed },
    { label: "review, no steps", state: noSteps },
    { label: "scenario", state: scenario },
    { label: "rehearsal, completed", state: completed },
    { label: "dead step", state: blocked },
    { label: "an earlier run viewed", state: twoRuns },
    { label: "review, editor text differs", state: { ...reviewed, rawText: "## B" } },
    { label: "scenario, editor text differs", state: { ...scenario, rawText: "## B" } },
    { label: "rehearsal, editor text differs", state: { ...completed, rawText: "## B" } },
    { label: "dead step, editor text blank", state: { ...blocked, rawText: "" } },
    { label: "dead step, a parse without its text", state: oldShape as SessionState },
  ];
}

describe("W2: every enabled button does something", () => {
  for (const { label, state } of states()) {
    it(`${label}: each enabled button dispatches an action the reducer accepts`, () => {
      const count = dispatchingButtons(renderStage(state, vi.fn())).length;
      cleanup();
      for (let i = 0; i < count; i++) {
        const sent: Action[] = [];
        const container = renderStage(state, (a) => sent.push(a));
        const button = dispatchingButtons(container)[i];
        if (button !== undefined && !button.disabled) {
          fireEvent.click(button);
          for (const action of sent) {
            expect(reduce(state, action), `${label}: ${button.textContent ?? ""} sent ${action.type}`).not.toBe(state);
          }
        }
        cleanup();
      }
    });
  }
});

describe("W2: a button is enabled exactly when the reducer accepts its action", () => {
  // The buttons whose action is fixed, found by id or by their text.
  const FIXED: Array<{ find: (c: HTMLElement) => HTMLButtonElement | null; action: Action }> = [
    { find: (c) => c.querySelector<HTMLButtonElement>("#submit-import"), action: { type: "SUBMIT_IMPORT" } },
    { find: (c) => c.querySelector<HTMLButtonElement>("#accept-all-proposals"), action: { type: "ACCEPT_ALL_PROPOSALS" } },
    { find: (c) => c.querySelector<HTMLButtonElement>("#advance-to-scenario"), action: { type: "ADVANCE_TO_SCENARIO" } },
    { find: (c) => c.querySelector<HTMLButtonElement>("#run-rehearsal"), action: { type: "RUN_REHEARSAL" } },
    { find: (c) => byText(c, REHEARSAL_BTN_REPLAY), action: { type: "REPLAY" } },
    { find: (c) => byText(c, DEAD_BTN_REPLAY), action: { type: "REPLAY" } },
    { find: (c) => byText(c, DEAD_BTN_EDIT_DEPS), action: { type: "RETURN_TO_REVIEW" } },
  ];

  for (const { label, state } of states()) {
    it(`${label}: disabled means refused, enabled means accepted`, () => {
      const container = renderStage(state, vi.fn());
      for (const { find, action } of FIXED) {
        const button = find(container);
        if (button === null) continue;
        const accepted = reduce(state, action) !== state;
        expect(button.disabled, `${label}: ${action.type}`).toBe(!accepted);
      }
    });
  }

  it("the review cases: Start, Run and Replay are disabled while the editor text differs", () => {
    const all = states();
    const find = (l: string): SessionState => {
      const hit = all.find((s) => s.label === l);
      if (hit === undefined) throw new Error("test setup");
      return hit.state;
    };
    const review = renderStage(find("review, editor text differs"), vi.fn());
    expect(review.querySelector<HTMLButtonElement>("#advance-to-scenario")?.disabled).toBe(true);
    cleanup();
    const scenario = renderStage(find("scenario, editor text differs"), vi.fn());
    expect(scenario.querySelector<HTMLButtonElement>("#run-rehearsal")?.disabled).toBe(true);
    cleanup();
    const result = renderStage(find("rehearsal, editor text differs"), vi.fn());
    expect(byText(result, REHEARSAL_BTN_REPLAY)?.disabled).toBe(true);
    cleanup();
    const blank = renderStage(find("dead step, editor text blank"), vi.fn());
    expect(byText(blank, DEAD_BTN_EDIT_DEPS)?.disabled).toBe(true);
    expect(byText(blank, DEAD_BTN_REPLAY)?.disabled).toBe(true);
  });

  it("the Add button is enabled only for a name the reducer would add", () => {
    const state = dispatchAll(initialState, { type: "SET_RAW_TEXT", text: DOC }, { type: "SUBMIT_IMPORT" }, { type: "ACCEPT_ALL_PROPOSALS" });
    const sent: Action[] = [];
    const container = renderStage(state, (a) => sent.push(a));
    const add = byText(container, REVIEW_BTN_ADD);
    const input = container.querySelector<HTMLInputElement>(".review-step__add-form input[type=text]");
    if (add === null || input === null) throw new Error("test setup");
    expect(add.disabled).toBe(true);
    fireEvent.change(input, { target: { value: "   " } });
    expect(add.disabled).toBe(true);
    // gate is already confirmed on the step as a resource.
    fireEvent.change(input, { target: { value: " gate " } });
    expect(add.disabled).toBe(true);
    fireEvent.change(input, { target: { value: "new-name" } });
    expect(add.disabled).toBe(false);
    fireEvent.click(add);
    expect(sent).toEqual([{ type: "ADD_DEPENDENCY", stepId: "step-1", dep: { name: "new-name", kind: "resource" } }]);
    const action = sent[0];
    if (action === undefined) throw new Error("test setup");
    expect(reduce(state, action)).not.toBe(state);
  });
});
