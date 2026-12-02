// TraceList.test.tsx: every entry shows its own label badge, title and dependency.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import type { TraceEntry } from "@graveyard-drill/engine";
import { TraceList } from "../src/components/TraceList.js";
import { readSource } from "./readSource.js";

const traceCss = readSource("components/TraceList.css");

describe("TraceList walk and narrow layout", () => {
  it("puts each entry's beat on its item as a number custom property", () => {
    const entries: TraceEntry[] = [
      { label: "Observed", stepId: "s1", stepTitle: "One" },
      { label: "Assumed", stepId: "s2", stepTitle: "Two" },
      { label: "Unresolved", stepId: "s2", stepTitle: "Two" },
    ];
    const { container } = render(<TraceList entries={entries} walkSteps={[0, 1, 1]} />);
    const items = Array.from(container.querySelectorAll<HTMLElement>(".trace-list__item"));
    expect(items.map((li) => li.style.getPropertyValue("--walk-step"))).toEqual(["0", "1", "1"]);
  });

  it("sets no inline style without walk steps, and keeps the entries in order", () => {
    const entries: TraceEntry[] = [
      { label: "Observed", stepId: "s1", stepTitle: "One" },
      { label: "Simulated", stepId: "s2", stepTitle: "Two" },
    ];
    const { container } = render(<TraceList entries={entries} />);
    expect(container.querySelectorAll("[style]")).toHaveLength(0);
    const titles = Array.from(container.querySelectorAll(".trace-list__title")).map(
      (el) => el.textContent
    );
    expect(titles).toEqual(["One", "Two"]);
  });

  it("moves the dependency tag to its own line under 560px and lets the title take the row", () => {
    expect(traceCss).toMatch(/@media \(max-width: 559px\)/);
    expect(traceCss).toMatch(/@media \(max-width: 559px\)\s*\{[^@]*\.trace-list__item\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(traceCss).toMatch(/@media \(max-width: 559px\)\s*\{[^@]*\.trace-list__dep\s*\{[^}]*flex:\s*0 0 100%/);
    // The title can shrink to the room next to the chip, so it wraps at spaces, not per word.
    expect(traceCss).toMatch(/\.trace-list__title\s*\{[^}]*flex:\s*1[^}]*min-width:\s*0/);
  });

  it("keeps the dependency tag next to the title above 560px", () => {
    const outside = traceCss.replace(/@media[^{]*\{[\s\S]*?\n\}/g, "");
    expect(outside).not.toMatch(/\.trace-list__dep\s*\{[^}]*flex:\s*0 0 100%/);
    expect(outside).toMatch(/\.trace-list__item\s*\{[^}]*display:\s*flex/);
    expect(outside).not.toMatch(/\.trace-list__item\s*\{[^}]*flex-wrap/);
  });
});

describe("TraceList", () => {
  it("shows both badges for a blocked step with a satisfied and a missing dependency", () => {
    const entries: TraceEntry[] = [
      {
        label: "Observed",
        stepId: "step-1",
        stepTitle: "Open the gate",
        dependencyName: "a",
        dependencyKind: "resource",
      },
      {
        label: "Unresolved",
        stepId: "step-1",
        stepTitle: "Open the gate",
        dependencyName: "a0",
        dependencyKind: "resource",
      },
    ];
    render(<TraceList entries={entries} />);

    expect(screen.getAllByText("Observed")).toHaveLength(1);
    expect(screen.getAllByText("Unresolved")).toHaveLength(1);
    expect(screen.queryByText(/not reached/i)).toBeNull();
    expect(screen.getByText("(resource: a)")).toBeDefined();
    expect(screen.getByText("(resource: a0)")).toBeDefined();
  });

  it("shows two Unresolved badges for a blocked step with two missing dependencies", () => {
    const entries: TraceEntry[] = [
      {
        label: "Unresolved",
        stepId: "step-1",
        stepTitle: "Open the gate",
        dependencyName: "a",
        dependencyKind: "resource",
      },
      {
        label: "Unresolved",
        stepId: "step-1",
        stepTitle: "Open the gate",
        dependencyName: "b",
        dependencyKind: "assumption",
      },
    ];
    render(<TraceList entries={entries} />);

    expect(screen.getAllByText("Unresolved")).toHaveLength(2);
    expect(screen.queryByText(/not reached/i)).toBeNull();
    expect(screen.getByText("(resource: a)")).toBeDefined();
    expect(screen.getByText("(assumption: b)")).toBeDefined();
  });

  it("shows all four labels as text, so no label depends on colour", () => {
    const entries: TraceEntry[] = [
      { label: "Observed", stepId: "s1", stepTitle: "One" },
      { label: "Assumed", stepId: "s2", stepTitle: "Two" },
      { label: "Simulated", stepId: "s3", stepTitle: "Three" },
      { label: "Unresolved", stepId: "s4", stepTitle: "Four" },
    ];
    render(<TraceList entries={entries} />);

    for (const label of ["Observed", "Assumed", "Simulated", "Unresolved"]) {
      const badge = screen.getByText(label);
      expect(badge.getAttribute("data-label")).toBe(label);
    }
  });
});
