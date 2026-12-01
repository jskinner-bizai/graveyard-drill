// styleRules.test.ts: source level rules for colour and text size.
// No raw colour outside the token files, a 13px text floor, and tokens.css in step with tokens.ts.
// Source text is read from disk through readSource.ts, because Vitest returns an empty
// string for CSS files imported with ?raw.

import { describe, it, expect } from "vitest";
import { DERIVED_TOKENS } from "../src/styles/tokens.js";
import { readSource, readSourceFiles } from "./readSource.js";

const tokensCss = readSource("styles/tokens.css");
const globalCss = readSource("styles/global.css");

const cssFiles = readSourceFiles([".css"]);
const tsxFiles = readSourceFiles([".tsx"]);
const tsFiles = readSourceFiles([".ts"]);

const RAW_COLOUR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;

function stripCssComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "");
}

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

// The two files that are allowed to hold raw colour values.
function isTokenFile(path: string): boolean {
  return path === "src/styles/tokens.css" || path === "src/styles/tokens.ts";
}

describe("no raw colour outside the token files", () => {
  it("finds the source files it is meant to scan", () => {
    expect(Object.keys(cssFiles).length).toBeGreaterThan(10);
    expect(Object.keys(tsxFiles).length).toBeGreaterThan(10);
    expect(Object.keys(tsFiles).length).toBeGreaterThan(5);
    expect(Object.keys(cssFiles)).toContain("src/styles/tokens.css");
    expect(Object.keys(tsFiles)).toContain("src/styles/tokens.ts");
  });

  it("the token files really do hold colour, so the pattern is not matching nothing", () => {
    expect(tokensCss).toMatch(RAW_COLOUR);
    expect(tsFiles["src/styles/tokens.ts"]).toMatch(RAW_COLOUR);
  });

  for (const [path, text] of Object.entries(cssFiles)) {
    if (isTokenFile(path)) continue;
    it(`${path} uses only var(--color-*) for colour`, () => {
      expect(stripCssComments(text)).not.toMatch(RAW_COLOUR);
    });
  }

  for (const [path, text] of [...Object.entries(tsFiles), ...Object.entries(tsxFiles)]) {
    if (isTokenFile(path)) continue;
    it(`${path} has no colour literal`, () => {
      expect(stripCodeComments(text)).not.toMatch(RAW_COLOUR);
    });
  }
});

describe("13px text floor", () => {
  it("every type token is at or above 0.8125rem", () => {
    const matches = [...tokensCss.matchAll(/--text-(sm|base|lg|xl|2xl):\s*([\d.]+)rem;/g)];
    expect(matches).toHaveLength(5);
    for (const m of matches) {
      expect(Number(m[2])).toBeGreaterThanOrEqual(0.8125);
    }
  });

  it("global.css raises form controls and small text to the floor", () => {
    expect(globalCss).toMatch(/button\s*\{[^}]*font-size:\s*max\(1em,\s*var\(--text-sm\)\)/);
    expect(globalCss).toMatch(/sup\s*\{[^}]*font-size:\s*max\([^)]*,\s*var\(--text-sm\)\)/);
  });

  for (const [path, text] of Object.entries(cssFiles)) {
    it(`${path} sets font-size only from the type tokens or the floor`, () => {
      const sizes = [...stripCssComments(text).matchAll(/font-size:\s*([^;}]+)[;}]/g)];
      for (const m of sizes) {
        const value = (m[1] ?? "").trim();
        const fromToken = /^var\(--text-(sm|base|lg|xl|2xl)\)$/.test(value);
        const fromFloor = /^max\(.*var\(--text-sm\)\)$/.test(value);
        expect(fromToken || fromFloor, `${path}: font-size ${value}`).toBe(true);
      }
    });
  }

  for (const [path, text] of Object.entries(tsxFiles)) {
    it(`${path} has no numeric font size under 13`, () => {
      for (const m of stripCodeComments(text).matchAll(/fontSize=["{]+(\d+)/g)) {
        expect(Number(m[1])).toBeGreaterThanOrEqual(13);
      }
    });
  }
});

describe("tokens.css and tokens.ts", () => {
  for (const [name, value] of Object.entries(DERIVED_TOKENS)) {
    it(`tokens.css defines ${name} as ${value}`, () => {
      expect(tokensCss).toContain(`${name}: ${value};`);
    });
  }
});
