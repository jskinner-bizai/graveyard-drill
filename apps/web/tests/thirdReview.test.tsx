// thirdReview.test.tsx: rendered regression tests for the third outside review of
// 2026-12-02. Each P1 test drives the real App through the exact sequence from the
// review. The reducer level side is in thirdReview.test.ts.

import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App.js";
import { ReviewStage } from "../src/stages/ReviewStage.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { REVIEW_MARKED_REQUIRED, REVIEW_UNCLOSED_FENCE } from "../src/copy.js";
import type { SessionState } from "../src/session/types.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;

function lines(...parts: string[]): string {
  return parts.join("\n");
}

function setText(text: string): void {
  fireEvent.change(screen.getByLabelText(/Runbook text/i), { target: { value: text } });
}

async function click(user: User, name: RegExp | string): Promise<void> {
  await user.click(screen.getByRole("button", { name }));
}

async function toReview(user: User, text: string): Promise<void> {
  setText(text);
  await click(user, /Review steps/i);
}

async function toScenario(user: User, text: string): Promise<void> {
  await toReview(user, text);
  await click(user, /Accept all proposed/i);
  await click(user, /Start scenario/i);
}

async function pressNth(user: User, name: string, index: number): Promise<void> {
  const button = screen.getAllByRole("button", { name })[index];
  if (button === undefined) throw new Error(`no ${name} button at index ${String(index)}`);
  await user.click(button);
}

function checkbox(name: string): HTMLInputElement {
  return screen.getByRole("checkbox", { name }) as HTMLInputElement;
}

const DEAD = /This is where it stops/i;
const DONE = /Rehearsal trace/i;

describe("S1 rendered: an open proposal does not carry an old tick through a changed import", () => {
  it("A ticked and run, then A and B with only B accepted, then A accepted: the run blocks on A", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, lines("## One", "Required: `A` (resource)", ""));
    await user.click(checkbox("A"));
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DONE })).toBeDefined();

    await click(user, /Edit runbook/i);
    setText(lines("## One", "Required: `A` (resource), `B` (resource)", ""));
    await click(user, /Review steps/i);
    // Open rows are A and B in that order. Accept B only, then mark the step reviewed.
    await pressNth(user, "Accept", 1);
    await pressNth(user, "Mark reviewed", 0);
    await click(user, /Start scenario/i);
    expect(screen.queryByRole("checkbox", { name: "A" })).toBeNull();
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
    expect(screen.getAllByText("B").length).toBeGreaterThan(0);

    await click(user, /Edit dependencies/i);
    await pressNth(user, "Accept", 0);
    await click(user, /Start scenario/i);
    expect(checkbox("A").checked).toBe(false);
    await user.click(checkbox("B"));
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
    expect(screen.getAllByText("A").length).toBeGreaterThan(0);
  });
});

describe("S2 rendered: a fixture sample scenario does not confirm a different document", () => {
  it("Load db-failover-drill, replace the text, review, accept all, start, run: it blocks", async () => {
    const user = userEvent.setup();
    render(<App />);
    await click(user, /Load db-failover-drill/i);
    await toReview(
      user,
      lines("## Different on-call runbook", "Required: `replica-host-reachable` (resource)", "")
    );
    await click(user, /Accept all proposed/i);
    await click(user, /Start scenario/i);
    expect(checkbox("replica-host-reachable").checked).toBe(false);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
    expect(screen.getAllByText("replica-host-reachable").length).toBeGreaterThan(0);
  });

  it("the README walk holds: blocked at step three with the sample ticks, then blocked again on the new name", async () => {
    const user = userEvent.setup();
    render(<App />);
    await click(user, /Load cache-flush-drill/i);
    await click(user, /Review steps/i);
    await click(user, /Accept all proposed/i);
    await click(user, /Start scenario/i);
    expect(checkbox("cache-host-reachable").checked).toBe(true);
    expect(checkbox("app-read-only-mode").checked).toBe(true);
    expect(checkbox("ops-team-notified").checked).toBe(true);
    expect(checkbox("cache-flush-permission").checked).toBe(false);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
    expect(screen.getByRole("heading", { level: 3, name: /flush permission/i })).toBeDefined();

    await click(user, /Edit runbook/i);
    const box = screen.getByLabelText(/Runbook text/i) as HTMLTextAreaElement;
    const edited = box.value.replace("`cache-flush-permission` (resource)", "`flush-approval` (resource)");
    expect(edited).not.toBe(box.value);
    setText(edited);
    await click(user, /Review steps/i);
    await click(user, /Accept all proposed/i);
    await click(user, /Start scenario/i);
    expect(checkbox("cache-host-reachable").checked).toBe(true);
    expect(checkbox("ops-team-notified").checked).toBe(true);
    expect(checkbox("flush-approval").checked).toBe(false);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
    expect(screen.getAllByText("flush-approval").length).toBeGreaterThan(0);
  });

  it("the db-failover walk still completes", async () => {
    const user = userEvent.setup();
    render(<App />);
    await click(user, /Load db-failover-drill/i);
    await click(user, /Review steps/i);
    await click(user, /Accept all proposed/i);
    await click(user, /Start scenario/i);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DONE })).toBeDefined();
  });
});

describe("S3 rendered: names are trimmed and an untouched Save changes nothing", () => {
  const SPACED = lines("## Open", "Required: `gate` (resource), `gate ` (resource)", "");

  it("one row for gate, and an untouched Save keeps it unchecked so the run blocks", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, SPACED);
    await click(user, /Accept all proposed/i);
    expect(document.querySelectorAll(".review-step__dep-name")).toHaveLength(1);
    await pressNth(user, "Rename", 0);
    await click(user, "Save");
    expect(document.querySelectorAll(".review-step__dep-name")).toHaveLength(1);
    await click(user, /Start scenario/i);
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
  });

  it("saving a value that is the same name once trimmed closes the form and dispatches nothing", async () => {
    let state: SessionState = reduce(initialState, { type: "SET_RAW_TEXT", text: lines("## S", "Required: `A` (resource)", "") });
    state = reduce(state, { type: "SUBMIT_IMPORT" });
    state = reduce(state, { type: "ACCEPT_ALL_PROPOSALS" });
    const dispatch = vi.fn();
    render(<ReviewStage dispatch={dispatch} state={state} />);
    const user = userEvent.setup();
    await pressNth(user, "Rename", 0);
    await user.type(screen.getByLabelText("Rename A"), "   ");
    await click(user, "Save");
    expect(dispatch).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Rename A")).toBeNull();
  });
});

describe("S5 rendered: a fence that opens after a list marker does not hide the next step", () => {
  it("Release is a step and the run blocks on gate", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(
      user,
      lines("## Prepare", "- ~~~text", "  example", "  ~~~", "## Release", "Required: `gate` (resource)", "")
    );
    expect(checkbox("gate").checked).toBe(false);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
    expect(screen.getByRole("heading", { level: 3, name: /Release/ })).toBeDefined();
  });
});

describe("S4 rendered: a no-break space after a fence line does not hide the next requirement", () => {
  it("the run blocks on gate", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, lines("## Open", "~~~example", "~~~\u00A0", "~~~", "Required: `gate` (resource)"));
    expect(checkbox("gate").checked).toBe(false);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
  });
});

describe("S6 rendered: a fence left open is named above the step list", () => {
  it("says which line opened it, above the steps, and says nothing for a closed fence", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines("## Open", "```text", "Required: `gate` (resource)", ""));
    const note = document.querySelector(".review-stage__fence-note");
    expect(note?.textContent).toBe(REVIEW_UNCLOSED_FENCE(2));
    const list = document.querySelector(".review-steps");
    expect(note).not.toBeNull();
    expect(list).not.toBeNull();
    if (note === null || list === null) return;
    expect(note.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    cleanup();
    render(<App />);
    await toReview(user, lines("## Open", "```text", "x", "```", "Required: `gate` (resource)", ""));
    expect(document.querySelector(".review-stage__fence-note")).toBeNull();
  });
});

describe("S7 rendered: a no-break space after the colon is still a requirement", () => {
  it("blocks on gate when unchecked and shows no malformed note", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, lines("## Open", "Required:\u00A0`gate` (resource)", ""));
    expect(document.querySelector(".review-step__note")).toBeNull();
    expect(checkbox("gate").checked).toBe(false);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
  });
});

describe("S8 rendered: Required after a quote marker is named, not dropped", () => {
  it("shows the marked note and proposes nothing", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines("## Deploy", "> Required: `x` (resource)", ""));
    expect(document.querySelector(".review-step__note")?.textContent).toBe(REVIEW_MARKED_REQUIRED(2));
    expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
  });

  it("an indented Required line under a list item step is a requirement", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, lines("- Deploy", "  Required: `x` (resource)", ""));
    expect(checkbox("x").checked).toBe(false);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
  });
});

describe("S10 rendered: only the latest copy action may report", () => {
  function sequencedClipboard(): Array<{ resolve: () => void; reject: (e: Error) => void }> {
    const settlers: Array<{ resolve: () => void; reject: (e: Error) => void }> = [];
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: () =>
          new Promise<void>((resolve, reject) => {
            settlers.push({ resolve, reject });
          }),
      },
    });
    return settlers;
  }

  async function settle(fn: () => void): Promise<void> {
    await act(async () => {
      fn();
      await Promise.resolve();
      await Promise.resolve();
    });
  }

  it("copy twice, the second succeeds, then the first fails: Copied. stays", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, lines("## S", "Required: `A` (resource)", ""));
    await click(user, /Run rehearsal/i);
    const settlers = sequencedClipboard();
    fireEvent.click(screen.getByRole("button", { name: /Copy report/i }));
    fireEvent.click(screen.getByRole("button", { name: /Copy report/i }));
    expect(settlers).toHaveLength(2);
    await settle(() => settlers[1]?.resolve());
    expect(document.querySelector(".report-panel__status")?.textContent).toBe("Copied.");
    await settle(() => settlers[0]?.reject(new Error("denied")));
    expect(document.querySelector(".report-panel__status")?.textContent).toBe("Copied.");
    expect(screen.getByRole("status").textContent).toBe("Copied.");
  });

  it("a copy started on run 2, then run 1 and back to run 2, then settled, reports nothing", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, lines("## S", "Required: `A` (resource)", ""));
    await click(user, /Run rehearsal/i);
    await click(user, /^Replay$/);
    const settlers = sequencedClipboard();
    fireEvent.click(screen.getByRole("button", { name: /Copy report/i }));
    await user.click(screen.getByRole("button", { name: /^Run 1:/ }));
    await click(user, /Back to latest run/i);
    await settle(() => settlers[0]?.resolve());
    expect(document.querySelector(".report-panel__status")).toBeNull();
    expect(screen.getByRole("status").textContent).not.toMatch(/Copied/);
  });
});
