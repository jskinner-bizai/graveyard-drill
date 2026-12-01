// SceneHeader.test.tsx: name and tagline in a sibling header, a decorative SVG with no
// text, the shared arched stones, the tree, the moon halo, the fence and the two fog bands.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SceneHeader } from "../src/components/SceneHeader.js";
import { StepMarker } from "../src/components/StepMarker.js";
import { STONE_PATH } from "../src/components/stonePath.js";
import {
  MOON,
  RIGHT_ZONE_MIN_X,
  STONES,
  TITLE_CLEAR_BELOW_Y,
  TREE,
  stoneReach,
} from "../src/components/sceneGeometry.js";
import { readSource } from "./readSource.js";

const sceneCss = readSource("components/SceneHeader.css");

describe("SceneHeader: structure and text", () => {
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
    expect(svg?.querySelector("title")).toBeNull();
  });
});

describe("SceneHeader: headstones", () => {
  it("draws the stones with the same arched outline as StepMarker", () => {
    const { container } = render(<SceneHeader />);
    const shared = container.querySelector("defs path#scene-stone");
    expect(shared?.getAttribute("d")).toBe(STONE_PATH);

    const marker = render(<StepMarker index={1} title="Gate" state="default" />);
    const markerStone = marker.container.querySelector(".step-marker__stone");
    expect(markerStone?.getAttribute("d")).toBe(STONE_PATH);
  });

  it("uses the shared outline for every stone, at varied heights", () => {
    const { container } = render(<SceneHeader />);
    const stones = container.querySelectorAll("use.scene-header__stone");
    expect(stones).toHaveLength(STONES.length);
    for (const stone of Array.from(stones)) {
      expect(stone.getAttribute("href")).toBe("#scene-stone");
    }
    const heights = new Set(STONES.map((s) => s.h));
    expect(heights.size).toBeGreaterThanOrEqual(8);
  });

  it("leans exactly one stone and puts a cross on exactly one", () => {
    const { container } = render(<SceneHeader />);
    const leaning = Array.from(container.querySelectorAll("use.scene-header__stone")).filter(
      (el) => (el.getAttribute("transform") ?? "").startsWith("rotate(")
    );
    expect(leaning).toHaveLength(1);
    const tilt = STONES.find((s) => s.tilt !== undefined)?.tilt ?? 0;
    expect(Math.abs(tilt)).toBeGreaterThanOrEqual(3);
    expect(Math.abs(tilt)).toBeLessThanOrEqual(10);
    expect(container.querySelectorAll(".scene-header__cross")).toHaveLength(1);
  });

  it("colours stones like StepMarker stones, from the headstone tokens", () => {
    expect(sceneCss).toMatch(
      /\.scene-header__stone,\s*\.scene-header__cross\s*\{[^}]*fill:\s*var\(--color-headstone\)[^}]*stroke:\s*var\(--color-headstone-top\)/
    );
  });

  it("keeps every silhouette out from behind the name and tagline", () => {
    // Nothing rises above the title line in the left of the scene.
    for (const stone of STONES) {
      expect(stoneReach(stone)).toBeGreaterThanOrEqual(TITLE_CLEAR_BELOW_Y);
    }
    // The moon, its halo and the tree stay in the right zone.
    expect(MOON.cx - MOON.haloR).toBeGreaterThanOrEqual(RIGHT_ZONE_MIN_X);
    for (const limb of TREE) {
      for (const pair of limb.d.matchAll(/(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)/g)) {
        expect(Number(pair[1] ?? "0")).toBeGreaterThanOrEqual(RIGHT_ZONE_MIN_X);
      }
    }
  });
});

describe("SceneHeader: tree, moon, ground and fence", () => {
  it("draws a bare tree on one side", () => {
    const { container } = render(<SceneHeader />);
    const limbs = container.querySelectorAll(".scene-header__tree path");
    expect(limbs).toHaveLength(TREE.length);
    expect(limbs.length).toBeGreaterThanOrEqual(5);
  });

  it("gives the moon a soft halo built from token colours", () => {
    const { container } = render(<SceneHeader />);
    expect(container.querySelector(".scene-header__moon")).not.toBeNull();
    const halo = container.querySelector(".scene-header__halo");
    expect(halo?.getAttribute("fill")).toBe("url(#scene-moon-halo)");
    expect(container.querySelector("#scene-moon-halo")).not.toBeNull();
    expect(sceneCss).toMatch(/\.scene-header__halo-inner\s*\{[^}]*stop-color:\s*var\(--color-moon-fill\)/);
    expect(sceneCss).toMatch(
      /\.scene-header__halo-outer\s*\{[^}]*stop-color:\s*var\(--color-moon-halo-clear\)/
    );
    expect(sceneCss).toMatch(/\.scene-header__moon\s*\{[^}]*fill:\s*var\(--color-moon-disc\)/);
  });

  it("draws a ground line with the fence after it, so the fence is in front", () => {
    const { container } = render(<SceneHeader />);
    const ground = container.querySelector(".scene-header__ground-line");
    const rail = container.querySelector(".scene-header__rail");
    const pickets = container.querySelector(".scene-header__pickets");
    expect(ground).not.toBeNull();
    expect(rail).not.toBeNull();
    expect(pickets).not.toBeNull();
    if (ground === null || pickets === null) return;
    expect(ground.compareDocumentPosition(pickets) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("SceneHeader: fog", () => {
  it("has two fog bands, hidden from assistive technology", () => {
    const { container } = render(<SceneHeader />);
    const bands = container.querySelectorAll(".scene-header__fog");
    expect(bands).toHaveLength(2);
    for (const band of Array.from(bands)) {
      expect(band.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("drifts the two bands slowly in opposite directions", () => {
    expect(sceneCss).toMatch(/\.scene-header__fog--low\s*\{[^}]*animation:\s*fog-drift-left\s+\d+s/);
    expect(sceneCss).toMatch(/\.scene-header__fog--high\s*\{[^}]*animation:\s*fog-drift-right\s+\d+s/);
    expect(sceneCss).toMatch(
      /@keyframes fog-drift-left\s*\{\s*from\s*\{[^}]*translateX\(0\)[^}]*\}\s*to\s*\{[^}]*translateX\(-50%\)/
    );
    expect(sceneCss).toMatch(
      /@keyframes fog-drift-right\s*\{\s*from\s*\{[^}]*translateX\(-50%\)[^}]*\}\s*to\s*\{[^}]*translateX\(0\)/
    );
  });

  it("makes the fog visible and leaves clicks alone", () => {
    expect(sceneCss).toMatch(/\.scene-header__fog\s*\{[^}]*pointer-events:\s*none/);
    expect(sceneCss).toContain("var(--color-fog-mist)");
    expect(sceneCss).toContain("var(--color-fog-mist-faint)");
    expect(sceneCss).toContain("var(--color-fog-clear)");
  });
});

describe("SceneHeader: size", () => {
  it("is 200px tall on wide screens and shorter on narrow ones", () => {
    expect(sceneCss).toMatch(/\.scene-header\s*\{[^}]*height:\s*200px/);
    const narrow = sceneCss.slice(sceneCss.indexOf("@media (max-width: 639px)"));
    expect(narrow).toMatch(/\.scene-header__svg\s*\{[^}]*height:\s*110px/);
    // On narrow screens the name sits above the scene, not over it.
    expect(narrow).toMatch(/\.scene-header__title-block\s*\{[^}]*position:\s*static/);
  });

  it("sets the name and tagline from the type tokens", () => {
    expect(sceneCss).toMatch(/\.scene-header__title\s*\{[^}]*font-size:\s*var\(--text-2xl\)/);
    expect(sceneCss).toMatch(/\.scene-header__tagline\s*\{[^}]*font-size:\s*var\(--text-sm\)/);
  });
});
