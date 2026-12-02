// DeadStepStage.test.tsx: component tests for the dead-step panel.

import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DeadStepStage } from "../src/stages/DeadStepStage.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { planWalk } from "../src/components/walkPlan.js";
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

describe("DeadStepStage sentences", () => {
  it("names the step number, the title and the lines, and counts the missing dependency", () => {
    const state = runToDeadStep();
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />
    );
    expect(container.querySelector(".dead-step-stage__step-info")?.textContent).toBe(
      "Step 3, Obtain flush permission from the on-call lead (lines 33-39), could not proceed. 1 missing dependency."
    );
  });

  it("announces the blocked step with its number", () => {
    const state = runToDeadStep();
    const onAnnounce = vi.fn();
    render(<DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={onAnnounce} />);
    expect(onAnnounce).toHaveBeenCalledTimes(1);
    expect(onAnnounce).toHaveBeenCalledWith(
      "Rehearsal blocked at step 3, Obtain flush permission from the on-call lead. 1 missing dependency."
    );
  });
});

function beat(el: Element | null | undefined): string {
  if (!(el instanceof HTMLElement)) throw new Error("expected an element");
  return el.style.getPropertyValue("--walk-step");
}

describe("DeadStepStage walk", () => {
  it("plays only when asked: no walk class by default, the step positions are still set", () => {
    const state = runToDeadStep();
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />
    );
    const root = container.firstElementChild;
    expect(root?.classList.contains("dead-step-stage")).toBe(true);
    expect(root?.classList.contains("graveyard-walk")).toBe(false);
    expect(beat(container.querySelector(".step-marker"))).toBe("0");
  });

  it("puts the walk class and the beat length on the stage root when the walk is on", () => {
    const state = runToDeadStep();
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const root = container.firstElementChild;
    expect(root?.classList.contains("graveyard-walk")).toBe(true);
    expect((root as HTMLElement).style.getPropertyValue("--walk-beat")).toBe("650ms");
  });

  it("walks the stones in order to the blocked one, and the later stones settle after it", () => {
    const state = runToDeadStep();
    const plan = planWalk(4, 2);
    expect(plan.stoneSteps).toEqual([0, 1, 2, 4]);
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const markers = Array.from(container.querySelectorAll(".step-marker"));
    expect(markers.map((m) => m.getAttribute("aria-label"))).toEqual([
      "Step 1: Check current cache hit rate (passed)",
      "Step 2: Enable read-only mode on the application (passed)",
      "Step 3: Obtain flush permission from the on-call lead (blocked)",
      "Step 4: Flush the cache (not reached)",
    ]);
    expect(markers.map(beat)).toEqual(["0", "1", "2", "4"]);
  });

  it("draws each thread in the beat of the stone below it and snaps the one under the blocked stone", () => {
    const state = runToDeadStep();
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const threads = Array.from(container.querySelectorAll(".thread-line"));
    expect(threads.map((t) => t.className)).toEqual([
      "thread-line thread-line--satisfied",
      "thread-line thread-line--satisfied",
      "thread-line thread-line--broken",
    ]);
    expect(threads.map(beat)).toEqual(["1", "2", "3"]);
    // The crack draws one beat after the blocked stone, so it is a pathLength 1 stroke.
    expect(container.querySelector(".step-marker__crack")?.getAttribute("pathLength")).toBe("1");
  });

  it("brings the dead step panel and the ghost nodes in after the snap", () => {
    const state = runToDeadStep();
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const panel = container.querySelector(".dead-step-stage__detail");
    expect(panel?.classList.contains("walk-in")).toBe(true);
    expect(beat(panel)).toBe("4");
    const ghostWrapper = container.querySelector(".ghost-node")?.closest(".walk-in");
    expect(beat(ghostWrapper)).toBe("4");
  });

  it("brings the result heading in with the dead step panel, so the ending is not stated early", () => {
    const state = runToDeadStep();
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const heading = screen.getByRole("heading", { level: 2, name: "This is where it stops." });
    expect(heading.classList.contains("stage-heading")).toBe(true);
    expect(heading.classList.contains("walk-in")).toBe(true);
    // Blocked at step 3 of 4: k is 2, so the panel and the heading are at beat k + 2.
    const panel = container.querySelector(".dead-step-stage__detail");
    expect(beat(heading)).toBe("4");
    expect(beat(heading)).toBe(beat(panel));
    expect(beat(heading)).toBe(String(planWalk(4, 2).tailStep));
    // The stones are earlier than the heading, so the walk is on screen before it.
    const markers = Array.from(container.querySelectorAll(".step-marker"));
    expect(Number(beat(markers[2]))).toBeLessThan(Number(beat(heading)));
    // It is the first element of the stage in the DOM, with its text from the first render.
    expect(container.firstElementChild?.firstElementChild).toBe(heading);
    expect(heading.textContent).toBe("This is where it stops.");
  });

  it("shows the heading at once when the walk is off: no walk class, so no rule applies to it", () => {
    const state = runToDeadStep();
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} />
    );
    const root = container.firstElementChild;
    expect(root?.classList.contains("graveyard-walk")).toBe(false);
    const heading = screen.getByRole("heading", { level: 2, name: "This is where it stops." });
    expect(root?.contains(heading)).toBe(true);
    // Every walk.css rule is scoped under .graveyard-walk (see walkCss.test.ts).
    expect(heading.closest(".graveyard-walk")).toBeNull();
  });

  it("gives an older run its heading at once, as it does not walk", () => {
    let state = runToDeadStep();
    state = reduce(state, { type: "REPLAY" });
    state = reduce(state, { type: "SELECT_HISTORY_ENTRY", runNumber: 1 });
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk={false} />
    );
    expect(container.querySelector(".graveyard-walk")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "This is where it stops." })).toBeDefined();
  });

  it("gives each trace entry the beat of its step, in order", () => {
    const state = runToDeadStep();
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const items = Array.from(container.querySelectorAll(".trace-list__item"));
    expect(items).toHaveLength(state.history[0]?.trace.entries.length ?? -1);
    const beats = items.map((li) => Number(beat(li)));
    expect(beats[0]).toBe(0);
    expect(beats[beats.length - 1]).toBe(2);
    expect(beats).toEqual([...beats].sort((a, b) => a - b));
  });

  it("keeps the markers, threads and trace in DOM order, step 1 first", () => {
    const state = runToDeadStep();
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    const path = container.querySelector(".graveyard-layout__path");
    const detail = container.querySelector(".graveyard-layout__detail");
    expect(path).not.toBeNull();
    expect(detail).not.toBeNull();
    // The path column comes before the result column, and the trace sits in the result column.
    expect(
      (path as Element).compareDocumentPosition(detail as Element) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeGreaterThan(0);
    expect(detail?.querySelector(".trace-list")).not.toBeNull();
  });

  it("has all its text, labels and the announcement at once, before any animation could end", () => {
    const state = runToDeadStep();
    const onAnnounce = vi.fn();
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={onAnnounce} walk />
    );
    expect(screen.getByText("Blocked here.")).toBeDefined();
    expect(screen.getAllByText("Not reached").length).toBeGreaterThan(0);
    expect(container.querySelector(".ghost-node__name")?.textContent).toBe("cache-flush-permission");
    expect(screen.getByRole("img", { name: /\(blocked\)/ })).toBeDefined();
    expect(onAnnounce).toHaveBeenCalledTimes(1);
  });

  it("never hides anything from the keyboard: only step positions are inline, no control is animated", async () => {
    const state = runToDeadStep();
    const { container } = render(
      <DeadStepStage dispatch={vi.fn()} state={state} onAnnounce={vi.fn()} walk />
    );
    for (const el of Array.from(container.querySelectorAll("[style]"))) {
      const style = el.getAttribute("style") ?? "";
      expect(style).toMatch(/--walk-(step|beat)/);
      expect(style).not.toMatch(/visibility|display|pointer-events|opacity|tabindex/i);
    }
    expect(container.querySelectorAll(".walk-in button, .walk-in a, .walk-in input")).toHaveLength(0);
    for (const name of ["Edit runbook", "Edit dependencies", "Replay"]) {
      const button = screen.getByRole("button", { name: new RegExp(name) });
      button.focus();
      expect(document.activeElement).toBe(button);
    }
  });
});
