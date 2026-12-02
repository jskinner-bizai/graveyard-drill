// StepMarker.test.tsx: one class per state, state carried as text, hover and glow rules.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { StepMarker, type StepMarkerState } from "../src/components/StepMarker.js";
import { STONE_PATH } from "../src/components/stonePath.js";
import { readSource } from "./readSource.js";

const stepMarkerCss = readSource("components/StepMarker.css");
const globalCss = readSource("styles/global.css");

const CASES: Array<{ state: StepMarkerState; name: string }> = [
  { state: "default", name: "Step 2: Open the gate" },
  { state: "completed", name: "Step 2: Open the gate (passed)" },
  { state: "blocked", name: "Step 2: Open the gate (blocked)" },
  { state: "not-reached", name: "Step 2: Open the gate (not reached)" },
  { state: "current", name: "Step 2: Open the gate (current)" },
];

describe("StepMarker", () => {
  for (const { state, name } of CASES) {
    it(`state ${state}: has its own class and the aria-label ${name}`, () => {
      render(<StepMarker index={2} title="Open the gate" state={state} />);
      const marker = screen.getByRole("img", { name });
      expect(marker.classList.contains("step-marker")).toBe(true);
      expect(marker.classList.contains(`step-marker--${state}`)).toBe(true);
    });
  }

  it("blocked shows the visible text 'Blocked here.' and the crack", () => {
    const { container } = render(<StepMarker index={1} title="Gate" state="blocked" />);
    expect(screen.getByText("Blocked here.")).toBeDefined();
    expect(container.querySelector(".step-marker__crack")).not.toBeNull();
  });

  it("not reached shows the visible text 'Not reached', not 'ghost'", () => {
    render(<StepMarker index={1} title="Gate" state="not-reached" />);
    expect(screen.getByText("Not reached")).toBeDefined();
    expect(screen.queryByText(/ghost/i)).toBeNull();
  });

  it("only blocked has the crack", () => {
    const { container } = render(<StepMarker index={1} title="Gate" state="completed" />);
    expect(container.querySelector(".step-marker__crack")).toBeNull();
  });
});

describe("StepMarker walk", () => {
  it("carries its beat as a number custom property in the style attribute", () => {
    render(<StepMarker index={2} title="Open the gate" state="completed" walkStep={5} />);
    const marker = screen.getByRole("img", { name: /Open the gate/ });
    expect((marker as HTMLElement).style.getPropertyValue("--walk-step")).toBe("5");
    expect(marker.getAttribute("style")).not.toMatch(/#|rgb|hsl/);
  });

  it("sets no inline style when it has no beat", () => {
    render(<StepMarker index={2} title="Open the gate" state="default" />);
    expect(screen.getByRole("img", { name: /Open the gate/ }).hasAttribute("style")).toBe(false);
  });

  it("draws the crack as a pathLength 1 stroke, so one dash is the whole crack", () => {
    const { container } = render(<StepMarker index={1} title="Gate" state="blocked" walkStep={2} />);
    expect(container.querySelector(".step-marker__crack")?.getAttribute("pathLength")).toBe("1");
  });

  it("keeps the label text in the DOM whatever the beat", () => {
    render(<StepMarker index={4} title="Gate" state="not-reached" walkStep={9} />);
    expect(screen.getByText("Not reached")).toBeDefined();
  });
});

describe("StepMarker.css", () => {
  it("brightens the default border to thread-active on hover", () => {
    expect(stepMarkerCss).toMatch(
      /\.step-marker--default:hover \.step-marker__stone\s*\{[^}]*stroke:\s*var\(--color-thread-active\)/
    );
  });

  it("gives the current state a lantern border and a lantern glow", () => {
    expect(stepMarkerCss).toMatch(
      /\.step-marker--current \.step-marker__stone\s*\{[^}]*stroke:\s*var\(--color-lantern\)/
    );
    expect(stepMarkerCss).toMatch(
      /\.step-marker--current \.step-marker__svg\s*\{[^}]*drop-shadow\([^)]*var\(--color-lantern-glow\)/
    );
  });

  it("styles every state by class", () => {
    for (const state of ["completed", "blocked", "not-reached", "current"]) {
      expect(stepMarkerCss).toContain(`.step-marker--${state}`);
    }
    expect(stepMarkerCss).toContain(".step-marker--default");
  });
});

describe("StepMarker size and label", () => {
  it("draws the stone at its designed 48 by 64 size from the shared outline", () => {
    const { container } = render(<StepMarker index={1} title="Gate" state="default" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("width")).toBe("48");
    expect(svg?.getAttribute("height")).toBe("64");
    expect(svg?.getAttribute("viewBox")).toBe("0 0 48 64");
    expect(container.querySelector(".step-marker__stone")?.getAttribute("d")).toBe(STONE_PATH);
  });

  it("keeps the stone from shrinking and the label on one line", () => {
    expect(stepMarkerCss).toMatch(
      /\.step-marker__svg\s*\{[^}]*flex:\s*none[^}]*width:\s*48px[^}]*height:\s*64px/
    );
    expect(stepMarkerCss).toMatch(/\.step-marker__label\s*\{[^}]*white-space:\s*nowrap/);
    // The marker may grow to fit its label. A fixed 48px width would wrap it.
    expect(stepMarkerCss).toMatch(/\.step-marker\s*\{[^}]*min-width:\s*48px/);
    expect(stepMarkerCss).not.toMatch(/\.step-marker\s*\{[^}]*(?<![-\w])width:/);
  });

  it("gives the path column room for the stone and its label", () => {
    expect(globalCss).toMatch(/\.graveyard-layout\s*\{[^}]*grid-template-columns:\s*136px/);
  });

  it("keeps the label as one text node, so 'Blocked here.' is not split", () => {
    render(<StepMarker index={3} title="Gate" state="blocked" />);
    expect(screen.getByText("Blocked here.").children).toHaveLength(0);
  });
});
