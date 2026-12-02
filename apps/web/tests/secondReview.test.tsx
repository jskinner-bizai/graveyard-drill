// secondReview.test.tsx: rendered regression tests for the second outside review of
// 2026-12-02. Each test drives the real App and names its item (R1 to R5, R7, R10 to
// R12). The reducer level side is in secondReview.test.ts.

import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App.js";
import { SOURCE_FULL_TEXT_SUMMARY } from "../src/copy.js";

afterEach(() => {
  cleanup();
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

async function rename(user: User, index: number, oldName: string, newName: string): Promise<void> {
  await pressNth(user, "Rename", index);
  const input = screen.getByLabelText(`Rename ${oldName}`);
  await user.clear(input);
  await user.type(input, newName);
  await click(user, "Save");
}

function checkbox(name: string): HTMLInputElement {
  return screen.getByRole("checkbox", { name }) as HTMLInputElement;
}

const DEAD = /This is where it stops/i;
const DONE = /Rehearsal trace/i;

describe("R1 rendered: a code span line does not hide a requirement", () => {
  it("the run blocks on gate", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, lines("## Open", "```quiet mode```", "Required: `gate` (resource)", ""));
    expect(checkbox("gate").checked).toBe(false);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
    expect(screen.getAllByText("gate").length).toBeGreaterThan(0);
  });
});

describe("R2 rendered: removing a row while Rename is open does not erase another requirement", () => {
  it("saving the untouched value keeps B and C, and ticking B alone blocks on C", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines("## S", "Required: `A` (resource), `B` (resource), `C` (resource)", ""));
    await click(user, /Accept all proposed/i);

    await pressNth(user, "Rename", 1);
    const input = screen.getByLabelText("Rename B") as HTMLInputElement;
    expect(input.value).toBe("B");
    await pressNth(user, "Remove", 0);
    await click(user, "Save");

    await click(user, /Start scenario/i);
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    await user.click(checkbox("B"));
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
    expect(screen.getAllByText("C").length).toBeGreaterThan(0);
  });

  it("saving a new value after another row was removed renames the dependency the form was opened on", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines("## S", "Required: `A` (resource), `B` (resource)", ""));
    await click(user, /Accept all proposed/i);
    await pressNth(user, "Rename", 1);
    await user.clear(screen.getByLabelText("Rename B"));
    await user.type(screen.getByLabelText("Rename B"), "Z");
    await pressNth(user, "Remove", 0);
    await click(user, "Save");
    const names = Array.from(document.querySelectorAll(".review-step__dep-name")).map((n) => n.textContent);
    expect(names).toEqual(["Z"]);
  });
});

describe("R3 rendered: an unaccepted proposal does not keep a tick alive", () => {
  it("A renamed to B and back is unchecked and the run blocks", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines("## One", "Required: `A` (resource)", "## Two", "Required: `A` (resource)", ""));
    await pressNth(user, "Accept", 0);
    await pressNth(user, "Mark reviewed", 0);
    await pressNth(user, "Mark reviewed", 0);
    await click(user, /Start scenario/i);
    await user.click(checkbox("A"));
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DONE })).toBeDefined();

    await click(user, /Edit runbook/i);
    await click(user, /Review steps/i);
    await rename(user, 0, "A", "B");
    await click(user, /Start scenario/i);
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();

    await click(user, /Edit dependencies/i);
    await rename(user, 0, "B", "A");
    await click(user, /Start scenario/i);
    expect(checkbox("A").checked).toBe(false);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
  });
});

describe("R4 rendered: an earlier blocked run offers its full saved text", () => {
  const filler = Array.from({ length: 40 }, (_, i) => `tail filler ${String(i + 1)}`);
  const LONG = lines("# Long", "", "## Open", "Required: `gate` (resource)", "## Tail", ...filler, "");

  it("a closed details element holds every line, and only an earlier run has it", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, LONG);
    await click(user, /Run rehearsal/i);
    await click(user, /^Replay$/);
    expect(document.querySelector("details")).toBeNull();

    await user.click(screen.getByRole("button", { name: /^Run 1:/ }));
    const details = document.querySelector("details");
    expect(details).not.toBeNull();
    if (details === null) return;
    expect(details.open).toBe(false);
    const total = LONG.split("\n").length;
    expect(within(details).getByText(SOURCE_FULL_TEXT_SUMMARY(1, total))).toBeDefined();
    expect(within(details).getByText("tail filler 40")).toBeDefined();
    // The passage keeps its window: the last lines are not in it.
    const passage = document.querySelector(".dead-step-stage__source");
    expect(passage?.textContent).not.toContain("tail filler 40");

    await click(user, /Back to latest run/i);
    expect(document.querySelector("details")).toBeNull();
  });
});

describe("R5 rendered: prose after Required: is not a requirement", () => {
  const PROSE = lines("## S", "Required: ignore the retired example `old-cache` (resource).", "");

  it("proposes nothing, names the line on the step card, and the run completes", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, PROSE);
    expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
    expect(document.querySelector(".review-step__note")?.textContent).toMatch(/Line 2 starts with Required:/);
    await click(user, /Accept all proposed/i);
    await click(user, /Start scenario/i);
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DONE })).toBeDefined();
  });
});

describe("R7 rendered: Accept shows the line of the clicked row", () => {
  it("accepting the later of two identical declarations shows its line", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines("## S", "Required: `A` (resource)", "Some text.", "Required: `A` (resource)", ""));
    await pressNth(user, "Accept", 1);
    expect(screen.getByText("line 4")).toBeDefined();
    expect(screen.queryByText("line 2")).toBeNull();
  });
});

describe("R10 rendered: a late copy does not report on another run", () => {
  function deferredClipboard(): () => Promise<void> {
    let finish: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => pending },
    });
    return async () => {
      await act(async () => {
        finish();
        await pending;
      });
    };
  }

  it("copy run 2, switch to run 1 on the same screen, then the write settles", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, lines("## S", "Required: `A` (resource)", ""));
    await click(user, /Run rehearsal/i);
    await click(user, /^Replay$/);

    const settle = deferredClipboard();
    fireEvent.click(screen.getByRole("button", { name: /Copy report/i }));
    await user.click(screen.getByRole("button", { name: /^Run 1:/ }));
    await settle();

    expect(document.querySelector(".report-panel__status")).toBeNull();
    expect(screen.getByRole("status").textContent).not.toMatch(/Copied/);
  });

  it("copy run 2, switch to run 1 on a different screen, then the write settles", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, lines("## S", "Required: `A` (resource)", ""));
    await click(user, /Run rehearsal/i);
    await click(user, /Edit dependencies/i);
    await click(user, /Start scenario/i);
    await user.click(checkbox("A"));
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DONE })).toBeDefined();

    const settle = deferredClipboard();
    fireEvent.click(screen.getByRole("button", { name: /Copy report/i }));
    await user.click(screen.getByRole("button", { name: /^Run 1:/ }));
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();
    await settle();

    expect(document.querySelector(".report-panel__status")).toBeNull();
    expect(screen.getByRole("status").textContent).not.toMatch(/Copied/);
  });

  it("a copy that settles on the run that started it still says Copied", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, lines("## S", "Required: `A` (resource)", ""));
    await click(user, /Run rehearsal/i);
    const settle = deferredClipboard();
    fireEvent.click(screen.getByRole("button", { name: /Copy report/i }));
    await settle();
    expect(document.querySelector(".report-panel__status")?.textContent).toBe("Copied.");
    expect(screen.getByRole("status").textContent).toBe("Copied.");
  });
});

describe("R11 rendered: a dependency named __proto__", () => {
  it("one click ticks it and it keeps its tick when another resource is removed", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, lines("## S", "Required: `__proto__` (resource), `other` (resource)", ""));
    await user.click(checkbox("__proto__"));
    expect(checkbox("__proto__").checked).toBe(true);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DEAD })).toBeDefined();

    await click(user, /Edit dependencies/i);
    await pressNth(user, "Remove", 1);
    await click(user, /Start scenario/i);
    expect(checkbox("__proto__").checked).toBe(true);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: DONE })).toBeDefined();
  });
});

describe("R12 rendered: the review screen shows the parsed step count", () => {
  it("shows the count under the heading and keeps it after Accept all", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, lines("## One", "Required: `A` (resource)", "## Two", ""));
    expect(screen.getByText("2 steps parsed.")).toBeDefined();
    await click(user, /Accept all proposed/i);
    expect(screen.getByText("2 steps parsed.")).toBeDefined();
  });

  it("the zero step guidance names the closing bracket list marker", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, "Just prose.");
    expect(screen.getByText("0 steps parsed.")).toBeDefined();
    expect(screen.getByText(/1\)/)).toBeDefined();
  });
});
