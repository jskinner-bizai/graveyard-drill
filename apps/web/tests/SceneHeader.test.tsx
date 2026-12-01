// SceneHeader.test.tsx: name and tagline in a sibling header, a decorative SVG with no text.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SceneHeader } from "../src/components/SceneHeader.js";

describe("SceneHeader", () => {
  it("puts the product name and tagline in a header element that is a sibling of the SVG", () => {
    const { container } = render(<SceneHeader />);
    const svg = container.querySelector("svg");
    const header = container.querySelector("header");
    expect(svg).not.toBeNull();
    expect(header).not.toBeNull();
    expect(svg?.parentElement).toBe(header?.parentElement);
    expect(screen.getByRole("heading", { level: 1, name: "Graveyard Drill" })).toBeDefined();
    expect(header?.textContent).toContain("Find the dead step before the real outage.");
  });

  it("keeps the SVG decorative: hidden from assistive technology, no text", () => {
    const { container } = render(<SceneHeader />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("focusable")).toBe("false");
    expect(svg?.querySelector("text")).toBeNull();
  });

  it("fills the moon from the moon token", () => {
    const { container } = render(<SceneHeader />);
    const moon = container.querySelector("circle");
    expect(moon?.getAttribute("fill")).toBe("var(--color-moon-fill)");
  });
});
