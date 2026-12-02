// accessibility.test.tsx: proof for the Confirm sub-steps of T-W16, read from the
// rendered app. Component level checks live next to each component's own test file.

import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App.js";
import { Legend } from "../src/components/Legend.js";
import { GhostNode } from "../src/components/GhostNode.js";
import { ThreadLine } from "../src/components/ThreadLine.js";
import { SceneHeader } from "../src/components/SceneHeader.js";
import { StepMarker } from "../src/components/StepMarker.js";
import {
  DEAD_HEADING,
  FOCUS_SKIP,
  IMPORT_HEADING,
  LANTERN_ARIA,
  REVIEW_HEADING,
  SCENARIO_HEADING,
} from "../src/copy.js";
import { readSource, readSourceFiles } from "./readSource.js";

const reducedMotionCss = readSource("styles/reduced-motion.css");
const globalCss = readSource("styles/global.css");
const ghostCss = readSource("components/GhostNode.css");
const sceneCss = readSource("components/SceneHeader.css");
const lanternCss = readSource("components/LanternBadge.css");
const walkCss = readSource("styles/walk.css");

afterEach(() => {
  cleanup();
});

function lanternElement(): HTMLElement {
  const found = document.querySelectorAll("[data-lantern='true']");
  expect(found).toHaveLength(1);
  const el = found.item(0);
  if (!(el instanceof HTMLElement)) throw new Error("lantern is not an HTMLElement");
  return el;
}

// The text a screen reader gets for the lantern element: its own text for a button,
// its label for the text area.
function lanternText(el: HTMLElement): string {
  if (el instanceof HTMLTextAreaElement) {
    return el.labels?.item(0)?.textContent ?? "";
  }
  return el.textContent ?? "";
}

function expectNativeControlsOnly(): void {
  const customRoles =
    '[role="button"],[role="checkbox"],[role="switch"],[role="tab"],[role="link"],' +
    '[role="menuitem"],[role="radio"],[role="combobox"],[role="textbox"]';
  expect(document.querySelectorAll(customRoles)).toHaveLength(0);
  expect(document.querySelectorAll('[tabindex]:not([tabindex="-1"])')).toHaveLength(0);
  // No disclosure or toggle exists, so aria-expanded and aria-pressed have no place.
  expect(document.querySelectorAll("[aria-expanded],[aria-pressed]")).toHaveLength(0);
}

function expectNoDialogs(): void {
  expect(
    document.querySelectorAll('dialog,[role="dialog"],[role="alertdialog"],[aria-modal]')
  ).toHaveLength(0);
}

function expectActiveHeading(name: string): void {
  const heading = screen.getByRole("heading", { level: 2, name });
  expect(document.activeElement).toBe(heading);
}

describe("T-W16: keyboard and focus", () => {
  it("the skip link is the first tab stop and points at the main region", async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.tab();
    const skip = screen.getByRole("link", { name: FOCUS_SKIP });
    expect(document.activeElement).toBe(skip);
    expect(skip.getAttribute("href")).toBe("#main-content");
    const main = document.getElementById("main-content");
    expect(main?.tagName).toBe("MAIN");
  });

  it("leaves focus alone on first render", () => {
    render(<App />);
    expect(document.activeElement).toBe(document.body);
  });

  it("moves focus to the stage heading on every stage change and on Replay", async () => {
    render(<App />);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Load cache-flush-drill/i }));
    await user.click(screen.getByRole("button", { name: /Review steps/i }));
    expectActiveHeading(REVIEW_HEADING);

    await user.click(screen.getByRole("button", { name: /Accept all proposed/i }));
    await user.click(screen.getByRole("button", { name: /Start scenario/i }));
    expectActiveHeading(SCENARIO_HEADING);

    await user.click(screen.getByRole("button", { name: /Run rehearsal/i }));
    expectActiveHeading(DEAD_HEADING);

    // Move focus elsewhere, then Replay: a new run on the same stage refocuses the heading.
    await user.click(screen.getByRole("button", { name: /Edit dependencies/i }));
    expectActiveHeading(REVIEW_HEADING);
    await user.click(screen.getByRole("button", { name: /Start scenario/i }));
    await user.click(screen.getByRole("button", { name: /Run rehearsal/i }));
    expectActiveHeading(DEAD_HEADING);
    (document.activeElement as HTMLElement).blur();
    await user.click(screen.getByRole("button", { name: "Replay" }));
    expectActiveHeading(DEAD_HEADING);

    await user.click(screen.getByRole("button", { name: /Edit runbook/i }));
    expectActiveHeading(IMPORT_HEADING);
  });
});

describe("T-W16: roles, dialogs, live region and lantern", () => {
  it("uses native controls on every stage and has no dialogs", async () => {
    render(<App />);
    const user = userEvent.setup();

    expectNativeControlsOnly();
    expectNoDialogs();

    await user.click(screen.getByRole("button", { name: /Load cache-flush-drill/i }));
    await user.click(screen.getByRole("button", { name: /Review steps/i }));
    expectNativeControlsOnly();
    expectNoDialogs();

    await user.click(screen.getByRole("button", { name: /Accept all proposed/i }));
    await user.click(screen.getByRole("button", { name: /Start scenario/i }));
    expectNativeControlsOnly();
    expectNoDialogs();

    await user.click(screen.getByRole("button", { name: /Run rehearsal/i }));
    expectNativeControlsOnly();
    expectNoDialogs();
  });

  it("rename and add-dependency are inline forms inside the step card", async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Load cache-flush-drill/i }));
    await user.click(screen.getByRole("button", { name: /Review steps/i }));
    await user.click(screen.getByRole("button", { name: /Accept all proposed/i }));

    await user.click(screen.getAllByRole("button", { name: "Rename" })[0] as HTMLElement);
    const renameInput = screen.getByRole("textbox", { name: /^Rename / });
    expect(renameInput.closest(".review-step")).not.toBeNull();
    expectNoDialogs();

    for (const addButton of screen.getAllByRole("button", { name: "Add dependency" })) {
      expect(addButton.closest(".review-step")).not.toBeNull();
    }
  });

  it("the live region is in the DOM from the first render and is never remounted", async () => {
    render(<App />);
    const selector = '[role="status"][aria-live="polite"][aria-atomic="true"]';
    const live = document.querySelector(selector);
    expect(live).not.toBeNull();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Load cache-flush-drill/i }));
    await user.click(screen.getByRole("button", { name: /Review steps/i }));
    await user.click(screen.getByRole("button", { name: /Accept all proposed/i }));
    await user.click(screen.getByRole("button", { name: /Start scenario/i }));
    await user.click(screen.getByRole("button", { name: /Run rehearsal/i }));

    expect(document.querySelector(selector)).toBe(live);
    expect(live?.textContent).toMatch(/Rehearsal blocked at step/);
  });

  it("the lantern reads 'Next action' on every stage and 'Next step' appears nowhere", async () => {
    expect(LANTERN_ARIA).toBe("Next action");
    render(<App />);
    const user = userEvent.setup();

    const check = (): void => {
      expect(lanternText(lanternElement())).toContain(LANTERN_ARIA);
      expect(screen.queryByText(/next step/i)).toBeNull();
    };

    check();
    await user.click(screen.getByRole("button", { name: /Load cache-flush-drill/i }));
    check();
    await user.click(screen.getByRole("button", { name: /Review steps/i }));
    check();
    await user.click(screen.getByRole("button", { name: /Accept all proposed/i }));
    check();
    await user.click(screen.getByRole("button", { name: /Start scenario/i }));
    check();
    await user.click(screen.getByRole("button", { name: /Run rehearsal/i }));
    check();
  });

  it("the text area is named by its visible label", () => {
    render(<App />);
    const box = screen.getByRole("textbox", { name: /Runbook text/ });
    expect(box.id).toBe("runbook-input");
  });
});

describe("T-W16: state is carried by text", () => {
  it("the legend names all four trace labels as text", () => {
    render(<Legend />);
    const list = screen.getByRole("list");
    const names = within(list)
      .getAllByRole("listitem")
      .map((el) => el.textContent);
    expect(names).toEqual(["Observed", "Assumed", "Simulated", "Unresolved"]);
  });

  it("GhostNode puts 'Missing dependency:' in visually hidden text and the name in visible text", () => {
    render(<GhostNode name="cache-flush-permission" kind="resource" />);
    const prefix = screen.getByText(/Missing dependency:/);
    expect(prefix.classList.contains("sr-only")).toBe(true);
    expect(screen.getByText("cache-flush-permission").classList.contains("sr-only")).toBe(false);
    expect(screen.getByText("(resource)")).toBeDefined();
    expect(globalCss).toMatch(/\.sr-only\s*\{[^}]*position:\s*absolute/);
  });

  it("ThreadLine broken state carries the title 'Blocked transition'", () => {
    const { container } = render(<ThreadLine state="broken" />);
    expect(container.querySelector("title")?.textContent).toBe("Blocked transition");
  });

  it("the other ThreadLine states have no title, so only the broken thread speaks", () => {
    for (const state of ["pending", "satisfied", "dashed-dim"] as const) {
      const { container, unmount } = render(<ThreadLine state={state} />);
      expect(container.querySelector("title")).toBeNull();
      unmount();
    }
  });
});

describe("T-W16: reduced motion", () => {
  it("turns off every animation and transition, which covers every keyframe by name", () => {
    expect(reducedMotionCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(reducedMotionCss).toMatch(/\*,[\s\S]*\{[^}]*animation:\s*none\s*!important/);
    expect(reducedMotionCss).toMatch(/transition:\s*none\s*!important/);
    expect(globalCss).toContain('@import "./reduced-motion.css"');

    // Each keyframe exists, is driven by a plain animation declaration in the same
    // file, and that file never uses !important, so the override above always wins.
    const keyframeSources: Array<{ name: string; css: string }> = [
      { name: "ghost-drift", css: ghostCss },
      { name: "fog-drift-left", css: sceneCss },
      { name: "fog-drift-right", css: sceneCss },
      { name: "lantern-pulse", css: lanternCss },
      { name: "walk-stone", css: walkCss },
      { name: "walk-draw", css: walkCss },
      { name: "walk-thread", css: walkCss },
      { name: "walk-fade", css: walkCss },
    ];
    for (const { name, css } of keyframeSources) {
      expect(css, name).toContain(`@keyframes ${name}`);
      expect(css, name).toMatch(new RegExp(`animation:\\s*${name}\\s`));
      expect(css, name).not.toContain("!important");
    }
  });

  it("keeps the lantern glow, the ghost and the fog static but visible when motion is off", () => {
    // With animation removed, these rules still draw the glow, the ghost and the fog.
    expect(lanternCss).toMatch(/\[data-lantern="true"\]\s*\{[^}]*box-shadow:\s*0 0 6px 0 var\(--color-lantern-glow\)/);
    expect(ghostCss).toMatch(/\.ghost-node__body\s*\{[^}]*fill:/);
    expect(sceneCss).toMatch(/\.scene-header__fog--low\s*\{[^}]*background-image:/);
  });
});

describe("T-W20: the new shapes", () => {
  it("every decorative SVG is hidden from assistive technology and cannot take focus", () => {
    const { container } = render(
      <div>
        <SceneHeader />
        <StepMarker index={1} title="Gate" state="blocked" />
        <ThreadLine state="broken" />
        <GhostNode name="cache-flush-permission" kind="resource" />
      </div>
    );
    const svgs = container.querySelectorAll("svg");
    expect(svgs.length).toBeGreaterThanOrEqual(4);
    for (const svg of Array.from(svgs)) {
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.getAttribute("focusable")).toBe("false");
      expect(svg.hasAttribute("tabindex")).toBe(false);
    }
  });

  it("the fog and the ground strip never catch clicks or hide a control", () => {
    expect(sceneCss).toMatch(/\.scene-header__fog\s*\{[^}]*pointer-events:\s*none/);
    expect(globalCss).toMatch(/body::after\s*\{[^}]*pointer-events:\s*none/);
  });

  it("keyboard focus rings stay: one global lantern outline, never removed by the new CSS", () => {
    expect(globalCss).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--color-lantern\)/);
    for (const css of [lanternCss, ghostCss, sceneCss, readSource("components/ThreadLine.css")]) {
      expect(css).not.toMatch(/outline\s*:\s*(none|0)/);
    }
    // The pulsing lantern glow is a box shadow, so it cannot cover the outline.
    expect(lanternCss).not.toMatch(/outline/);
  });

  it("the lantern glow belongs to the data-lantern attribute alone", () => {
    const all = readSourceFiles([".css"]);
    const users = Object.entries(all).filter(([, css]) => /animation:\s*lantern-pulse/.test(css));
    expect(users.map(([path]) => path)).toEqual(["src/components/LanternBadge.css"]);
    expect(lanternCss).toMatch(/\[data-lantern="true"\]\s*\{[^}]*animation:\s*lantern-pulse/);
  });

  it("the pulsing glow sits on the one lantern element in the running app", () => {
    render(<App />);
    const lantern = lanternElement();
    expect(lantern.getAttribute("data-lantern")).toBe("true");
    expect(document.querySelectorAll("[data-lantern]")).toHaveLength(1);
  });
});
