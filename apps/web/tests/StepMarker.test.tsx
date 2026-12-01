// StepMarker.test.tsx: one class per state, state carried as text, hover and glow rules.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { StepMarker, type StepMarkerState } from "../src/components/StepMarker.js";
import { readSource } from "./readSource.js";

const stepMarkerCss = readSource("components/StepMarker.css");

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
