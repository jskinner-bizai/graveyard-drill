// TraceList.test.tsx: every entry shows its own label badge, title and dependency.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import type { TraceEntry } from "@graveyard-drill/engine";
import { TraceList } from "../src/components/TraceList.js";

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
