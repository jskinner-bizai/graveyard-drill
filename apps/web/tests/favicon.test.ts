// favicon.test.ts: the page icon. A favicon cannot read CSS variables, so apps/web/public/favicon.svg
// is the one file outside the token files that may hold raw colour values. Every value in it
// must be copied from tokens.css. styleRules.test.ts stays strict for everything under src.

import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readSource } from "./readSource.js";

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const faviconPath = join(WEB_ROOT, "public", "favicon.svg");
const indexHtml = readFileSync(join(WEB_ROOT, "index.html"), "utf8");
const tokensCss = readSource("styles/tokens.css").toLowerCase();

describe("favicon", () => {
  it("exists as apps/web/public/favicon.svg and is a small arched headstone", () => {
    expect(existsSync(faviconPath)).toBe(true);
    const svg = readFileSync(faviconPath, "utf8");
    expect(svg).toMatch(/<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).toMatch(/viewBox="0 0 64 64"/);
    // One arch: a curve on top of two straight sides.
    expect(svg).toMatch(/<path[^>]*d="[^"]*Q[^"]*Q[^"]*"/);
    expect(svg.length).toBeLessThan(1500);
  });

  it("holds raw colours, and every one is a value copied from tokens.css", () => {
    const svg = readFileSync(faviconPath, "utf8");
    const colours = [...svg.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toLowerCase());
    expect(colours.length).toBeGreaterThanOrEqual(3);
    for (const colour of colours) {
      expect(tokensCss, colour).toContain(colour);
    }
  });

  it("has no script, no text, no image and no outside reference", () => {
    const svg = readFileSync(faviconPath, "utf8");
    expect(svg).not.toMatch(/<script|<text|<image|<style|<foreignObject/i);
    expect(svg).not.toMatch(/href\s*=|url\(|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
  });

  it("is linked from index.html, so the page no longer asks for /favicon.ico", () => {
    expect(indexHtml).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg" />');
    expect(indexHtml).not.toContain("favicon.ico");
  });

  it("is not under src, so the colour rule in styleRules.test.ts is unchanged", () => {
    expect(faviconPath.includes(`${join("apps", "web", "src")}`)).toBe(false);
  });
});
