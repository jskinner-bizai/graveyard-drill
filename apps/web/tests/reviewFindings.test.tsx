// reviewFindings.test.tsx: rendered regression tests for the outside review of
// 2026-12-02. Each test drives the real App and fails on the code as it was at d9101ea.
// The reducer level side is in reviewFindings.test.ts.

import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parseRunbook } from "@graveyard-drill/engine";
import App from "../src/App.js";
import { ANNOUNCE_COPY_FAILED, REPORT_STATUS_COPY_FAILED } from "../src/copy.js";

afterEach(() => {
  cleanup();
});

type User = ReturnType<typeof userEvent.setup>;

function lines(...parts: string[]): string {
  return parts.join("\n");
}

const GATE_DOC = lines("# Gate", "", "## Open the gate", "Required: `gate` (resource), `gate` (assumption)", "");
const SINGLE_DOC = lines("# Single", "", "## Use the thing", "Required: `A` (resource)", "");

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

async function rename(user: User, buttonIndex: number, oldName: string, newName: string): Promise<void> {
  const buttons = screen.getAllByRole("button", { name: "Rename" });
  const button = buttons[buttonIndex];
  if (button === undefined) throw new Error("no Rename button at that index");
  await user.click(button);
  const input = screen.getByLabelText(`Rename ${oldName}`);
  await user.clear(input);
  await user.type(input, newName);
  await click(user, "Save");
}

describe("F1 rendered: renaming one dependency leaves the other kind alone", () => {
  it("shows one checkbox per kind, and ticking the resource does not confirm the assumption", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, GATE_DOC);
    await click(user, /Accept all proposed/i);
    await rename(user, 0, "gate", "newgate");
    await click(user, /Start scenario/i);

    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    await user.click(screen.getByRole("checkbox", { name: "newgate" }));
    await click(user, /Run rehearsal/i);

    expect(screen.getByRole("heading", { name: /This is where it stops/i })).toBeDefined();
    expect(screen.getAllByText("gate").length).toBeGreaterThan(0);
  });
});

describe("F2 rendered: a removed dependency does not get an old confirmation back", () => {
  it("renaming A to B and back to A leaves the box for A unticked, and the run blocks", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, SINGLE_DOC);
    await user.click(screen.getByRole("checkbox", { name: "A" }));
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: /Rehearsal trace/i })).toBeDefined();

    await click(user, /Edit runbook/i);
    await click(user, /Review steps/i);
    await rename(user, 0, "A", "B");
    await click(user, /Start scenario/i);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: /This is where it stops/i })).toBeDefined();

    await click(user, /Edit dependencies/i);
    await rename(user, 0, "B", "A");
    await click(user, /Start scenario/i);

    const box = screen.getByRole("checkbox", { name: "A" });
    expect((box as HTMLInputElement).checked).toBe(false);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: /This is where it stops/i })).toBeDefined();
  });
});

describe("F3 rendered: a document with no steps has a way back", () => {
  it("says what counts as a step and returns to the editor with the text kept", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, "Just prose.\nNo headings.");
    expect(screen.getByText(/No steps found/i)).toBeDefined();
    expect(screen.getByText(/heading of level two or three/i)).toBeDefined();
    await click(user, /Edit runbook/i);
    const box = screen.getByLabelText(/Runbook text/i) as HTMLTextAreaElement;
    expect(box.value).toBe("Just prose.\nNo headings.");
  });
});

describe("F4 rendered: Accept all proposed does not restore a discarded proposal", () => {
  it("a removed dependency stays removed", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, SINGLE_DOC);
    await click(user, /Accept all proposed/i);
    await click(user, "Remove");
    await click(user, /Accept all proposed/i);
    expect(document.querySelectorAll(".review-step__dep-name")).toHaveLength(0);
  });
});

describe("F5 rendered: the revision label names the document on screen", () => {
  it("opening run 1 after a later revision shows run 1's revision id, and the import screen drops the bar when the text changes", async () => {
    const user = userEvent.setup();
    render(<App />);
    const doc2 = SINGLE_DOC.replace("# Single", "# Single two");
    const id1 = parseRunbook(SINGLE_DOC).revisionId;
    const id2 = parseRunbook(doc2).revisionId;
    await toScenario(user, SINGLE_DOC);
    await click(user, /Run rehearsal/i);

    await click(user, /Edit runbook/i);
    expect(document.querySelector(".revision-bar")?.textContent).toBe(`Revision: ${id1}`);
    setText(doc2);
    expect(document.querySelector(".revision-bar")).toBeNull();

    await click(user, /Review steps/i);
    await click(user, /Accept all proposed/i);
    await click(user, /Start scenario/i);
    await click(user, /Run rehearsal/i);
    expect(document.querySelector(".revision-bar")?.textContent).toBe(`Revision: ${id2}`);

    await user.click(screen.getByRole("button", { name: /^Run 1:/ }));
    expect(document.querySelector(".revision-bar")?.textContent).toBe(`Revision: ${id1}`);
  });
});

describe("F7 rendered: the source text is on screen where the UI promises it", () => {
  it("the review screen renders the full numbered document", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, SINGLE_DOC);
    expect(screen.getByText("# Single")).toBeDefined();
    expect(screen.getByText("## Use the thing")).toBeDefined();
    expect(screen.getByText("Required: `A` (resource)")).toBeDefined();
  });

  it("an earlier completed run shows its own saved text under the notice", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, SINGLE_DOC);
    await user.click(screen.getByRole("checkbox", { name: "A" }));
    await click(user, /Run rehearsal/i);

    await click(user, /Edit runbook/i);
    setText(SINGLE_DOC.replace("# Single", "# Single two"));
    await click(user, /Review steps/i);
    await click(user, /Accept all proposed/i);
    await click(user, /Start scenario/i);
    await click(user, /Run rehearsal/i);

    await user.click(screen.getByRole("button", { name: /^Run 1:/ }));
    expect(screen.getByText(/Viewing run 1/i)).toBeDefined();
    expect(screen.getByText("# Single")).toBeDefined();
    expect(screen.queryByText("# Single two")).toBeNull();
  });
});

describe("F9 rendered: a repeated outcome is announced again", () => {
  it("two Replays with the same outcome give two different live region nodes with the same sentence", async () => {
    const user = userEvent.setup();
    render(<App />);
    await click(user, /Load db-failover-drill/i);
    await click(user, /Review steps/i);
    await click(user, /Accept all proposed/i);
    await click(user, /Start scenario/i);
    await click(user, /Run rehearsal/i);

    const live = screen.getByRole("status");
    const first = live.firstElementChild;
    expect(first).not.toBeNull();
    const sentence = first?.textContent ?? "";
    expect(sentence).toMatch(/Rehearsal completed/);

    await click(user, /^Replay$/);
    const second = live.firstElementChild;
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
    expect(second?.textContent).toBe(sentence);
  });
});

describe("F10 rendered: switching history entries keeps focus in the page", () => {
  it("opening a blocked run from a completed latest run puts focus on the new result heading", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, SINGLE_DOC);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: /This is where it stops/i })).toBeDefined();

    await click(user, /Edit dependencies/i);
    await click(user, "Remove");
    await click(user, /Start scenario/i);
    await click(user, /Run rehearsal/i);
    expect(screen.getByRole("heading", { name: /Rehearsal trace/i })).toBeDefined();

    await user.click(screen.getByRole("button", { name: /^Run 1:/ }));
    const heading = screen.getByRole("heading", { name: /This is where it stops/i });
    expect(document.activeElement).toBe(heading);
    expect(document.activeElement).not.toBe(document.body);
  });
});

describe("F13 rendered: provenance and the step id", () => {
  it("the confirmed row keeps its source line, and the step card shows the step id", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, SINGLE_DOC);
    expect(screen.getByText("id step-3")).toBeDefined();
    await click(user, /Accept all proposed/i);
    expect(screen.getByText("line 4")).toBeDefined();
  });

  it("the dead step panel shows the step id", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, SINGLE_DOC);
    await click(user, /Run rehearsal/i);
    expect(screen.getByText("id step-3")).toBeDefined();
  });
});

describe("F15 rendered: a failed copy says so", () => {
  async function toCompletedRun(user: User): Promise<void> {
    await click(user, /Load db-failover-drill/i);
    await click(user, /Review steps/i);
    await click(user, /Accept all proposed/i);
    await click(user, /Start scenario/i);
    await click(user, /Run rehearsal/i);
  }

  it("a rejected clipboard write shows that the report can still be downloaded", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toCompletedRun(user);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
    fireEvent.click(screen.getByRole("button", { name: /Copy report/i }));
    await waitFor(() => {
      expect(document.querySelector(".report-panel__status")?.textContent).toBe(REPORT_STATUS_COPY_FAILED);
    });
    expect(screen.getByRole("status").textContent).toBe(ANNOUNCE_COPY_FAILED);
  });

  it("a missing Clipboard API says so too", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toCompletedRun(user);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    fireEvent.click(screen.getByRole("button", { name: /Copy report/i }));
    await waitFor(() => {
      expect(document.querySelector(".report-panel__status")?.textContent).toBe(REPORT_STATUS_COPY_FAILED);
    });
    expect(screen.getByRole("status").textContent).toBe(ANNOUNCE_COPY_FAILED);
  });
});

describe("F17 rendered: the history tag is chronology, aria-current is the selection", () => {
  it("while run 1 is viewed, run 2 is still current and only run 1 has aria-current", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, SINGLE_DOC);
    await click(user, /Run rehearsal/i);
    await click(user, /^Replay$/);

    await user.click(screen.getByRole("button", { name: /^Run 1:/ }));

    const runOne = screen.getByRole("button", { name: /^Run 1:/ });
    const runTwo = screen.getByRole("button", { name: /^Run 2:/ });
    expect(runTwo.closest("li")?.textContent).toContain("(current)");
    expect(runOne.closest("li")?.textContent).toContain("(earlier)");
    expect(runOne.getAttribute("aria-current")).toBe("true");
    expect(runTwo.getAttribute("aria-current")).toBeNull();
  });
});
