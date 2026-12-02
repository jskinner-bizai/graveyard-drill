// ThreadLine.test.tsx: one class per state, a sagging thread, and a snapped thread with
// two frayed ends and a gap, in the unresolved colour, with its title kept.

import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import {
  ThreadLine,
  THREAD_PATH,
  SNAPPED_UPPER,
  SNAPPED_UPPER_FRAYS,
  SNAPPED_LOWER,
  SNAPPED_LOWER_FRAYS,
  type ThreadLineState,
} from "../src/components/ThreadLine.js";
import { readSource } from "./readSource.js";

const threadCss = readSource("components/ThreadLine.css");

const STATES: ThreadLineState[] = ["pending", "satisfied", "broken", "dashed-dim"];

function ys(d: string): number[] {
  return Array.from(d.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)).map((m) =>
    Number(m[2] ?? "0")
  );
}

describe("ThreadLine", () => {
  for (const state of STATES) {
    it(`state ${state}: has its own class and a decorative SVG`, () => {
      const { container } = render(<ThreadLine state={state} />);
      const root = container.firstElementChild;
      expect(root?.classList.contains("thread-line")).toBe(true);
      expect(root?.classList.contains(`thread-line--${state}`)).toBe(true);
      const svg = container.querySelector("svg");
      expect(svg?.getAttribute("aria-hidden")).toBe("true");
      expect(svg?.getAttribute("focusable")).toBe("false");
      expect(svg?.querySelector("text")).toBeNull();
    });
  }

  it("draws an unbroken thread as one slightly sagging curve, not a straight line", () => {
    for (const state of ["pending", "satisfied", "dashed-dim"] as const) {
      const { container, unmount } = render(<ThreadLine state={state} />);
      const strands = container.querySelectorAll(".thread-line__strand");
      expect(strands).toHaveLength(1);
      expect(strands[0]?.getAttribute("d")).toBe(THREAD_PATH);
      expect(container.querySelector("line")).toBeNull();
      unmount();
    }
    const control = /Q(\d+),/.exec(THREAD_PATH);
    // The curve starts and ends at x 12 and bows by a few units, not more than 6.
    expect(THREAD_PATH.startsWith("M12,0")).toBe(true);
    expect(THREAD_PATH.endsWith("12,44")).toBe(true);
    const bow = Math.abs(Number(control?.[1] ?? "12") - 12);
    expect(bow).toBeGreaterThan(0);
    expect(bow).toBeLessThanOrEqual(6);
  });

  it("colours satisfied, pending and dim threads by class", () => {
    expect(threadCss).toMatch(
      /\.thread-line--satisfied \.thread-line__strand\s*\{[^}]*stroke:\s*var\(--color-thread-active\)/
    );
    expect(threadCss).toMatch(
      /\.thread-line--pending \.thread-line__strand\s*\{[^}]*stroke:\s*var\(--color-border\)[^}]*stroke-dasharray:\s*4 4/
    );
    expect(threadCss).toMatch(
      /\.thread-line--dashed-dim \.thread-line__strand\s*\{[^}]*stroke-dasharray:\s*4 4[^}]*opacity:\s*0\.4/
    );
  });

  it("draws the broken thread as two strands with three frayed ends each", () => {
    const { container } = render(<ThreadLine state="broken" />);
    const strands = container.querySelectorAll(".thread-line__strand");
    const frays = container.querySelectorAll(".thread-line__fray");
    expect(strands).toHaveLength(2);
    expect(frays).toHaveLength(2);
    expect(strands[0]?.getAttribute("d")).toBe(SNAPPED_UPPER);
    expect(strands[1]?.getAttribute("d")).toBe(SNAPPED_LOWER);
    expect(frays[0]?.getAttribute("d")).toBe(SNAPPED_UPPER_FRAYS);
    expect(frays[1]?.getAttribute("d")).toBe(SNAPPED_LOWER_FRAYS);
    expect(SNAPPED_UPPER_FRAYS.split("M").length - 1).toBe(3);
    expect(SNAPPED_LOWER_FRAYS.split("M").length - 1).toBe(3);
  });

  it("leaves a clear gap between the two frayed ends", () => {
    const upperBottom = Math.max(...ys(SNAPPED_UPPER_FRAYS));
    const lowerTop = Math.min(...ys(SNAPPED_LOWER_FRAYS));
    expect(lowerTop - upperBottom).toBeGreaterThanOrEqual(6);
    // The upper strand starts at the top and the lower strand ends at the bottom.
    expect(Math.min(...ys(SNAPPED_UPPER))).toBe(0);
    expect(Math.max(...ys(SNAPPED_LOWER))).toBe(44);
  });

  it("draws the snapped thread in the unresolved colour and keeps its title", () => {
    expect(threadCss).toMatch(
      /\.thread-line--broken \.thread-line__strand,\s*\.thread-line--broken \.thread-line__fray\s*\{[^}]*stroke:\s*var\(--color-unresolved\)/
    );
    const { container } = render(<ThreadLine state="broken" />);
    expect(container.querySelector("title")?.textContent).toBe("Blocked transition");
  });

  it("gives every state the same height, so the column does not jump", () => {
    expect(threadCss).toMatch(/\.thread-line\s*\{[^}]*height:\s*44px/);
    for (const state of STATES) {
      const { container, unmount } = render(<ThreadLine state={state} />);
      expect(container.querySelector("svg")?.getAttribute("height")).toBe("44");
      unmount();
    }
  });
});

describe("ThreadLine walk", () => {
  it("carries its beat as a number custom property on the wrapper, in every state", () => {
    for (const state of STATES) {
      const { container, unmount } = render(<ThreadLine state={state} walkStep={3} />);
      const root = container.firstElementChild as HTMLElement;
      expect(root.style.getPropertyValue("--walk-step")).toBe("3");
      unmount();
    }
  });

  it("sets no inline style when it has no beat", () => {
    const { container } = render(<ThreadLine state="satisfied" />);
    expect(container.firstElementChild?.hasAttribute("style")).toBe(false);
  });

  it("keeps the title of the snapped thread whatever the beat", () => {
    const { container } = render(<ThreadLine state="broken" walkStep={3} />);
    expect(container.querySelector("title")?.textContent).toBe("Blocked transition");
    expect(container.querySelectorAll(".thread-line__fray")).toHaveLength(2);
  });
});
