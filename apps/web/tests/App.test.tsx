// App.test.tsx: integration tests driving the full rehearsal loop via user-event.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App.js";

// jsdom has no clipboard and no createObjectURL: do not click export or copy.

function getLanternButton(): HTMLElement {
  const elements = document.querySelectorAll("[data-lantern='true']");
  expect(elements).toHaveLength(1);
  const el = elements[0];
  if (!(el instanceof HTMLElement)) {
    throw new Error("lantern element is not an HTMLElement");
  }
  return el;
}

function assertLanternId(id: string): void {
  const el = getLanternButton();
  expect(el.id).toBe(id);
}

beforeEach(() => {
  render(<App />);
});

afterEach(() => {
  cleanup();
});

describe("App: cache-flush-drill rehearsal path", () => {
  it("drives the full flow and ends on the dead step screen with the expected content", async () => {
    const user = userEvent.setup();

    // Step 1: import screen - text area empty, lantern on runbook-input.
    assertLanternId("runbook-input");

    // Step 2: click Load cache-flush-drill.
    await user.click(screen.getByRole("button", { name: /Load cache-flush-drill/i }));

    // After loading, text is present so lantern moves to submit-import.
    assertLanternId("submit-import");

    // Step 3: click Review steps (submit-import).
    await user.click(screen.getByRole("button", { name: /Review steps/i }));

    // After submitting, we are in review stage with unreviewed steps.
    assertLanternId("accept-all-proposals");

    // Step 4: click Accept all proposed.
    await user.click(screen.getByRole("button", { name: /Accept all proposed/i }));

    // After accepting all, all steps are reviewed, lantern moves to advance-to-scenario.
    assertLanternId("advance-to-scenario");

    // Step 5: click Start scenario.
    await user.click(screen.getByRole("button", { name: /Start scenario/i }));

    // In scenario stage, lantern is on run-rehearsal.
    assertLanternId("run-rehearsal");

    // Step 6: click Run rehearsal.
    await user.click(screen.getByRole("button", { name: /Run rehearsal/i }));

    // Now on the dead step screen. Lantern is on edit-runbook.
    assertLanternId("edit-runbook");

    // Assert the dead step heading.
    expect(screen.getByRole("heading", { name: /This is where it stops/i })).toBeDefined();

    // Assert the blocked step title.
    expect(
      screen.getByRole("heading", {
        level: 3,
        name: /Obtain flush permission from the on-call lead/i,
      })
    ).toBeDefined();

    // Assert the ghost node names the missing dependency.
    const ghostNodes = document.querySelectorAll(".ghost-node");
    let foundGhost = false;
    for (const node of Array.from(ghostNodes)) {
      if (node.textContent?.includes("cache-flush-permission") === true) {
        foundGhost = true;
        break;
      }
    }
    expect(foundGhost).toBe(true);

    // Assert the live region is present in the DOM.
    const liveRegion = document.querySelector("[role='status'][aria-live='polite']");
    expect(liveRegion).not.toBeNull();

    // Assert run history shows run 1.
    expect(screen.getByText(/Run 1/i)).toBeDefined();

    // Step 7: click Edit runbook.
    await user.click(screen.getByRole("button", { name: /Edit runbook/i }));

    // Back on the import screen. The text area should still contain the fixture text.
    const textarea = screen.getByRole("textbox", { name: /Runbook text/i });
    expect(textarea).toBeDefined();
    const textareaEl = textarea as HTMLTextAreaElement;
    expect(textareaEl.value.length).toBeGreaterThan(0);
    expect(textareaEl.value).toContain("Cache Flush Drill");
  });
});

describe("App: db-failover-drill rehearsal path", () => {
  it("ends on the rehearsal screen with the completed message and exactly one disclaimer", async () => {
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Load db-failover-drill/i }));
    await user.click(screen.getByRole("button", { name: /Review steps/i }));
    await user.click(screen.getByRole("button", { name: /Accept all proposed/i }));
    await user.click(screen.getByRole("button", { name: /Start scenario/i }));
    await user.click(screen.getByRole("button", { name: /Run rehearsal/i }));

    // Completed outcome message.
    expect(screen.getByText(/All steps completed/i)).toBeDefined();

    // Exactly one disclaimer.
    const disclaimers = screen.getAllByText(
      /passing rehearsal does not mean production is safe/i
    );
    expect(disclaimers).toHaveLength(1);
  });
});

describe("App: history navigation", () => {
  it("shows the earlier run notice and back-to-latest button after clicking run 1", async () => {
    const user = userEvent.setup();

    // Run the cache-flush path to reach dead step.
    await user.click(screen.getByRole("button", { name: /Load cache-flush-drill/i }));
    await user.click(screen.getByRole("button", { name: /Review steps/i }));
    await user.click(screen.getByRole("button", { name: /Accept all proposed/i }));
    await user.click(screen.getByRole("button", { name: /Start scenario/i }));
    await user.click(screen.getByRole("button", { name: /Run rehearsal/i }));

    // Replay so there are two runs.
    await user.click(screen.getByRole("button", { name: /Replay/i }));

    // Now on run 2 (latest). Both runs should appear in history.
    // Click the button for run 1 in the history list.
    const run1Buttons = screen.getAllByRole("button", { name: /Run 1/i });
    // The first one that is a history entry button.
    await user.click(run1Buttons[0] as HTMLElement);

    // The earlier run notice should be visible.
    expect(screen.getByText(/Viewing run 1/i)).toBeDefined();

    // The back-to-latest button should be visible.
    const backButton = screen.getByRole("button", { name: /Back to latest run/i });
    expect(backButton).toBeDefined();

    // The source passage should still be shown, taken from run 1's snapshot.
    expect(screen.getByLabelText(/Source passage, lines/i)).toBeDefined();
    expect(screen.getByRole("heading", { name: /This is where it stops/i })).toBeDefined();

    // Click Back to latest run.
    await user.click(backButton);

    // The earlier run notice should be gone.
    expect(screen.queryByText(/Viewing run 1/i)).toBeNull();
  });
});
