// reviewFindingsStyle.test.ts: CSS level regression tests for the outside review of
// 2026-12-02: F11 (hover and focus contrast) and F12 (long names on a 360px screen).
// jsdom does no layout, so F12 reads the rules the way the other style tests do.

import { describe, it, expect } from "vitest";
import { wcagRatio } from "../src/styles/contrast.js";
import { PALETTE_PAIRS } from "../src/styles/tokens.js";
import { readSource } from "./readSource.js";

const GLOBAL_CSS = readSource("styles/global.css");
const TOKENS_CSS = readSource("styles/tokens.css");

/** The declarations inside the rule with exactly this selector, or null. */
function ruleBody(css: string, selector: string): string | null {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, "m").exec(css);
  return match === null ? null : (match[1] ?? "");
}

/** Resolve var(--name) to the hex in tokens.css. */
function tokenHex(varExpr: string): string {
  const name = /var\((--[a-z0-9-]+)\)/.exec(varExpr)?.[1];
  if (name === undefined) throw new Error(`not a var(): ${varExpr}`);
  const hex = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(TOKENS_CSS)?.[1];
  if (hex === undefined) throw new Error(`${name} is not a hex token in tokens.css`);
  return hex.toLowerCase();
}

function declaration(body: string, property: string): string | null {
  const match = new RegExp(`(?:^|[;\\s])${property}:\\s*([^;]+);`).exec(body);
  return match === null ? null : (match[1] ?? "").trim();
}

function rowFor(fg: string, bg: string): { minRatio: number } | undefined {
  return PALETTE_PAIRS.find(
    (p) => p.fg.toLowerCase() === fg.toLowerCase() && p.bg.toLowerCase() === bg.toLowerCase()
  );
}

describe("F11: hover and focus pairs that carry text are in the contrast table", () => {
  const textPrimary = tokenHex("var(--color-text-primary)");

  it("the primary button hover background gives at least 4.5 to 1 with the button text", () => {
    const body = ruleBody(GLOBAL_CSS, ".btn--primary:hover:not(:disabled)");
    expect(body).not.toBeNull();
    const background = declaration(body ?? "", "background");
    expect(background).not.toBeNull();
    const bg = tokenHex(background ?? "");
    expect(wcagRatio(textPrimary, bg)).toBeGreaterThanOrEqual(4.5);
    const row = rowFor(textPrimary, bg);
    expect(row).toBeDefined();
    expect(row?.minRatio ?? 0).toBeGreaterThanOrEqual(4.5);
  });

  it("the primary button at rest is in the table", () => {
    const body = ruleBody(GLOBAL_CSS, ".btn--primary");
    const bg = tokenHex(declaration(body ?? "", "background") ?? "");
    expect(wcagRatio(textPrimary, bg)).toBeGreaterThanOrEqual(4.5);
    expect(rowFor(textPrimary, bg)).toBeDefined();
  });

  it("the skip link on focus (dark text on the lantern colour) is in the table", () => {
    const body = ruleBody(GLOBAL_CSS, ".skip-link") ?? "";
    const fg = tokenHex(declaration(body, "color") ?? "");
    const bg = tokenHex(declaration(body, "background") ?? "");
    expect(wcagRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    expect(rowFor(fg, bg)).toBeDefined();
  });

  it("every hover or focus rule in global.css that sets a token background has that background in the table", () => {
    const ruleRe = /([^{}]+)\{([^}]*)\}/g;
    let checked = 0;
    for (const match of GLOBAL_CSS.matchAll(ruleRe)) {
      const selector = (match[1] ?? "").trim();
      if (!/:(hover|focus|focus-visible)/.test(selector)) continue;
      const background = declaration(match[2] ?? "", "background");
      if (background === null || !background.startsWith("var(")) continue;
      const bg = tokenHex(background);
      checked += 1;
      expect(
        PALETTE_PAIRS.some((p) => p.bg.toLowerCase() === bg),
        `${selector} uses ${bg} as a background and the table has no row for it`
      ).toBe(true);
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe("F12: a long dependency name wraps inside its row", () => {
  const review = readSource("stages/ReviewStage.css");
  const scenario = readSource("stages/ScenarioStage.css");

  it("the review step name can break and shrink", () => {
    const body = ruleBody(review, ".review-step__dep-name") ?? "";
    expect(body).toMatch(/overflow-wrap:\s*anywhere/);
    expect(body).toMatch(/min-width:\s*0/);
  });

  it("the review step card and list can shrink below the width of a long word", () => {
    expect(ruleBody(review, ".review-step") ?? "").toMatch(/min-width:\s*0/);
    expect(ruleBody(review, ".review-steps") ?? "").toMatch(/min-width:\s*0/);
  });

  it("the scenario checkbox row can break and shrink", () => {
    const body = ruleBody(scenario, ".scenario-stage__checkbox-row") ?? "";
    expect(body).toMatch(/overflow-wrap:\s*anywhere/);
    expect(body).toMatch(/min-width:\s*0/);
    expect(ruleBody(scenario, ".scenario-stage__group") ?? "").toMatch(/min-width:\s*0/);
  });
});
