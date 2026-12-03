/**
 * properties.test.ts: fast-check property-based tests for the engine.
 * Covers all twelve invariants (P-1 through P-12) from design.md.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateReport } from "../src/report.js";
import { parseRunbook } from "../src/parser.js";
import { runRehearsal } from "../src/rehearsal.js";
import type {
  Dependency,
  DependencyKind,
  ReportMetadata,
  Scenario,
  SourceRange,
  Step,
} from "../src/model.js";

// ── Arbitraries ───────────────────────────────────────────────────────────────

/** Safe non-empty identifier strings (avoid problematic control chars). */
const arbName: fc.Arbitrary<string> = fc
  .stringMatching(/^[a-z][a-z0-9-]{0,19}$/)
  .filter((s) => s.length > 0);

const arbDependencyKind: fc.Arbitrary<DependencyKind> = fc.constantFrom(
  "resource" as const,
  "assumption" as const,
);

const arbDependency: fc.Arbitrary<Dependency> = fc.record({
  name: arbName,
  kind: arbDependencyKind,
});

const arbSourceRange: fc.Arbitrary<SourceRange> = fc
  .nat({ max: 999 })
  .chain((start) =>
    fc.nat({ max: 10 }).map((delta) => ({
      startLine: start + 1,
      endLine: start + 1 + delta,
    })),
  );

/** Build a single Step at a specific 1-based line number. */
function arbStepAtLine(lineNumber: number): fc.Arbitrary<Step> {
  return fc
    .record({
      title: fc.string({ minLength: 1, maxLength: 40 }),
      requiredDependencies: fc.array(arbDependency, { maxLength: 3 }),
    })
    .map((s) => ({
      id: `step-${String(lineNumber)}`,
      title: s.title,
      sourceLines: { startLine: lineNumber, endLine: lineNumber + 2 },
      requiredDependencies: s.requiredDependencies,
    }));
}

/**
 * Build a list of Steps with distinct startLines (and thus distinct ids).
 * Uses reduce over a fixed-size array of unique line numbers so that
 * TypeScript can resolve the fc.Arbitrary<Step[]> type without spread.
 */
const arbSteps: fc.Arbitrary<Step[]> = fc
  .array(fc.nat({ max: 999 }), { minLength: 0, maxLength: 8 })
  .map((starts): number[] => [...new Set(starts)].sort((a, b) => a - b))
  .chain((uniqueLines) =>
    uniqueLines.reduce<fc.Arbitrary<Step[]>>(
      (accArb, line) =>
        fc
          .tuple(accArb, arbStepAtLine(line + 1))
          .map(([acc, step]) => [...acc, step]),
      fc.constant([] as Step[]),
    ),
  );

/** Build a Scenario whose available/confirmed sets may partially overlap dep names. */
const arbScenario: fc.Arbitrary<Scenario> = fc.record({
  name: arbName,
  availableResources: fc.array(arbName, { maxLength: 5 }),
  confirmedAssumptions: fc.array(arbName, { maxLength: 5 }),
});

/** Build a ReportMetadata. */
const arbMeta: fc.Arbitrary<ReportMetadata> = fc.record({
  runbookTitle: fc.string({ minLength: 1, maxLength: 40 }),
  scenarioName: arbName,
  totalSteps: fc.nat({ max: 20 }),
});

/**
 * Markdown text that always contains at least one step boundary (## heading).
 * Uses only printable ASCII to avoid regex edge cases.
 */
const arbMarkdownText: fc.Arbitrary<string> = fc
  .array(
    fc
      .string({ minLength: 0, maxLength: 30 })
      .filter((s) => !s.includes("\n") && !s.includes("\r")),
    { minLength: 1, maxLength: 10 },
  )
  .map((lines) => {
    // Guarantee at least one heading line so the parser finds steps.
    const withHeadings = lines.map((l, i) =>
      i % 3 === 0 ? `## Step ${String(i + 1)}` : l,
    );
    return withHeadings.join("\n");
  });

/** Two texts that differ in at least one character. */
const arbDistinctTexts: fc.Arbitrary<[string, string]> = fc
  .tuple(
    fc.string({ minLength: 0, maxLength: 100 }),
    fc.string({ minLength: 1, maxLength: 100 }),
  )
  .filter(([t1, t2]) => t1 !== t2);

// ── P-1 Determinism ───────────────────────────────────────────────────────────

describe("P-1 Determinism", () => {
  it("runRehearsal returns structurally equal Trace on every call with same input", () => {
    fc.assert(
      fc.property(
        arbSteps,
        arbScenario,
        fc.string({ minLength: 1 }),
        (steps, scenario, rid) => {
          const t1 = runRehearsal(steps, scenario, rid);
          const t2 = runRehearsal(steps, scenario, rid);
          expect(t1).toEqual(t2);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ── P-2 Revision binding ──────────────────────────────────────────────────────

describe("P-2 Revision binding", () => {
  it("trace.revisionId equals the revisionId passed in", () => {
    fc.assert(
      fc.property(
        arbSteps,
        arbScenario,
        fc.string({ minLength: 1 }),
        (steps, scenario, rid) => {
          const trace = runRehearsal(steps, scenario, rid);
          expect(trace.revisionId).toBe(rid);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ── P-3 No transition without satisfied dependencies ─────────────────────────

describe("P-3 No transition without satisfied deps", () => {
  it("every Simulated entry's step has all deps satisfied by the scenario", () => {
    fc.assert(
      fc.property(
        arbSteps,
        arbScenario,
        fc.string({ minLength: 1 }),
        (steps, scenario, rid) => {
          const trace = runRehearsal(steps, scenario, rid);
          const simulatedEntries = trace.entries.filter((e) => e.label === "Simulated");

          for (const entry of simulatedEntries) {
            const step = steps.find((s) => s.id === entry.stepId);
            expect(step, `step ${entry.stepId} not found`).toBeDefined();
            if (step === undefined) return;
            for (const dep of step.requiredDependencies) {
              if (dep.kind === "resource") {
                expect(scenario.availableResources).toContain(dep.name);
              } else {
                expect(scenario.confirmedAssumptions).toContain(dep.name);
              }
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ── P-4 Blocked outcome iff blockedAt is non-null ─────────────────────────────

describe("P-4 Blocked outcome iff blockedAt non-null", () => {
  it("outcome === blocked iff blockedAt !== null", () => {
    fc.assert(
      fc.property(
        arbSteps,
        arbScenario,
        fc.string({ minLength: 1 }),
        (steps, scenario, rid) => {
          const trace = runRehearsal(steps, scenario, rid);
          if (trace.outcome === "blocked") {
            expect(trace.blockedAt).not.toBeNull();
          } else {
            expect(trace.blockedAt).toBeNull();
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ── P-5 Prefix preservation on block ─────────────────────────────────────────
//
// The blocked step itself may emit Observed or Assumed entries for its satisfied
// dependencies before its Unresolved entries. So "entries before the first
// Unresolved" can include entries from the blocked step itself, while a rehearsal
// of only the pre-block steps has no entries for that step at all.
//
// The correct invariant is: entries whose stepId belongs to a step that comes
// BEFORE the blocked step are identical to those produced by rehearsing only
// those earlier steps.

describe("P-5 Prefix preservation on block", () => {
  it("entries for steps before the blocked step equal those of a rehearsal of only those steps", () => {
    fc.assert(
      fc.property(
        arbSteps,
        arbScenario,
        fc.string({ minLength: 1 }),
        (steps, scenario, rid) => {
          const trace = runRehearsal(steps, scenario, rid);

          if (trace.outcome !== "blocked" || trace.blockedAt === null) {
            return; // only relevant for blocked traces
          }

          const blockedStepId = trace.blockedAt.stepId;
          const blockedStepIdx = steps.findIndex((s) => s.id === blockedStepId);
          if (blockedStepIdx < 0) return;

          // Collect IDs of steps that come strictly before the blocked step.
          const preBlockIds = new Set(
            steps.slice(0, blockedStepIdx).map((s) => s.id),
          );

          // Entries in the full trace whose stepId is a pre-block step.
          const preBlockEntriesFromFull = trace.entries.filter((e) =>
            preBlockIds.has(e.stepId),
          );

          // Rehearsal of only the steps before the blocked one.
          const preBlockSteps = steps.slice(0, blockedStepIdx);
          const preBlockTrace = runRehearsal(preBlockSteps, scenario, rid);

          expect(preBlockEntriesFromFull).toEqual(preBlockTrace.entries);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ── P-6 RevisionId stability ──────────────────────────────────────────────────

describe("P-6 RevisionId stability", () => {
  it("parseRunbook(text).revisionId is the same on every call with the same text", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        const a = parseRunbook(text);
        const b = parseRunbook(text);
        expect(a.revisionId).toBe(b.revisionId);
      }),
      { numRuns: 100 },
    );
  });
});

// ── P-7 RevisionId sensitivity ────────────────────────────────────────────────

describe("P-7 RevisionId sensitivity", () => {
  it("distinct texts produce distinct revisionIds", () => {
    fc.assert(
      fc.property(arbDistinctTexts, ([t1, t2]) => {
        const id1 = parseRunbook(t1).revisionId;
        const id2 = parseRunbook(t2).revisionId;
        expect(id1).not.toBe(id2);
      }),
      { numRuns: 100 },
    );
  });
});

// ── P-8 Step id stability ─────────────────────────────────────────────────────

describe("P-8 Step id = step-<startLine>", () => {
  it("every step id equals step-<sourceLines.startLine>", () => {
    fc.assert(
      fc.property(arbMarkdownText, (text) => {
        const runbook = parseRunbook(text);
        for (const step of runbook.steps) {
          expect(step.id).toBe(`step-${String(step.sourceLines.startLine)}`);
        }
      }),
      { numRuns: 100 },
    );
  });
});

// ── P-9 Completed trace has no Unresolved entries ─────────────────────────────

describe("P-9 Completed trace has no Unresolved entries", () => {
  it("when outcome is completed, no entry has label Unresolved", () => {
    fc.assert(
      fc.property(
        arbSteps,
        arbScenario,
        fc.string({ minLength: 1 }),
        (steps, scenario, rid) => {
          const trace = runRehearsal(steps, scenario, rid);
          if (trace.outcome === "completed") {
            for (const entry of trace.entries) {
              expect(entry.label).not.toBe("Unresolved");
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ── P-10 Report purity ────────────────────────────────────────────────────────

describe("P-10 Report purity", () => {
  it("generateReport returns the same string for equal inputs", () => {
    fc.assert(
      fc.property(
        arbSteps,
        arbScenario,
        fc.string({ minLength: 1 }),
        arbMeta,
        (steps, scenario, rid, meta) => {
          const trace = runRehearsal(steps, scenario, rid);
          const r1 = generateReport(trace, meta);
          const r2 = generateReport(trace, meta);
          expect(r1).toBe(r2);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ── P-11 Fence isolation ──────────────────────────────────────────────────────

describe("P-11 Fence isolation", () => {
  it("wrapping content in a fence inside a step never changes step count or ids outside the fence", () => {
    fc.assert(
      fc.property(
        // Build a list of step titles (non-empty strings without special chars)
        fc.array(
          fc.string({ minLength: 1, maxLength: 20 }).filter(
            (s) => !/[\r\n`~#\-*+0-9]/.test(s[0] ?? "") && !s.includes("\n") && !s.includes("\r"),
          ),
          { minLength: 1, maxLength: 6 },
        ),
        // Choose which step gets a fence inserted (by index)
        fc.nat({ max: 5 }),
        (titles, fenceIdx) => {
          if (titles.length === 0) return;
          const clampedIdx = fenceIdx % titles.length;

          // Build plain document
          const plainLines: string[] = [];
          for (const t of titles) {
            plainLines.push(`## ${t}`);
            plainLines.push("body line");
          }
          const plainText = plainLines.join("\n");
          const plainRunbook = parseRunbook(plainText);

          // Build document with a fence injected inside the chosen step.
          // The fence contains a fake heading that must not become a step.
          const fencedLines: string[] = [];
          for (let i = 0; i < titles.length; i++) {
            fencedLines.push(`## ${titles[i] ?? ""}`);
            if (i === clampedIdx) {
              fencedLines.push("```");
              fencedLines.push("## fake heading inside fence");
              fencedLines.push("- fake list item inside fence");
              fencedLines.push("```");
            }
            fencedLines.push("body line");
          }
          const fencedText = fencedLines.join("\n");
          const fencedRunbook = parseRunbook(fencedText);

          // Step count must stay the same as the plain document.
          expect(fencedRunbook.steps.length).toBe(plainRunbook.steps.length);

          // Every step title must match the original.
          for (let i = 0; i < plainRunbook.steps.length; i++) {
            expect(fencedRunbook.steps[i]!.title).toBe(plainRunbook.steps[i]!.title);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ── P-12 CRLF transparency ────────────────────────────────────────────────────

describe("P-12 CRLF transparency", () => {
  it("converting every LF to CRLF gives the same step ids, titles, and source line ranges", () => {
    fc.assert(
      fc.property(
        arbMarkdownText,
        (lfText) => {
          // arbMarkdownText uses \n only. Convert to CRLF.
          const crlfText = lfText.replace(/\n/g, "\r\n");

          const lfRunbook = parseRunbook(lfText);
          const crlfRunbook = parseRunbook(crlfText);

          expect(crlfRunbook.steps.length).toBe(lfRunbook.steps.length);

          for (let i = 0; i < lfRunbook.steps.length; i++) {
            const lfStep = lfRunbook.steps[i]!;
            const crlfStep = crlfRunbook.steps[i]!;
            expect(crlfStep.id).toBe(lfStep.id);
            expect(crlfStep.title).toBe(lfStep.title);
            expect(crlfStep.sourceLines).toEqual(lfStep.sourceLines);
          }

          // CRLF and LF texts have different revision ids.
          if (crlfText !== lfText) {
            expect(crlfRunbook.revisionId).not.toBe(lfRunbook.revisionId);
          }

          // T-18 (W3): U+2028 and U+2029 are line breaks too. Every LF turned into either
          // separator gives the same steps as the LF text.
          for (const separator of ["\u2028", "\u2029"]) {
            const sepRunbook = parseRunbook(lfText.replace(/\n/g, separator));
            expect(sepRunbook.steps.length).toBe(lfRunbook.steps.length);
            for (let i = 0; i < lfRunbook.steps.length; i++) {
              const lfStep = lfRunbook.steps[i]!;
              const sepStep = sepRunbook.steps[i]!;
              expect(sepStep.id).toBe(lfStep.id);
              expect(sepStep.title).toBe(lfStep.title);
              expect(sepStep.sourceLines).toEqual(lfStep.sourceLines);
              expect(sepStep.bodyText).toBe(lfStep.bodyText);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
