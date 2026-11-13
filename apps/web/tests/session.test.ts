// session.test.ts -- unit tests for the SessionState reducer and selectors.
// No DOM, no React.

import { describe, it, expect } from "vitest";
import { initialState, reduce } from "../src/session/reducer.js";
import {
  selectCurrentSteps,
  selectHistory,
  selectLanternTarget,
  selectUnreviewedCount,
} from "../src/session/selectors.js";
import type { Action, SessionState } from "../src/session/types.js";
import {
  cacheFlushRaw,
  dbFailoverRaw,
  CACHE_FLUSH_SCENARIO,
  DB_FAILOVER_SCENARIO,
} from "../src/fixtures.js";

// Helper: dispatch a sequence of actions from an initial state.
function dispatch(state: SessionState, ...actions: Action[]): SessionState {
  return actions.reduce(reduce, state);
}

// Helper: build a state that has gone through SUBMIT_IMPORT with cache-flush fixture.
function stateAfterImport(): SessionState {
  return dispatch(
    initialState,
    { type: "SET_RAW_TEXT", text: cacheFlushRaw },
    { type: "SUBMIT_IMPORT" }
  );
}

describe("SUBMIT_IMPORT", () => {
  it("advances stage to review", () => {
    const s = stateAfterImport();
    expect(s.stage).toBe("review");
  });

  it("sets parsed to non-null", () => {
    const s = stateAfterImport();
    expect(s.parsed).not.toBeNull();
  });

  it("reviewedSteps length matches parsed.steps.length", () => {
    const s = stateAfterImport();
    expect(s.parsed).not.toBeNull();
    if (s.parsed === null) return;
    expect(s.reviewedSteps).toHaveLength(s.parsed.steps.length);
  });

  it("each reviewedStep has a proposals array", () => {
    const s = stateAfterImport();
    for (const rs of s.reviewedSteps) {
      expect(Array.isArray(rs.proposals)).toBe(true);
    }
  });

  it("each reviewedStep starts with reviewed: false", () => {
    const s = stateAfterImport();
    for (const rs of s.reviewedSteps) {
      expect(rs.reviewed).toBe(false);
    }
  });
});

describe("ACCEPT_ALL_PROPOSALS", () => {
  it("marks every step as reviewed", () => {
    const s = dispatch(stateAfterImport(), { type: "ACCEPT_ALL_PROPOSALS" });
    for (const rs of s.reviewedSteps) {
      expect(rs.reviewed).toBe(true);
    }
  });

  it("moves all proposals into confirmed", () => {
    const s = dispatch(stateAfterImport(), { type: "ACCEPT_ALL_PROPOSALS" });
    for (const rs of s.reviewedSteps) {
      for (const proposal of rs.proposals) {
        const inConfirmed = rs.confirmed.some(
          (d) => d.name === proposal.name && d.kind === proposal.kind
        );
        expect(inConfirmed).toBe(true);
      }
    }
  });
});

describe("MARK_STEP_REVIEWED", () => {
  it("flips reviewed to true on the target step", () => {
    const s = stateAfterImport();
    const firstStep = s.reviewedSteps[0];
    expect(firstStep).toBeDefined();
    if (firstStep === undefined) return;

    const s2 = reduce(s, { type: "MARK_STEP_REVIEWED", stepId: firstStep.parsed.id });
    const updated = s2.reviewedSteps[0];
    expect(updated).toBeDefined();
    if (updated === undefined) return;
    expect(updated.reviewed).toBe(true);

    // Other steps are unchanged
    for (let i = 1; i < s2.reviewedSteps.length; i++) {
      const rs = s2.reviewedSteps[i];
      expect(rs).toBeDefined();
      if (rs === undefined) continue;
      expect(rs.reviewed).toBe(false);
    }
  });
});

describe("RUN_REHEARSAL - all deps satisfied", () => {
  function runWithAllSatisfied(): SessionState {
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: dbFailoverRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    s = reduce(s, { type: "SET_SCENARIO_NAME", name: DB_FAILOVER_SCENARIO.name });
    for (const r of DB_FAILOVER_SCENARIO.availableResources) {
      s = reduce(s, { type: "TOGGLE_RESOURCE", name: r });
    }
    for (const a of DB_FAILOVER_SCENARIO.confirmedAssumptions) {
      s = reduce(s, { type: "TOGGLE_ASSUMPTION", name: a });
    }
    return reduce(s, { type: "RUN_REHEARSAL" });
  }

  it("stage becomes rehearsal", () => {
    const s = runWithAllSatisfied();
    expect(s.stage).toBe("rehearsal");
  });

  it("trace outcome is completed", () => {
    const s = runWithAllSatisfied();
    expect(s.currentTrace?.outcome).toBe("completed");
  });

  it("history has one entry with runNumber 1", () => {
    const s = runWithAllSatisfied();
    expect(s.history).toHaveLength(1);
    expect(s.history[0]?.runNumber).toBe(1);
  });

  it("history entry rawText equals submitted text", () => {
    const s = runWithAllSatisfied();
    expect(s.history[0]?.rawText).toBe(dbFailoverRaw);
  });
});

describe("RUN_REHEARSAL - missing dep", () => {
  function runWithMissingDep(): SessionState {
    // cache-flush scenario intentionally missing cache-flush-permission
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    s = reduce(s, { type: "SET_SCENARIO_NAME", name: CACHE_FLUSH_SCENARIO.name });
    for (const r of CACHE_FLUSH_SCENARIO.availableResources) {
      s = reduce(s, { type: "TOGGLE_RESOURCE", name: r });
    }
    for (const a of CACHE_FLUSH_SCENARIO.confirmedAssumptions) {
      s = reduce(s, { type: "TOGGLE_ASSUMPTION", name: a });
    }
    return reduce(s, { type: "RUN_REHEARSAL" });
  }

  it("stage becomes dead-step", () => {
    const s = runWithMissingDep();
    expect(s.stage).toBe("dead-step");
  });

  it("trace outcome is blocked", () => {
    const s = runWithMissingDep();
    expect(s.currentTrace?.outcome).toBe("blocked");
  });

  it("history has one entry", () => {
    const s = runWithMissingDep();
    expect(s.history).toHaveLength(1);
  });
});

describe("Two RUN_REHEARSAL calls produce two history entries", () => {
  it("both entries exist and first is unchanged after second run", () => {
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    s = reduce(s, { type: "SET_SCENARIO_NAME", name: CACHE_FLUSH_SCENARIO.name });
    for (const r of CACHE_FLUSH_SCENARIO.availableResources) {
      s = reduce(s, { type: "TOGGLE_RESOURCE", name: r });
    }
    for (const a of CACHE_FLUSH_SCENARIO.confirmedAssumptions) {
      s = reduce(s, { type: "TOGGLE_ASSUMPTION", name: a });
    }

    const s1 = reduce(s, { type: "RUN_REHEARSAL" });
    const firstEntry = s1.history[0];
    expect(firstEntry).toBeDefined();

    const s2 = reduce(s1, { type: "RUN_REHEARSAL" });
    expect(s2.history).toHaveLength(2);
    expect(s2.history[1]?.runNumber).toBe(2);

    // First entry is deeply equal to what it was
    expect(s2.history[0]).toEqual(firstEntry);
  });
});

describe("REPLAY", () => {
  it("appends a new history entry without changing reviewedSteps", () => {
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    s = reduce(s, { type: "SET_SCENARIO_NAME", name: CACHE_FLUSH_SCENARIO.name });
    for (const r of CACHE_FLUSH_SCENARIO.availableResources) {
      s = reduce(s, { type: "TOGGLE_RESOURCE", name: r });
    }
    for (const a of CACHE_FLUSH_SCENARIO.confirmedAssumptions) {
      s = reduce(s, { type: "TOGGLE_ASSUMPTION", name: a });
    }

    const sAfterRun = reduce(s, { type: "RUN_REHEARSAL" });
    const reviewedStepsBefore = sAfterRun.reviewedSteps;
    const historyLengthBefore = sAfterRun.history.length;

    const sAfterReplay = reduce(sAfterRun, { type: "REPLAY" });
    expect(sAfterReplay.history).toHaveLength(historyLengthBefore + 1);
    expect(sAfterReplay.reviewedSteps).toEqual(reviewedStepsBefore);
  });
});

describe("SELECT_HISTORY_ENTRY", () => {
  it("sets viewingRun to the given run number", () => {
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    s = reduce(s, { type: "SET_SCENARIO_NAME", name: CACHE_FLUSH_SCENARIO.name });
    for (const r of CACHE_FLUSH_SCENARIO.availableResources) {
      s = reduce(s, { type: "TOGGLE_RESOURCE", name: r });
    }
    for (const a of CACHE_FLUSH_SCENARIO.confirmedAssumptions) {
      s = reduce(s, { type: "TOGGLE_ASSUMPTION", name: a });
    }
    const sAfterRun = reduce(s, { type: "RUN_REHEARSAL" });
    const sAfterSelect = reduce(sAfterRun, {
      type: "SELECT_HISTORY_ENTRY",
      runNumber: 1,
    });
    expect(sAfterSelect.viewingRun).toBe(1);
  });
});

describe("RETURN_TO_IMPORT", () => {
  it("sets stage to import", () => {
    const s = stateAfterImport();
    const s2 = reduce(s, { type: "RETURN_TO_IMPORT" });
    expect(s2.stage).toBe("import");
  });

  it("history is unchanged", () => {
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    s = reduce(s, { type: "SET_SCENARIO_NAME", name: CACHE_FLUSH_SCENARIO.name });
    for (const r of CACHE_FLUSH_SCENARIO.availableResources) {
      s = reduce(s, { type: "TOGGLE_RESOURCE", name: r });
    }
    for (const a of CACHE_FLUSH_SCENARIO.confirmedAssumptions) {
      s = reduce(s, { type: "TOGGLE_ASSUMPTION", name: a });
    }
    const sAfterRun = reduce(s, { type: "RUN_REHEARSAL" });
    const historyBefore = sAfterRun.history;
    const sBack = reduce(sAfterRun, { type: "RETURN_TO_IMPORT" });
    expect(sBack.history).toEqual(historyBefore);
  });

  it("scenario maps are preserved", () => {
    const s = dispatch(stateAfterImport(), { type: "ACCEPT_ALL_PROPOSALS" });
    const sBack = reduce(s, { type: "RETURN_TO_IMPORT" });
    expect(sBack.scenarioResources).toEqual(s.scenarioResources);
    expect(sBack.scenarioAssumptions).toEqual(s.scenarioAssumptions);
  });
});

describe("Scenario toggle persistence", () => {
  it("existing toggles survive RETURN_TO_IMPORT and new SUBMIT_IMPORT", () => {
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    // Toggle cache-host-reachable on
    s = reduce(s, { type: "TOGGLE_RESOURCE", name: "cache-host-reachable" });
    expect(s.scenarioResources["cache-host-reachable"]).toBe(true);

    // Return to import and re-submit the same text
    s = reduce(s, { type: "RETURN_TO_IMPORT" });
    s = dispatch(
      s,
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );

    // The toggle should still be true
    expect(s.scenarioResources["cache-host-reachable"]).toBe(true);
  });
});

describe("selectHistory", () => {
  it("returns entries newest-first", () => {
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    s = reduce(s, { type: "SET_SCENARIO_NAME", name: CACHE_FLUSH_SCENARIO.name });
    for (const r of CACHE_FLUSH_SCENARIO.availableResources) {
      s = reduce(s, { type: "TOGGLE_RESOURCE", name: r });
    }
    for (const a of CACHE_FLUSH_SCENARIO.confirmedAssumptions) {
      s = reduce(s, { type: "TOGGLE_ASSUMPTION", name: a });
    }
    s = reduce(s, { type: "RUN_REHEARSAL" });
    s = reduce(s, { type: "REPLAY" });

    const history = selectHistory(s);
    expect(history).toHaveLength(2);
    expect(history[0]?.runNumber).toBe(2);
    expect(history[1]?.runNumber).toBe(1);
  });
});

describe("selectCurrentSteps", () => {
  it("excludes unreviewed steps", () => {
    const s = stateAfterImport();
    // No steps reviewed yet
    const steps = selectCurrentSteps(s);
    expect(steps).toHaveLength(0);
  });

  it("includes reviewed steps", () => {
    const s = dispatch(stateAfterImport(), { type: "ACCEPT_ALL_PROPOSALS" });
    const steps = selectCurrentSteps(s);
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.length).toBe(s.reviewedSteps.length);
  });
});

describe("selectLanternTarget", () => {
  it("returns a non-empty string in every stage", () => {
    const stages = ["import", "review", "scenario", "rehearsal", "dead-step", "history"] as const;
    for (const stage of stages) {
      const state: SessionState = {
        ...initialState,
        stage,
        currentTrace:
          stage === "rehearsal"
            ? {
                revisionId: "rev1",
                scenarioName: "test",
                outcome: "completed",
                entries: [],
                blockedAt: null,
              }
            : null,
      };
      const target = selectLanternTarget(state);
      expect(target.length).toBeGreaterThan(0);
    }
  });
});

describe("selectUnreviewedCount", () => {
  it("returns total step count before any review", () => {
    const s = stateAfterImport();
    const count = selectUnreviewedCount(s);
    expect(count).toBe(s.reviewedSteps.length);
  });

  it("returns 0 after ACCEPT_ALL_PROPOSALS", () => {
    const s = dispatch(stateAfterImport(), { type: "ACCEPT_ALL_PROPOSALS" });
    expect(selectUnreviewedCount(s)).toBe(0);
  });
});
