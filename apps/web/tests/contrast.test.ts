// contrast.test.ts -- WCAG 2.1 contrast ratio assertions against PALETTE_PAIRS.
// No DOM dependency. Pure numeric test.

import { describe, it, expect } from "vitest";
import { wcagRatio } from "../src/styles/contrast.js";
import { PALETTE_PAIRS } from "../src/styles/tokens.js";

describe("WCAG contrast ratios", () => {
  for (const pair of PALETTE_PAIRS) {
    it(`${pair.label}: ratio >= ${String(pair.minRatio)}`, () => {
      const ratio = wcagRatio(pair.fg, pair.bg);
      expect(ratio).toBeGreaterThanOrEqual(pair.minRatio);
    });
  }
});
