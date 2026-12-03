// properties.test.ts: fast-check property tests PW-1 through PW-5.
// No DOM. Pure logic.

import { describe, it } from "vitest";
import * as fc from "fast-check";
import { extractDependencies } from "../src/extractor/dependencyExtractor.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { selectLanternTarget } from "../src/session/selectors.js";
import { buildReportText } from "../src/report.js";
import { parseRunbook, generateReport, runRehearsal } from "@graveyard-drill/engine";
import type {
  BlockedAt,
  Dependency,
  ParsedStep,
  ReportMetadata,
  Scenario,
  SourceRange,
  Step,
  Trace,
  TraceEntry,
  TraceLabel,
  TraceOutcome,
} from "@graveyard-drill/engine";
import type { Action, HistoryEntry, ReviewedStep, SessionState, Stage } from "../src/session/types.js";

// Arbitraries

function arbSourceRange(): fc.Arbitrary<SourceRange> {
  return fc.integer({ min: 1, max: 500 }).chain((start) =>
    fc.integer({ min: start, max: start + 20 }).map((end) => ({
      startLine: start,
      endLine: end,
    }))
  );
}

function arbDependencyKind(): fc.Arbitrary<"resource" | "assumption"> {
  return fc.constantFrom("resource", "assumption");
}

function arbDependency(): fc.Arbitrary<Dependency> {
  return fc.tuple(
    fc.stringMatching(/^[a-z][a-z0-9-]{1,20}$/),
    arbDependencyKind()
  ).map(([name, kind]) => ({ name, kind }));
}

// A body text that always contains the dep name literally,
// and optionally has a Required: line with that dep.
function arbParsedStep(): fc.Arbitrary<ParsedStep> {
  const nameArb = fc.stringMatching(/^[a-z][a-z0-9-]{1,20}$/);
  const kindArb = arbDependencyKind();

  const bodyArb = fc
    .array(fc.tuple(nameArb, kindArb), { minLength: 0, maxLength: 3 })
    .map((tokens) => {
      if (tokens.length === 0) {
        return "No required dependencies.";
      }
      const tokenStr = tokens.map(([n, k]) => `\`${n}\` (${k})`).join(", ");
      return "Step body text.\nRequired: " + tokenStr;
    });

  return fc
    .tuple(fc.integer({ min: 1, max: 900 }), arbSourceRange(), bodyArb)
    .map(([n, sr, body]): ParsedStep => ({
      id: "step-" + String(n),
      title: "Step " + String(n),
      sourceLines: sr,
      bodyText: body,
    }));
}

function arbStep(): fc.Arbitrary<Step> {
  return fc
    .tuple(
      fc.integer({ min: 1, max: 900 }),
      arbSourceRange(),
      fc.array(arbDependency(), { minLength: 0, maxLength: 4 })
    )
    .map(([n, sr, deps]): Step => ({
      id: "step-" + String(n),
      title: "Step " + String(n),
      sourceLines: sr,
      requiredDependencies: deps,
    }));
}

function arbScenario(): fc.Arbitrary<Scenario> {
  const nameList = fc
    .array(fc.stringMatching(/^[a-z][a-z0-9-]{1,15}$/), { minLength: 0, maxLength: 5 })
    .map((arr) => Array.from(new Set(arr)));
  return fc
    .tuple(
      fc.string({ minLength: 1, maxLength: 30 }),
      nameList,
      nameList
    )
    .map(([name, resources, assumptions]) => ({
      name,
      availableResources: resources,
      confirmedAssumptions: assumptions,
    }));
}

function arbTraceLabel(): fc.Arbitrary<TraceLabel> {
  return fc.constantFrom("Observed", "Assumed", "Simulated", "Unresolved");
}

function arbTraceEntry(): fc.Arbitrary<TraceEntry> {
  return fc
    .tuple(
      arbTraceLabel(),
      fc.string({ minLength: 1, maxLength: 10 }),
      fc.string({ minLength: 1, maxLength: 20 })
    )
    .map(([label, stepId, stepTitle]): TraceEntry => ({
      label,
      stepId,
      stepTitle,
    }));
}

function arbTraceOutcome(): fc.Arbitrary<TraceOutcome> {
  return fc.constantFrom("completed", "blocked");
}

function arbBlockedAt(): fc.Arbitrary<BlockedAt> {
  return fc
    .tuple(
      fc.string({ minLength: 1, maxLength: 10 }),
      arbSourceRange(),
      fc.array(arbDependency(), { minLength: 1, maxLength: 3 })
    )
    .map(([stepId, sourceLines, missingDeps]) => ({
      stepId,
      sourceLines,
      missingDependencies: missingDeps,
    }));
}

function arbTrace(): fc.Arbitrary<Trace> {
  return arbTraceOutcome().chain((outcome) => {
    const entriesArb = fc.array(arbTraceEntry(), { minLength: 0, maxLength: 5 });
    const revIdArb = fc.string({ minLength: 1, maxLength: 20 });
    const nameArb = fc.string({ minLength: 1, maxLength: 20 });
    if (outcome === "blocked") {
      return fc
        .tuple(revIdArb, nameArb, entriesArb, arbBlockedAt())
        .map(([revisionId, scenarioName, entries, blockedAt]): Trace => ({
          revisionId,
          scenarioName,
          outcome: "blocked",
          entries,
          blockedAt,
        }));
    }
    return fc
      .tuple(revIdArb, nameArb, entriesArb)
      .map(([revisionId, scenarioName, entries]): Trace => ({
        revisionId,
        scenarioName,
        outcome: "completed",
        entries,
        blockedAt: null,
      }));
  });
}

function arbReportMetadata(): fc.Arbitrary<ReportMetadata> {
  return fc
    .tuple(
      fc.string({ minLength: 1, maxLength: 30 }),
      fc.string({ minLength: 1, maxLength: 30 }),
      fc.integer({ min: 0, max: 20 })
    )
    .map(([runbookTitle, scenarioName, totalSteps]) => ({
      runbookTitle,
      scenarioName,
      totalSteps,
    }));
}

function arbReviewedStep(): fc.Arbitrary<ReviewedStep> {
  return fc
    .tuple(
      arbParsedStep(),
      fc.array(arbDependency(), { minLength: 0, maxLength: 3 }),
      fc.boolean()
    )
    .map(([parsed, confirmed, reviewed]): ReviewedStep => ({
      parsed,
      proposals: [],
      confirmed,
      reviewed,
    }));
}

function arbHistoryEntry(): fc.Arbitrary<HistoryEntry> {
  return fc
    .tuple(
      fc.integer({ min: 1, max: 100 }),
      fc.string({ minLength: 1, maxLength: 50 }),
      fc.string({ minLength: 1, maxLength: 20 }),
      fc.array(arbStep(), { minLength: 0, maxLength: 4 }),
      arbScenario(),
      arbTrace(),
      arbReportMetadata()
    )
    .map(
      ([runNumber, rawText, revisionId, steps, scenario, trace, meta]): HistoryEntry => ({
        runNumber,
        rawText,
        revisionId,
        steps,
        scenario,
        trace,
        meta,
      })
    );
}

function arbStage(): fc.Arbitrary<Stage> {
  return fc.constantFrom(
    "import",
    "review",
    "scenario",
    "rehearsal",
    "dead-step",
    "history"
  );
}

function arbAction(): fc.Arbitrary<Action> {
  return fc.oneof(
    fc.constant({ type: "SUBMIT_IMPORT" } as Action),
    fc.constant({ type: "ACCEPT_ALL_PROPOSALS" } as Action),
    fc.constant({ type: "ADVANCE_TO_SCENARIO" } as Action),
    fc.constant({ type: "RUN_REHEARSAL" } as Action),
    fc.constant({ type: "REPLAY" } as Action),
    fc.constant({ type: "RETURN_TO_IMPORT" } as Action),
    fc.constant({ type: "RETURN_TO_REVIEW" } as Action),
    fc.constantFrom(
      { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" } as Action,
      { type: "LOAD_FIXTURE", fixtureId: "db-failover-drill" } as Action
    ),
    fc.string({ minLength: 1, maxLength: 20 }).map(
      (text): Action => ({ type: "SET_RAW_TEXT", text })
    ),
    fc.string({ minLength: 1, maxLength: 20 }).map(
      (name): Action => ({ type: "SET_SCENARIO_NAME", name })
    ),
    fc.string({ minLength: 1, maxLength: 20 }).map(
      (name): Action => ({ type: "TOGGLE_RESOURCE", name })
    ),
    fc.string({ minLength: 1, maxLength: 20 }).map(
      (name): Action => ({ type: "TOGGLE_ASSUMPTION", name })
    ),
    fc.integer({ min: 1, max: 50 }).map(
      (runNumber): Action => ({ type: "SELECT_HISTORY_ENTRY", runNumber })
    )
  );
}

function arbSessionState(): fc.Arbitrary<SessionState> {
  return fc
    .tuple(
      arbStage(),
      fc.string({ minLength: 0, maxLength: 60 }),
      fc.array(arbReviewedStep(), { minLength: 0, maxLength: 4 }),
      fc.string({ minLength: 1, maxLength: 20 }),
      fc.array(arbHistoryEntry(), { minLength: 0, maxLength: 3 })
    )
    .map(
      ([stage, rawText, reviewedSteps, scenarioName, history]): SessionState => ({
        stage,
        rawText,
        parsed: null,
        parsedText: null,
        reviewedSteps,
        scenarioName,
        scenarioResources: {},
        scenarioAssumptions: {},
        currentTrace: null,
        currentMeta: null,
        history,
        viewingRun: null,
      })
    );
}

// Deep equality check (used in PW-2).
function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// PW-1: Extractor name containment (second independent property)

describe("PW-1 (independent) Extractor name containment", () => {
  it("every extracted name is a substring of step.bodyText", () => {
    fc.assert(
      fc.property(arbParsedStep(), (step) => {
        const proposals = extractDependencies(step);
        return proposals.every((p) => step.bodyText.includes(p.name));
      }),
      { numRuns: 200 }
    );
  });
});

// PW-2: History immutability

describe("PW-2 History immutability", () => {
  it("existing history entries are unchanged after any action, list never shorter", () => {
    fc.assert(
      fc.property(arbSessionState(), arbAction(), (state, action) => {
        const before = state.history.map((e) => JSON.parse(JSON.stringify(e)) as HistoryEntry);
        const after = reduce(state, action);
        if (after.history.length < before.length) return false;
        for (let i = 0; i < before.length; i++) {
          const afterEntry = after.history[i];
          const beforeEntry = before[i];
          if (!deepEqual(afterEntry, beforeEntry)) return false;
        }
        return true;
      }),
      { numRuns: 200 }
    );
  });
});

// PW-3: History revision binding

describe("PW-3 History revision binding", () => {
  it("entry.trace.revisionId === entry.revisionId === parseRunbook(entry.rawText).revisionId", () => {
    // Build entries through the actual reducer so revisionIds are consistent.
    // We test with a minimal fixed text to keep it fast.
    fc.assert(
      fc.property(
        fc.array(fc.string({ minLength: 1, maxLength: 100 }), { minLength: 1, maxLength: 3 }),
        (texts) => {
          // Changed in T-W27 (V2): each action works only on its own stage, so every text
          // is led through the stages the way a user does: back to the import screen,
          // Review steps, Accept all proposed, Start scenario, Run rehearsal. The text
          // starts with a heading so that it always has a step and the run is made.
          let state = initialState;
          for (const text of texts) {
            state = reduce(state, { type: "RETURN_TO_IMPORT" });
            state = reduce(state, { type: "SET_RAW_TEXT", text: "## Step\n" + text });
            state = reduce(state, { type: "SUBMIT_IMPORT" });
            state = reduce(state, { type: "ACCEPT_ALL_PROPOSALS" });
            state = reduce(state, { type: "ADVANCE_TO_SCENARIO" });
            state = reduce(state, { type: "RUN_REHEARSAL" });
          }
          for (const entry of state.history) {
            const parsed = parseRunbook(entry.rawText);
            if (entry.trace.revisionId !== entry.revisionId) return false;
            if (entry.trace.revisionId !== parsed.revisionId) return false;
          }
          return true;
        }
      ),
      { numRuns: 50 }
    );
  });
});

// PW-4: Report equality

describe("PW-4 Report equality", () => {
  it("buildReportText returns the same string on two calls and equals the engine report", () => {
    fc.assert(
      fc.property(arbHistoryEntry(), (entry) => {
        const text = buildReportText(entry);
        return text === buildReportText(entry) && text === generateReport(entry.trace, entry.meta);
      }),
      { numRuns: 200 }
    );
  });

  it("names every trace line of a real run by its place in the run, its title and its lines", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(arbStep(), { selector: (s) => s.id, minLength: 0, maxLength: 5 }),
        arbScenario(),
        arbReportMetadata(),
        (steps, scenario, meta) => {
          const trace = runRehearsal(steps, scenario, "rev");
          const text = generateReport(trace, meta);
          const traceLines = text
            .split("\n")
            .filter((line) => /^\[(Observed|Assumed|Simulated|Unresolved)\s*\]/.test(line));
          if (traceLines.length !== trace.entries.length) return false;
          return trace.entries.every((entry, i) => {
            const index = steps.findIndex((s) => s.id === entry.stepId);
            const step = steps[index];
            if (step === undefined) return false;
            const expected =
              `Step ${String(index + 1)}, ${step.title} ` +
              `(lines ${String(step.sourceLines.startLine)}-${String(step.sourceLines.endLine)})`;
            // The label is "[" + 10 padded characters + "]" and one space: 13 characters.
            return (traceLines[i] ?? "").slice(13).startsWith(expected);
          });
        }
      ),
      { numRuns: 200 }
    );
  });
});

// PW-5: Lantern uniqueness (non-empty target string for every stage/sub-state)

describe("PW-5 Lantern target is non-empty for every stage and sub-state", () => {
  // Enumerate all rows from the lantern table in design.md.
  const cases: Array<{ label: string; state: SessionState }> = [
    {
      label: "import - empty text area",
      state: { ...initialState, stage: "import", rawText: "" },
    },
    {
      label: "import - text present, not submitted",
      state: { ...initialState, stage: "import", rawText: "some text" },
    },
    {
      label: "import - text present, parse done",
      state: {
        ...initialState,
        stage: "import",
        rawText: "some text",
        parsed: { revisionId: "rev1", steps: [] },
      },
    },
    {
      label: "review - one or more steps not reviewed",
      state: {
        ...initialState,
        stage: "review",
        reviewedSteps: [
          {
            parsed: {
              id: "step-1",
              title: "Step 1",
              sourceLines: { startLine: 1, endLine: 2 },
              bodyText: "body",
            },
            proposals: [],
            confirmed: [],
            reviewed: false,
          },
        ],
      },
    },
    {
      label: "review - all steps reviewed",
      state: {
        ...initialState,
        stage: "review",
        reviewedSteps: [
          {
            parsed: {
              id: "step-1",
              title: "Step 1",
              sourceLines: { startLine: 1, endLine: 2 },
              bodyText: "body",
            },
            proposals: [],
            confirmed: [],
            reviewed: true,
          },
        ],
      },
    },
    {
      label: "scenario - any",
      state: { ...initialState, stage: "scenario" },
    },
    {
      label: "rehearsal - completed, viewing latest",
      state: {
        ...initialState,
        stage: "rehearsal",
        currentTrace: {
          revisionId: "rev1",
          scenarioName: "s",
          outcome: "completed",
          entries: [],
          blockedAt: null,
        },
      },
    },
    {
      label: "rehearsal - blocked, viewing latest",
      state: {
        ...initialState,
        stage: "rehearsal",
        currentTrace: {
          revisionId: "rev1",
          scenarioName: "s",
          outcome: "blocked",
          entries: [],
          blockedAt: {
            stepId: "step-1",
            sourceLines: { startLine: 1, endLine: 2 },
            missingDependencies: [{ name: "dep", kind: "resource" }],
          },
        },
      },
    },
    {
      label: "dead-step - any",
      state: { ...initialState, stage: "dead-step" },
    },
    {
      label: "history - viewing an earlier run",
      state: { ...initialState, stage: "history", viewingRun: 1 },
    },
  ];

  for (const { label, state } of cases) {
    it(`${label}: selectLanternTarget returns a non-empty string`, () => {
      const target = selectLanternTarget(state);
      if (target.length === 0) {
        throw new Error("selectLanternTarget returned empty string for state: " + label);
      }
    });
  }

  it("property: selectLanternTarget(state) is non-empty for any generated SessionState", () => {
    fc.assert(
      fc.property(arbSessionState(), (state) => {
        const target = selectLanternTarget(state);
        return typeof target === "string" && target.length > 0;
      }),
      { numRuns: 200 }
    );
  });
});
