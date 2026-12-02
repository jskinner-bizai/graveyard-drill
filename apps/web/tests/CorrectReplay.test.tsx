// CorrectReplay.test.tsx: block, correct the runbook, replay, confirm, through the rendered app.
// Three runs, two revisions. The first run keeps its own snapshot, blocked step and entries.

import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App.js";
import { CORRECTED_CACHE_FLUSH_TEXT } from "./correctedRunbook.js";

// jsdom has no clipboard and no createObjectURL: do not click export or copy.

afterEach(() => {
  cleanup();
});

function text(selector: string): string {
  const el = document.querySelector(selector);
  if (el === null) throw new Error(`nothing matches ${selector}`);
  return el.textContent ?? "";
}

// The revision shown in the bar at the top of the page: the latest parsed document.
function barRevision(): string {
  const match = /Revision:\s*(\S+)/.exec(text(".revision-bar"));
  if (match === null || match[1] === undefined) throw new Error("no revision in the bar");
  return match[1];
}

function ghostNames(): string[] {
  return Array.from(document.querySelectorAll(".ghost-node__name")).map(
    (el) => el.textContent ?? ""
  );
}

function stepTitle(): string {
  return text(".dead-step-stage__step-title");
}

function historyButtons(): HTMLElement[] {
  return screen.getAllByRole("button", { name: /^Run \d+:/ });
}

function checkbox(name: string): HTMLInputElement {
  const box = screen.getByRole("checkbox", { name: new RegExp(`^${name}$`) });
  if (!(box instanceof HTMLInputElement)) throw new Error("not an input");
  return box;
}

describe("correct and replay through the app", () => {
  it("blocks, takes the corrected text, blocks on the new name, completes once it is confirmed", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Point 1: load the fixture, run the sample scenario. Run 1 is blocked.
    await user.click(screen.getByRole("button", { name: /Load cache-flush-drill/i }));
    await user.click(screen.getByRole("button", { name: /Review steps/i }));
    await user.click(screen.getByRole("button", { name: /Accept all proposed/i }));
    await user.click(screen.getByRole("button", { name: /Start scenario/i }));
    await user.click(screen.getByRole("button", { name: /Run rehearsal/i }));

    expect(screen.getByRole("heading", { name: /This is where it stops/i })).toBeDefined();
    expect(stepTitle()).toBe("Obtain flush permission from the on-call lead");
    expect(ghostNames()).toEqual(["cache-flush-permission"]);
    expect(historyButtons()).toHaveLength(1);

    const revision1 = barRevision();
    const trace1 = text(".trace-list");
    const passage1 = text(".line-gutter__highlight-region");
    const historyLabel1 = text(".run-history__list button");
    expect(passage1).toContain("Required: `cache-flush-permission` (resource)");
    expect(trace1).toContain("(resource: cache-flush-permission)");
    expect(historyLabel1).toContain(revision1.slice(0, 8));

    // Point 2: edit the runbook, set the corrected text, and run without touching a toggle.
    await user.click(screen.getByRole("button", { name: /Edit runbook/i }));
    const textarea = screen.getByRole("textbox", { name: /Runbook text/i });
    fireEvent.change(textarea, { target: { value: CORRECTED_CACHE_FLUSH_TEXT } });
    await user.click(screen.getByRole("button", { name: /Review steps/i }));
    await user.click(screen.getByRole("button", { name: /Accept all proposed/i }));
    await user.click(screen.getByRole("button", { name: /Start scenario/i }));

    // The scenario stage lists the new names. The old permission is gone. Toggles keep
    // their values, and the new name starts unconfirmed (US-W3.7).
    expect(checkbox("cache-host-reachable").checked).toBe(true);
    expect(checkbox("app-read-only-mode").checked).toBe(true);
    expect(checkbox("ops-team-notified").checked).toBe(true);
    expect(checkbox("second-reader-named").checked).toBe(false);
    expect(screen.queryByRole("checkbox", { name: /cache-flush-permission/ })).toBeNull();
    expect(screen.queryByText("cache-flush-permission")).toBeNull();

    await user.click(screen.getByRole("button", { name: /Run rehearsal/i }));

    expect(screen.getByRole("heading", { name: /This is where it stops/i })).toBeDefined();
    expect(stepTitle()).toBe("Authorise the flush");
    expect(ghostNames()).toEqual(["second-reader-named"]);
    expect(text(".dead-step-stage__step-info")).toMatch(
      /^Step 3, Authorise the flush \(lines \d+-\d+\), could not proceed\. 1 missing dependency\.$/
    );
    const revision2 = barRevision();
    expect(revision2).not.toBe(revision1);
    expect(historyButtons()).toHaveLength(2);

    // Point 3: confirm the new name and run on the same revision.
    await user.click(screen.getByRole("button", { name: /Edit dependencies/i }));
    await user.click(screen.getByRole("button", { name: /Start scenario/i }));
    await user.click(checkbox("second-reader-named"));
    expect(checkbox("second-reader-named").checked).toBe(true);
    await user.click(screen.getByRole("button", { name: /Run rehearsal/i }));

    expect(screen.getByText(/All steps completed/i)).toBeDefined();
    expect(barRevision()).toBe(revision2);
    expect(document.querySelectorAll('.trace-list [data-label="Simulated"]')).toHaveLength(4);
    expect(screen.getAllByRole("img", { name: /\(passed\)/ })).toHaveLength(4);
    const secondReaderItems = Array.from(document.querySelectorAll(".trace-list__item")).filter(
      (li) => (li.textContent ?? "").includes("second-reader-named")
    );
    expect(secondReaderItems.length).toBeGreaterThan(0);
    for (const li of secondReaderItems) {
      expect(li.querySelector('[data-label="Assumed"]')).not.toBeNull();
      expect(li.querySelector('[data-label="Observed"]')).toBeNull();
    }

    // Point 4: three runs, and run 1 shows what it showed at point 1.
    expect(historyButtons()).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: /^Run 1:/ }));

    expect(screen.getByText(/Viewing run 1/i)).toBeDefined();
    expect(screen.getByRole("heading", { name: /This is where it stops/i })).toBeDefined();
    expect(stepTitle()).toBe("Obtain flush permission from the on-call lead");
    expect(ghostNames()).toEqual(["cache-flush-permission"]);
    expect(text(".trace-list")).toBe(trace1);
    expect(text(".line-gutter__highlight-region")).toBe(passage1);
    expect(screen.getByRole("button", { name: /^Run 1:/ }).textContent ?? "").toBe(historyLabel1);
  });
});
