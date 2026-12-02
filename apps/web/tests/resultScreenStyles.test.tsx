// resultScreenStyles.test.tsx: the step id look, the stored source of an earlier run,
// and the rule that every static class name has a CSS rule. Everything reads the real
// CSS and TSX files from disk, and the rendered checks drive the real App.

import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parseRunbook } from "@graveyard-drill/engine";
import App from "../src/App.js";
import { SOURCE_RUN_HEADING } from "../src/copy.js";
import { wcagRatio } from "../src/styles/contrast.js";
import { PALETTE_PAIRS } from "../src/styles/tokens.js";
import { readSource, readSourceFiles } from "./readSource.js";

afterEach(() => {
  cleanup();
});

type User = ReturnType<typeof userEvent.setup>;

const SINGLE_DOC = ["# Single", "", "## Use the thing", "Required: `A` (resource)", ""].join("\n");

const GLOBAL_CSS = readSource("styles/global.css");
const TOKENS_CSS = readSource("styles/tokens.css");
const REVIEW_CSS = readSource("stages/ReviewStage.css");
const DEAD_CSS = readSource("stages/DeadStepStage.css");
const REHEARSAL_CSS = readSource("stages/RehearsalStage.css");

/** The declarations inside the rule with exactly this selector, or null. */
function ruleBody(css: string, selector: string): string | null {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, "m").exec(css);
  return match === null ? null : (match[1] ?? "");
}

function declaration(body: string, property: string): string | null {
  const match = new RegExp(`(?:^|[;\\s])${property}:\\s*([^;]+);`).exec(body);
  return match === null ? null : (match[1] ?? "").trim();
}

function tokenHex(varExpr: string): string {
  const name = /var\((--[a-z0-9-]+)\)/.exec(varExpr)?.[1];
  if (name === undefined) throw new Error(`not a var(): ${varExpr}`);
  const hex = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(TOKENS_CSS)?.[1];
  if (hex === undefined) throw new Error(`${name} is not a hex token in tokens.css`);
  return hex.toLowerCase();
}

function setText(text: string): void {
  fireEvent.change(screen.getByLabelText(/Runbook text/i), { target: { value: text } });
}

async function click(user: User, name: RegExp | string): Promise<void> {
  await user.click(screen.getByRole("button", { name }));
}

async function toReview(user: User, text: string): Promise<void> {
  setText(text);
  await click(user, /Review steps/i);
}

async function toScenario(user: User, text: string): Promise<void> {
  await toReview(user, text);
  await click(user, /Accept all proposed/i);
  await click(user, /Start scenario/i);
}

describe("step id: one look everywhere", () => {
  it("the shared .step-id rule is mono, the small text token and text-secondary", () => {
    const body = ruleBody(GLOBAL_CSS, ".step-id");
    expect(body).not.toBeNull();
    expect(declaration(body ?? "", "font-family")).toBe("var(--font-mono)");
    expect(declaration(body ?? "", "font-size")).toBe("var(--text-sm)");
    expect(declaration(body ?? "", "color")).toBe("var(--color-text-secondary)");
  });

  it("its colour on the surface the step id sits on is in the contrast table and passes AA", () => {
    const fg = tokenHex("var(--color-text-secondary)");
    const bg = tokenHex("var(--color-surface)");
    const row = PALETTE_PAIRS.find(
      (p) => p.fg.toLowerCase() === fg && p.bg.toLowerCase() === bg
    );
    expect(row).toBeDefined();
    expect(row?.minRatio ?? 0).toBeGreaterThanOrEqual(4.5);
    expect(wcagRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("the review card and dead step wrappers add spacing only", () => {
    for (const [css, selector] of [
      [REVIEW_CSS, ".review-step__id"],
      [DEAD_CSS, ".dead-step-stage__step-id"],
    ] as const) {
      const body = ruleBody(css, selector);
      expect(body, selector).not.toBeNull();
      expect(body ?? "", selector).not.toMatch(/font-|(^|[\s;])color:/);
      expect(body ?? "", selector).toMatch(/margin-bottom:/);
    }
  });

  it("every element that renders STEP_ID_TAG in a .tsx file under src has the step-id class", () => {
    let total = 0;
    for (const [path, text] of Object.entries(readSourceFiles([".tsx"]))) {
      const uses = text.split("STEP_ID_TAG(").length - 1;
      if (uses === 0) continue;
      const matches = [...text.matchAll(/<(\w+)([^>]*)>\s*\{STEP_ID_TAG\(/g)];
      expect(matches.length, `${path} renders a step id outside a plain element`).toBe(uses);
      for (const m of matches) {
        expect(m[2] ?? "", path).toMatch(/className="[^"]*\bstep-id\b[^"]*"/);
      }
      total += uses;
    }
    expect(total).toBeGreaterThanOrEqual(2);
  });

  it("the review card step id has the shared class", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toReview(user, SINGLE_DOC);
    const id = document.querySelector(".review-step__id");
    expect(id?.textContent).toBe("id step-3");
    expect(id?.classList.contains("step-id")).toBe(true);
  });

  it("the dead step id has the shared class, on its own line between the title and the sentence", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, SINGLE_DOC);
    await click(user, /Run rehearsal/i);
    const id = document.querySelector(".dead-step-stage__step-id");
    expect(id).not.toBeNull();
    expect(id?.tagName).toBe("P");
    expect(id?.textContent).toBe("id step-3");
    expect(id?.classList.contains("step-id")).toBe(true);
    expect(id?.previousElementSibling?.classList.contains("dead-step-stage__step-title")).toBe(true);
    expect(id?.nextElementSibling?.classList.contains("dead-step-stage__step-info")).toBe(true);
  });
});

describe("stored source of an earlier run", () => {
  it("the box has the dead step source look, about 24 lines of height, and scrolls inside", () => {
    const box = ruleBody(REHEARSAL_CSS, ".rehearsal-stage__source-body");
    const reference = ruleBody(DEAD_CSS, ".dead-step-stage__source");
    expect(box).not.toBeNull();
    expect(reference).not.toBeNull();
    for (const property of ["background", "border", "border-radius", "padding"]) {
      const value = declaration(box ?? "", property);
      expect(value, property).not.toBeNull();
      expect(value, property).toBe(declaration(reference ?? "", property));
    }
    expect(box ?? "").toMatch(/max-height:\s*calc\(24 \*/);
    expect(box ?? "").toMatch(/overflow(-y)?:\s*(auto|scroll)\s*;/);
  });

  it("the block and its heading have rules", () => {
    expect(ruleBody(REHEARSAL_CSS, ".rehearsal-stage__source")).not.toBeNull();
    const heading = ruleBody(REHEARSAL_CSS, ".rehearsal-stage__source-heading");
    expect(heading).not.toBeNull();
    expect(declaration(heading ?? "", "font-size")).toBe("var(--text-lg)");
  });

  it("LineGutter keeps the numbers, the mono text and the wrapping at spaces for it", () => {
    const gutter = readSource("components/LineGutter.css");
    expect(ruleBody(gutter, ".line-gutter") ?? "").toMatch(/font-family:\s*var\(--font-mono\)/);
    expect(ruleBody(gutter, ".line-gutter__number") ?? "").toMatch(/width:\s*48px/);
    expect(ruleBody(gutter, ".line-gutter__content") ?? "").toMatch(/overflow-wrap:\s*break-word/);
    expect(ruleBody(gutter, ".line-gutter__content") ?? "").toMatch(/word-break:\s*normal/);
  });

  it("opening run 1 shows a heading with the run and revision, and the box is a labelled tab stop", async () => {
    const user = userEvent.setup();
    render(<App />);
    await toScenario(user, SINGLE_DOC);
    await user.click(screen.getByRole("checkbox", { name: "A" }));
    await click(user, /Run rehearsal/i);

    await click(user, /Edit runbook/i);
    setText(SINGLE_DOC.replace("# Single", "# Single two"));
    await click(user, /Review steps/i);
    await click(user, /Accept all proposed/i);
    await click(user, /Start scenario/i);
    await click(user, /Run rehearsal/i);

    await user.click(screen.getByRole("button", { name: /^Run 1:/ }));
    const heading = SOURCE_RUN_HEADING(1, parseRunbook(SINGLE_DOC).revisionId.slice(0, 8));
    expect(screen.getByRole("heading", { name: heading })).toBeDefined();

    const box = screen.getByRole("region", { name: heading });
    expect(box.classList.contains("rehearsal-stage__source-body")).toBe(true);
    expect(box.getAttribute("tabindex")).toBe("0");

    // LineGutter renders it: one numbered row per line, no second copy of the markup.
    expect(box.querySelectorAll(".line-gutter")).toHaveLength(1);
    expect(box.querySelectorAll(".line-gutter__row")).toHaveLength(SINGLE_DOC.split("\n").length);
    expect(box.querySelectorAll(".line-gutter__number")[0]?.textContent).toBe("1");

    // Reachable from the keyboard.
    let steps = 0;
    while (document.activeElement !== box && steps < 80) {
      await user.tab();
      steps += 1;
    }
    expect(document.activeElement).toBe(box);
  });
});

describe("every static class name has a rule", () => {
  function classLists(source: string): string[] {
    const names: string[] = [];
    const add = (list: string): void => {
      for (const token of list.split(/\s+/)) {
        // A token that ends in a hyphen or underscore is the front half of a name that
        // is finished at run time, such as step-marker-- plus the state.
        if (token !== "" && !/[-_]$/.test(token)) names.push(token);
      }
    };
    for (const m of source.matchAll(/className="([^"]*)"/g)) add(m[1] ?? "");
    for (const m of source.matchAll(/className=\{`([^`]*)`\}/g)) {
      const template = m[1] ?? "";
      for (const part of template.matchAll(/(?:^|\s)\$\{[^}]*\}/g)) {
        // Only a ${...} that stands alone is a class list. One glued to a prefix, as in
        // outcome--${state}, finishes a name whose front half is skipped above.
        for (const quoted of part[0].matchAll(/"([^"]*)"/g)) add(quoted[1] ?? "");
      }
      add(template.replace(/\$\{[^}]*\}/g, " "));
    }
    for (const m of source.matchAll(/className=\{([^`{}][^}]*)\}/g)) {
      for (const quoted of (m[1] ?? "").matchAll(/"([^"]*)"/g)) add(quoted[1] ?? "");
    }
    return names;
  }

  it("no className in a .tsx file under src names a class that no .css file defines", () => {
    const defined = new Set<string>();
    for (const text of Object.values(readSourceFiles([".css"]))) {
      const withoutComments = text.replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of withoutComments.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
        defined.add(m[1] ?? "");
      }
    }
    expect(defined.has("step-id")).toBe(true);

    const missing: string[] = [];
    let seen = 0;
    for (const [path, text] of Object.entries(readSourceFiles([".tsx"]))) {
      for (const name of classLists(text)) {
        seen += 1;
        if (!defined.has(name)) missing.push(`${path}: ${name}`);
      }
    }
    expect(seen).toBeGreaterThan(50);
    expect(missing).toEqual([]);
  });
});
