// GhostNode.test.tsx: a missing dependency drawn as a small ghost. The drawing is
// decorative. The name and kind stay real text, the hidden prefix stays, and the
// drift stops under reduced motion.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GhostNode, GHOST_PATH } from "../src/components/GhostNode.js";
import { PALETTE_PAIRS } from "../src/styles/tokens.js";
import { wcagRatio } from "../src/styles/contrast.js";
import { readSource } from "./readSource.js";

const ghostCss = readSource("components/GhostNode.css");

describe("GhostNode", () => {
  it("draws a decorative SVG ghost with a rounded head, a wavy hem and no SVG text", () => {
    const { container } = render(<GhostNode name="cache-flush-permission" kind="resource" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("focusable")).toBe("false");
    expect(svg?.querySelector("text")).toBeNull();
    expect(svg?.querySelector("title")).toBeNull();
    expect(svg?.querySelector(".ghost-node__body")?.getAttribute("d")).toBe(GHOST_PATH);
    // Two curves for the head and four for the hem.
    expect((GHOST_PATH.match(/Q/g) ?? []).length).toBe(6);
  });

  it("shows the name and the kind as real text outside the SVG", () => {
    const { container } = render(<GhostNode name="cache-flush-permission" kind="resource" />);
    const name = screen.getByText("cache-flush-permission");
    const kind = screen.getByText("(resource)");
    expect(name.closest("svg")).toBeNull();
    expect(kind.closest("svg")).toBeNull();
    expect(container.querySelector("svg")?.contains(name)).toBe(false);
    expect(name.classList.contains("sr-only")).toBe(false);
  });

  it("keeps the visually hidden 'Missing dependency:' prefix", () => {
    render(<GhostNode name="second-reader-named" kind="assumption" />);
    const prefix = screen.getByText(/Missing dependency:/);
    expect(prefix.classList.contains("sr-only")).toBe(true);
    expect(screen.getByText("(assumption)")).toBeDefined();
  });

  it("outlines the ghost in the ghost border colour over the ghost fill", () => {
    expect(ghostCss).toMatch(
      /\.ghost-node__body\s*\{[^}]*fill:\s*var\(--color-ghost-fill\)[^}]*stroke:\s*var\(--color-ghost-border\)/
    );
  });

  it("sets the name in the mono font in the primary text colour", () => {
    expect(ghostCss).toMatch(/\.ghost-node\s*\{[^}]*font-family:\s*var\(--font-mono\)/);
    expect(ghostCss).toMatch(/\.ghost-node__name\s*\{[^}]*color:\s*var\(--color-text-primary\)/);
    expect(ghostCss).toMatch(/\.ghost-node__kind\s*\{[^}]*color:\s*var\(--color-text-secondary\)/);
  });

  it("sits its text on the page, where primary and secondary text meet the contrast floor", () => {
    for (const label of ["text-primary on bg", "text-secondary on bg"]) {
      const row = PALETTE_PAIRS.find((p) => p.label === label);
      expect(row, label).toBeDefined();
      if (row !== undefined) {
        expect(row.minRatio).toBeGreaterThanOrEqual(4.5);
        expect(wcagRatio(row.fg, row.bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
    // No background on the text box, so the text never sits on the translucent fill.
    expect(ghostCss).not.toMatch(/\.ghost-node(__label|__name|__kind)?\s*\{[^}]*background/);
  });

  it("drifts slowly and does not use an important flag, so reduced motion can switch it off", () => {
    expect(ghostCss).toMatch(/\.ghost-node\s*\{[^}]*animation:\s*ghost-drift\s+5s/);
    expect(ghostCss).toContain("@keyframes ghost-drift");
    expect(ghostCss).not.toContain("!important");
  });
});
