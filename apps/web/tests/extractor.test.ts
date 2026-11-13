// extractor.test.ts -- unit and property tests for extractDependencies.

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { extractDependencies } from "../src/extractor/dependencyExtractor.js";
import type { ParsedStep } from "@graveyard-drill/engine";
import { parseRunbook } from "@graveyard-drill/engine";
import { cacheFlushRaw } from "../src/fixtures.js";

// Helper: find a step by title substring from a parsed runbook.
function stepByTitle(text: string, titleFragment: string): ParsedStep {
  const parsed = parseRunbook(text);
  const found = parsed.steps.find((s) =>
    s.title.toLowerCase().includes(titleFragment.toLowerCase())
  );
  if (found === undefined) {
    throw new Error("Step not found: " + titleFragment);
  }
  return found;
}

describe("extractDependencies -- unit tests against cache-flush-drill", () => {
  it("Check current cache hit rate step yields exactly one proposal", () => {
    const step = stepByTitle(cacheFlushRaw, "check current cache hit rate");
    const proposals = extractDependencies(step);
    expect(proposals).toHaveLength(1);
    expect(proposals[0]?.name).toBe("cache-host-reachable");
    expect(proposals[0]?.kind).toBe("resource");
  });

  it("Enable read-only mode step yields two proposals in document order", () => {
    const step = stepByTitle(cacheFlushRaw, "enable read-only mode");
    const proposals = extractDependencies(step);
    expect(proposals).toHaveLength(2);
    expect(proposals[0]?.name).toBe("app-read-only-mode");
    expect(proposals[0]?.kind).toBe("resource");
    expect(proposals[1]?.name).toBe("ops-team-notified");
    expect(proposals[1]?.kind).toBe("assumption");
  });

  it("Obtain flush permission step yields one proposal for cache-flush-permission", () => {
    const step = stepByTitle(cacheFlushRaw, "obtain flush permission");
    const proposals = extractDependencies(step);
    expect(proposals).toHaveLength(1);
    expect(proposals[0]?.name).toBe("cache-flush-permission");
  });

  it("step with no Required: line yields empty array", () => {
    const step: ParsedStep = {
      id: "step-1",
      title: "No deps step",
      sourceLines: { startLine: 1, endLine: 3 },
      bodyText: "Some body text without a required line.",
    };
    expect(extractDependencies(step)).toHaveLength(0);
  });

  it("Required: line with no backtick tokens yields empty array", () => {
    const step: ParsedStep = {
      id: "step-1",
      title: "Bad format step",
      sourceLines: { startLine: 1, endLine: 2 },
      bodyText: "Required: some free-form text without backtick tokens",
    };
    expect(extractDependencies(step)).toHaveLength(0);
  });
});

// Arbitrary for ParsedStep with reasonable body text that may contain Required: lines.
function arbitraryParsedStep(): fc.Arbitrary<ParsedStep> {
  // Build a body text that sometimes includes well-formed Required: lines.
  const nameArb = fc
    .stringMatching(/^[a-z][a-z0-9-]{1,20}$/)
    .filter((s) => s.length > 1);
  const kindArb = fc.constantFrom("resource", "assumption") as fc.Arbitrary<
    "resource" | "assumption"
  >;

  const requiredLineArb = fc
    .array(fc.tuple(nameArb, kindArb), { minLength: 0, maxLength: 3 })
    .map((tokens) => {
      if (tokens.length === 0) return "";
      const tokenStr = tokens.map(([n, k]) => `\`${n}\` (${k})`).join(", ");
      return "Required: " + tokenStr;
    });

  const bodyLinesArb = fc.array(
    fc.oneof(
      fc.stringMatching(/^[A-Za-z0-9 .,!?-]{0,50}$/),
      requiredLineArb
    ),
    { minLength: 1, maxLength: 10 }
  );

  return fc
    .tuple(
      fc.integer({ min: 1, max: 1000 }),
      fc.integer({ min: 1, max: 20 }),
      bodyLinesArb
    )
    .map(([startLine, span, bodyLines]): ParsedStep => {
      const bodyText = bodyLines.join("\n");
      return {
        id: "step-" + String(startLine),
        title: "Generated step",
        sourceLines: { startLine, endLine: startLine + span },
        bodyText,
      };
    });
}

describe("PW-1 Extractor name containment property", () => {
  it("every extracted name is a substring of step.bodyText", () => {
    fc.assert(
      fc.property(arbitraryParsedStep(), (step) => {
        const proposals = extractDependencies(step);
        return proposals.every((p) => step.bodyText.includes(p.name));
      }),
      { numRuns: 200 }
    );
  });
});
