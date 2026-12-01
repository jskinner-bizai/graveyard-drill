// lantern.test.ts: verify selectLanternTarget and DOM lantern invariant.

import { describe, it, expect } from "vitest";
import { selectLanternTarget } from "../src/session/selectors.js";
import { initialState } from "../src/session/reducer.js";
import type { SessionState, Stage } from "../src/session/types.js";

describe("selectLanternTarget for each stage", () => {
  const stages: Array<{ label: string; state: SessionState }> = [
    {
      label: "import - empty",
      state: { ...initialState, stage: "import" as Stage, rawText: "" },
    },
    {
      label: "import - with text",
      state: { ...initialState, stage: "import" as Stage, rawText: "## Step\nbody" },
    },
    {
      label: "review - unreviewed steps",
      state: {
        ...initialState,
        stage: "review" as Stage,
        reviewedSteps: [
          {
            parsed: { id: "step-1", title: "S1", sourceLines: { startLine: 1, endLine: 2 }, bodyText: "b" },
            proposals: [],
            confirmed: [],
            reviewed: false,
          },
        ],
      },
    },
    {
      label: "review - all reviewed",
      state: {
        ...initialState,
        stage: "review" as Stage,
        reviewedSteps: [
          {
            parsed: { id: "step-1", title: "S1", sourceLines: { startLine: 1, endLine: 2 }, bodyText: "b" },
            proposals: [],
            confirmed: [],
            reviewed: true,
          },
        ],
      },
    },
    {
      label: "scenario",
      state: { ...initialState, stage: "scenario" as Stage },
    },
    {
      label: "rehearsal - completed",
      state: {
        ...initialState,
        stage: "rehearsal" as Stage,
        currentTrace: {
          revisionId: "r1",
          scenarioName: "s",
          outcome: "completed",
          entries: [],
          blockedAt: null,
        },
      },
    },
    {
      label: "rehearsal - blocked",
      state: {
        ...initialState,
        stage: "rehearsal" as Stage,
        currentTrace: {
          revisionId: "r1",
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
      label: "dead-step",
      state: { ...initialState, stage: "dead-step" as Stage },
    },
    {
      label: "history",
      state: { ...initialState, stage: "history" as Stage, viewingRun: 1 },
    },
  ];

  for (const { label, state } of stages) {
    it(`${label}: returns a non-empty string`, () => {
      const target = selectLanternTarget(state);
      expect(typeof target).toBe("string");
      expect(target.length).toBeGreaterThan(0);
    });
  }
});
