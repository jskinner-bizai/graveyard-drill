// walkCss.test.ts: the rehearsal walk is CSS only. Tests read the CSS text and the source,
// because jsdom does not run CSS animations. They check the rules, not the timing.

import { describe, it, expect } from "vitest";
import { readSource } from "./readSource.js";

const walkCss = readSource("styles/walk.css");
const globalCss = readSource("styles/global.css");
const reducedMotionCss = readSource("styles/reduced-motion.css");

function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "");
}

const css = stripComments(walkCss);

// The @keyframes blocks, by name, and everything else.
const KEYFRAMES = [...css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^}]*\})*[^}]*)\}/g)];
const rulesOnly = css.replace(/@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, "");
const RULES = rulesOnly
  .split("}")
  .map((chunk) => chunk.trim())
  .filter((chunk) => chunk.length > 0)
  .map((chunk) => {
    const open = chunk.indexOf("{");
    return { selector: chunk.slice(0, open).trim(), body: chunk.slice(open + 1) };
  });

describe("walk.css: resting style is the final state", () => {
  it("defines the four keyframes by name", () => {
    expect(KEYFRAMES.map((m) => m[1])).toEqual([
      "walk-stone",
      "walk-draw",
      "walk-thread",
      "walk-fade",
    ]);
  });

  it("only animates FROM a start look, so the end of every animation is the resting style", () => {
    for (const m of KEYFRAMES) {
      const body = m[2] ?? "";
      expect(body, m[1]).toMatch(/\bfrom\s*\{/);
      expect(body, m[1]).not.toMatch(/\bto\s*\{/);
      expect(body, m[1]).not.toMatch(/\d+%\s*\{/);
    }
  });

  it("every animation uses fill mode backwards, so the end state needs no fill", () => {
    const animations = [...css.matchAll(/(?<![-\w])animation:\s*([^;]+);/g)];
    expect(animations.length).toBeGreaterThanOrEqual(8);
    for (const m of animations) {
      expect(m[1], m[0]).toMatch(/\bbackwards\b/);
      expect(m[1], m[0]).not.toMatch(/\b(forwards|both|infinite)\b/);
    }
  });

  it("every delay is the step position times the beat, through calc", () => {
    const delays = [...css.matchAll(/animation-delay:\s*([^;]+);/g)];
    expect(delays.length).toBeGreaterThanOrEqual(8);
    for (const m of delays) {
      expect(m[1], m[0]).toMatch(/^calc\(.*var\(--walk-step\).*var\(--walk-beat\).*\)$/);
    }
  });

  it("every animation duration comes from the beat custom property", () => {
    for (const m of css.matchAll(/(?<![-\w])animation:\s*([^;]+);/g)) {
      expect(m[1], m[0]).toMatch(/var\(--walk-beat\)/);
    }
  });

  it("applies every rule only under the walk class, so no class means no walk", () => {
    expect(RULES.length).toBeGreaterThan(8);
    for (const { selector } of RULES) {
      for (const part of selector.split(",")) {
        expect(part.trim(), selector).toMatch(/^\.graveyard-walk\b/);
      }
    }
  });

  it("starts from existing tokens and holds no colour value", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    const stone = KEYFRAMES.find((m) => m[1] === "walk-stone")?.[2] ?? "";
    expect(stone).toContain("var(--color-headstone)");
    expect(stone).toContain("var(--color-headstone-top)");
  });

  it("gives the crack a whole-stroke dash at rest and an offset that hides it at the start", () => {
    expect(css).toMatch(
      /\.graveyard-walk \.step-marker__crack\s*\{[^}]*stroke-dasharray:\s*1;[^}]*stroke-dashoffset:\s*0;/
    );
    const draw = KEYFRAMES.find((m) => m[1] === "walk-draw")?.[2] ?? "";
    expect(draw).toMatch(/stroke-dashoffset:\s*1/);
  });

  it("draws a thread from the stone above to the stone below with a clip that opens downward", () => {
    expect(css).toMatch(/\.graveyard-walk \.thread-line__svg\s*\{[^}]*clip-path:\s*inset\(-2px -4px -2px -4px\)/);
    const thread = KEYFRAMES.find((m) => m[1] === "walk-thread")?.[2] ?? "";
    expect(thread).toMatch(/clip-path:\s*inset\(-2px -4px 100% -4px\)/);
  });

  it("snaps the thread by fading the frayed ends in half a beat after the strands", () => {
    expect(css).toMatch(
      /\.graveyard-walk \.thread-line--broken \.thread-line__fray\s*\{[^}]*animation:\s*walk-fade[^}]*animation-delay:\s*calc\(\(var\(--walk-step\) \+ 0\.5\)/
    );
  });

  it("makes the label of the blocked stone wait one beat for the crack", () => {
    expect(css).toMatch(
      /\.graveyard-walk \.step-marker--blocked \.step-marker__label\s*\{[^}]*animation-delay:\s*calc\(\(var\(--walk-step\) \+ 1\)/
    );
  });
});

describe("walk.css: nothing becomes unreachable while it fades in", () => {
  it("never changes display, visibility, pointer events or focusability", () => {
    expect(css).not.toMatch(/\b(display|visibility|pointer-events|content-visibility)\s*:/);
  });

  it("the keyframes change only paint properties", () => {
    const allowed = new Set(["fill", "stroke", "opacity", "stroke-dashoffset", "clip-path"]);
    for (const m of KEYFRAMES) {
      const props = [...(m[2] ?? "").matchAll(/([a-z-]+)\s*:/g)].map((p) => p[1] ?? "");
      for (const prop of props) {
        expect(allowed.has(prop), `${m[1] ?? ""} sets ${prop}`).toBe(true);
      }
    }
  });
});

describe("walk: reduced motion and no script", () => {
  it("the reduced motion rule removes every animation, and walk.css raises no priority", () => {
    expect(reducedMotionCss).toMatch(/animation:\s*none\s*!important/);
    expect(globalCss).toContain('@import "./reduced-motion.css"');
    expect(walkCss).not.toContain("!important");
  });

  it("the files that carry the walk use no timer, no animation frame and no animate call", () => {
    const files = [
      "App.tsx",
      "stages/RehearsalStage.tsx",
      "stages/DeadStepStage.tsx",
      "components/StepMarker.tsx",
      "components/ThreadLine.tsx",
      "components/TraceList.tsx",
      "components/walkPlan.ts",
    ];
    for (const file of files) {
      const text = readSource(file);
      expect(text, file).not.toMatch(/setTimeout|setInterval|requestAnimationFrame|\.animate\(|Date\.now|Math\.random/);
    }
  });

  it("both result stages load walk.css and set the walk class on their root", () => {
    for (const file of ["stages/RehearsalStage.tsx", "stages/DeadStepStage.tsx"]) {
      const text = readSource(file);
      expect(text, file).toContain('import "../styles/walk.css";');
      expect(text, file).toContain("graveyard-walk");
    }
  });

  it("both result stages fade their heading in with the tail beat, and only through opacity", () => {
    expect(css).toMatch(
      /\.graveyard-walk \.walk-in\s*\{[^}]*animation:\s*walk-fade var\(--walk-beat\) ease-out backwards;[^}]*animation-delay:\s*calc\(var\(--walk-step\) \* var\(--walk-beat\)\)/
    );
    for (const file of ["stages/RehearsalStage.tsx", "stages/DeadStepStage.tsx"]) {
      const text = readSource(file);
      expect(text, file).toContain('className="stage-heading walk-in"');
      expect(text, file).toMatch(/key=\{`heading-\$\{runKey\}`\}/);
      expect(text, file).toMatch(/style=\{walkStepStyle\(plan\.tailStep\)\}\s*>\s*\{(REHEARSAL|DEAD)_HEADING\}/);
    }
  });

  it("the reducer and the selectors hold no walk state", () => {
    for (const file of ["session/reducer.ts", "session/selectors.ts", "session/types.ts"]) {
      expect(readSource(file), file).not.toMatch(/walkRun|walkStep|walking|graveyard-walk|--walk/i);
    }
  });
});
