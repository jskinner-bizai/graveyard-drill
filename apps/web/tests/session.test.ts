// session.test.ts: unit tests for the SessionState reducer and selectors.
// No DOM, no React.

import { describe, it, expect } from "vitest";
import { initialState, reduce } from "../src/session/reducer.js";
import {
  selectCurrentSteps,
  selectDependencyNames,
  selectHistory,
  selectLanternTarget,
  selectRunbookTitle,
  selectUnreviewedCount,
  selectViewedEntry,
} from "../src/session/selectors.js";
import type { Action, HistoryEntry, SessionState } from "../src/session/types.js";
import type { Scenario } from "@graveyard-drill/engine";
import { getToggle } from "../src/session/toggles.js";
import {
  cacheFlushRaw,
  dbFailoverRaw,
  CACHE_FLUSH_SCENARIO,
  DB_FAILOVER_SCENARIO,
} from "../src/fixtures.js";
import { CORRECTED_CACHE_FLUSH_TEXT } from "./correctedRunbook.js";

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

// Helper, changed in T-W26 (U7): a toggle changes something only on the scenario stage,
// so the sample ticks are made after ADVANCE_TO_SCENARIO. That action already applies the
// sample of an unchanged fixture text (US-W3.4), so only a name that is not ticked yet is
// clicked. The tests that used this pattern toggled on the review stage before.
function tickSample(state: SessionState, sample: Scenario): SessionState {
  let s = reduce(state, { type: "ADVANCE_TO_SCENARIO" });
  s = reduce(s, { type: "SET_SCENARIO_NAME", name: sample.name });
  for (const r of sample.availableResources) {
    if (!getToggle(s.scenarioResources, r)) s = reduce(s, { type: "TOGGLE_RESOURCE", name: r });
  }
  for (const a of sample.confirmedAssumptions) {
    if (!getToggle(s.scenarioAssumptions, a)) s = reduce(s, { type: "TOGGLE_ASSUMPTION", name: a });
  }
  return s;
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
    s = tickSample(s, DB_FAILOVER_SCENARIO);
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
    // The cache-flush sample scenario has no cache-flush-permission.
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    s = tickSample(s, CACHE_FLUSH_SCENARIO);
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
    s = tickSample(s, CACHE_FLUSH_SCENARIO);

    const s1 = reduce(s, { type: "RUN_REHEARSAL" });
    const firstEntry = s1.history[0];
    expect(firstEntry).toBeDefined();

    // Changed in T-W27 (V2): RUN_REHEARSAL works only on the scenario stage, so the second
    // run is made the way a user makes it: Edit dependencies, Start scenario, Run rehearsal.
    const s2 = dispatch(s1, { type: "RETURN_TO_REVIEW" }, { type: "ADVANCE_TO_SCENARIO" }, { type: "RUN_REHEARSAL" });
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
    s = tickSample(s, CACHE_FLUSH_SCENARIO);

    const sAfterRun = reduce(s, { type: "RUN_REHEARSAL" });
    const reviewedStepsBefore = sAfterRun.reviewedSteps;
    const historyLengthBefore = sAfterRun.history.length;

    const sAfterReplay = reduce(sAfterRun, { type: "REPLAY" });
    expect(sAfterReplay.history).toHaveLength(historyLengthBefore + 1);
    expect(sAfterReplay.reviewedSteps).toEqual(reviewedStepsBefore);
  });
});

describe("SELECT_HISTORY_ENTRY", () => {
  it("sets viewingRun to null when selecting the latest run", () => {
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    s = tickSample(s, CACHE_FLUSH_SCENARIO);
    const sAfterRun = reduce(s, { type: "RUN_REHEARSAL" });
    // Run 1 is the latest, so selecting it sets viewingRun to null.
    const sAfterSelect = reduce(sAfterRun, {
      type: "SELECT_HISTORY_ENTRY",
      runNumber: 1,
    });
    expect(sAfterSelect.viewingRun).toBeNull();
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
    s = tickSample(s, CACHE_FLUSH_SCENARIO);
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
  // Changed in T-W26 (U7): the toggle is clicked on the scenario screen. The text has one
  // more line than the fixture, so no sample scenario is applied and the tick is the
  // click's own.
  it("existing toggles survive RETURN_TO_IMPORT and new SUBMIT_IMPORT", () => {
    let s = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw + "\nOne more line.\n" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    expect(s.scenarioResources["cache-host-reachable"]).toBe(false);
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
    s = tickSample(s, CACHE_FLUSH_SCENARIO);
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

describe("LOAD_FIXTURE cache-flush-drill", () => {
  it("sets rawText to cache fixture text", () => {
    const s = reduce(initialState, { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" });
    expect(s.rawText).toBe(cacheFlushRaw.replace(/\r\n|\r/g, "\n"));
  });

  // S2 (T-W25): the sample scenario belongs to the fixture text. LOAD_FIXTURE sets the
  // text only. ADVANCE_TO_SCENARIO applies the sample when the text is exactly a fixture.
  it("sets no scenario name before the scenario screen", () => {
    const s = reduce(initialState, { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" });
    expect(s.scenarioName).toBe(initialState.scenarioName);
  });

  it("puts nothing into the toggle maps", () => {
    const s = reduce(initialState, { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" });
    expect(s.scenarioResources).toEqual({});
    expect(s.scenarioAssumptions).toEqual({});
  });

  it("ADVANCE_TO_SCENARIO applies the sample scenario name", () => {
    const s = dispatch(
      initialState,
      { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    expect(s.scenarioName).toBe(CACHE_FLUSH_SCENARIO.name);
  });

  it("ADVANCE_TO_SCENARIO seeds scenarioResources from the sample scenario", () => {
    const s = dispatch(
      initialState,
      { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    for (const name of CACHE_FLUSH_SCENARIO.availableResources) {
      expect(s.scenarioResources[name]).toBe(true);
    }
  });

  it("ADVANCE_TO_SCENARIO seeds scenarioAssumptions from the sample scenario", () => {
    const s = dispatch(
      initialState,
      { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    for (const name of CACHE_FLUSH_SCENARIO.confirmedAssumptions) {
      expect(s.scenarioAssumptions[name]).toBe(true);
    }
  });

  it("full path: LOAD_FIXTURE, SUBMIT_IMPORT, ACCEPT_ALL_PROPOSALS, ADVANCE_TO_SCENARIO, RUN_REHEARSAL ends dead-step blocked at flush permission", () => {
    const s = dispatch(
      initialState,
      { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(s.stage).toBe("dead-step");
    expect(s.currentTrace?.outcome).toBe("blocked");
    const blockedAt = s.currentTrace?.blockedAt ?? null;
    expect(blockedAt).not.toBeNull();
    if (blockedAt !== null) {
      const title = s.history[0]?.steps.find((st) => st.id === blockedAt.stepId)?.title;
      expect(title).toContain("flush permission");
      const missingNames = blockedAt.missingDependencies.map((d) => d.name);
      expect(missingNames).toContain("cache-flush-permission");
    }
  });
});

describe("LOAD_FIXTURE db-failover-drill", () => {
  it("full path ends completed", () => {
    const s = dispatch(
      initialState,
      { type: "LOAD_FIXTURE", fixtureId: "db-failover-drill" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    expect(s.stage).toBe("rehearsal");
    expect(s.currentTrace?.outcome).toBe("completed");
  });
});

describe("SET_RAW_TEXT normalises line endings", () => {
  it("converts CRLF to LF", () => {
    const s = reduce(initialState, { type: "SET_RAW_TEXT", text: "line1\r\nline2\r\n" });
    expect(s.rawText).toBe("line1\nline2\n");
  });

  it("converts lone CR to LF", () => {
    const s = reduce(initialState, { type: "SET_RAW_TEXT", text: "line1\rline2\r" });
    expect(s.rawText).toBe("line1\nline2\n");
  });

  it("leaves LF-only text unchanged", () => {
    const s = reduce(initialState, { type: "SET_RAW_TEXT", text: "line1\nline2\n" });
    expect(s.rawText).toBe("line1\nline2\n");
  });
});

describe("SUBMIT_IMPORT keeps reviewedSteps on same revision", () => {
  it("re-submitting unchanged text keeps existing reviewedSteps", () => {
    const s1 = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    const reviewedBefore = s1.reviewedSteps;
    const s2 = dispatch(s1, { type: "RETURN_TO_IMPORT" }, { type: "SUBMIT_IMPORT" });
    expect(s2.reviewedSteps).toBe(reviewedBefore);
  });

  it("submitting changed text replaces reviewedSteps", () => {
    const s1 = dispatch(
      initialState,
      { type: "SET_RAW_TEXT", text: cacheFlushRaw },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" }
    );
    // Changed in T-W27 (V2): SUBMIT_IMPORT works only on the import stage, so the user
    // goes back to the import screen before the other text is submitted.
    const s2 = dispatch(
      s1,
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: dbFailoverRaw },
      { type: "SUBMIT_IMPORT" }
    );
    expect(s2.reviewedSteps).not.toBe(s1.reviewedSteps);
    for (const rs of s2.reviewedSteps) {
      expect(rs.reviewed).toBe(false);
    }
  });
});

describe("RETURN_TO_IMPORT sets viewingRun to null", () => {
  it("clears viewingRun", () => {
    const s = { ...initialState, stage: "rehearsal" as const, viewingRun: 1 };
    const s2 = reduce(s, { type: "RETURN_TO_IMPORT" });
    expect(s2.viewingRun).toBeNull();
  });
});

describe("RETURN_TO_REVIEW sets viewingRun to null", () => {
  // Changed in T-W28 (W2): RETURN_TO_REVIEW with no parse and a blank text changes
  // nothing, so the test reaches an earlier run the way a user does: two runs of the
  // cache fixture, then run 1 opened from the history.
  it("clears viewingRun", () => {
    const s = dispatch(
      initialState,
      { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" },
      { type: "REPLAY" },
      { type: "SELECT_HISTORY_ENTRY", runNumber: 1 }
    );
    expect(s.viewingRun).toBe(1);
    const s2 = reduce(s, { type: "RETURN_TO_REVIEW" });
    expect(s2.viewingRun).toBeNull();
  });
});

describe("SELECT_HISTORY_ENTRY", () => {
  it("selecting the latest entry sets viewingRun to null", () => {
    let s = reduce(initialState, { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" });
    s = reduce(s, { type: "SUBMIT_IMPORT" });
    s = reduce(s, { type: "ACCEPT_ALL_PROPOSALS" });
    s = reduce(s, { type: "ADVANCE_TO_SCENARIO" });
    s = reduce(s, { type: "RUN_REHEARSAL" });
    // Run 1 is the latest. Selecting it should set viewingRun to null.
    const s2 = reduce(s, { type: "SELECT_HISTORY_ENTRY", runNumber: 1 });
    expect(s2.viewingRun).toBeNull();
  });

  it("a run number not in history returns state unchanged", () => {
    const s = { ...initialState, stage: "rehearsal" as const };
    const s2 = reduce(s, { type: "SELECT_HISTORY_ENTRY", runNumber: 999 });
    expect(s2).toBe(s);
  });
});

describe("selectViewedEntry", () => {
  it("returns latest entry when viewingRun is null", () => {
    let s = reduce(initialState, { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" });
    s = reduce(s, { type: "SUBMIT_IMPORT" });
    s = reduce(s, { type: "ACCEPT_ALL_PROPOSALS" });
    s = reduce(s, { type: "ADVANCE_TO_SCENARIO" });
    s = reduce(s, { type: "RUN_REHEARSAL" });
    expect(s.viewingRun).toBeNull();
    const entry = selectViewedEntry(s);
    expect(entry).not.toBeNull();
    expect(entry?.runNumber).toBe(1);
  });

  it("returns the entry matching viewingRun when set", () => {
    let s = reduce(initialState, { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" });
    s = reduce(s, { type: "SUBMIT_IMPORT" });
    s = reduce(s, { type: "ACCEPT_ALL_PROPOSALS" });
    s = reduce(s, { type: "ADVANCE_TO_SCENARIO" });
    s = reduce(s, { type: "RUN_REHEARSAL" });
    s = reduce(s, { type: "REPLAY" });
    // Set viewingRun to 1 (the older run).
    s = reduce(s, { type: "SELECT_HISTORY_ENTRY", runNumber: 1 });
    const entry = selectViewedEntry(s);
    expect(entry?.runNumber).toBe(1);
  });

  it("returns null when history is empty", () => {
    expect(selectViewedEntry(initialState)).toBeNull();
  });
});

// Changed in T-W28 (W1): the title is read from the parsed text, and a state with no
// parse has no parsed text, so each case submits its text first the way a user does.
describe("selectRunbookTitle", () => {
  function submitted(rawText: string): SessionState {
    return reduce({ ...initialState, rawText }, { type: "SUBMIT_IMPORT" });
  }

  it("extracts the first H1 heading from the parsed text", () => {
    const s = submitted("# My Runbook\n\n## Step one\n");
    expect(selectRunbookTitle(s)).toBe("My Runbook");
  });

  it("returns Untitled runbook when no H1 is present", () => {
    const s = submitted("## Step one\n## Step two\n");
    expect(selectRunbookTitle(s)).toBe("Untitled runbook");
  });

  it("returns Untitled runbook for empty text", () => {
    expect(selectRunbookTitle(initialState)).toBe("Untitled runbook");
  });

  it("extracts the H1 from the cache-flush fixture", () => {
    const s = submitted(cacheFlushRaw);
    expect(selectRunbookTitle(s)).toBe("Cache Flush Drill");
  });

  it("extracts the H1 from the db-failover fixture", () => {
    const s = submitted(dbFailoverRaw);
    expect(selectRunbookTitle(s)).toBe("Database Failover Drill");
  });
});

describe("correct and replay on the cache flush runbook", () => {
  const fixtureText = cacheFlushRaw.replace(/\r\n|\r/g, "\n");
  const OLD_HEADING = "## Obtain flush permission from the on-call lead";
  const NEW_HEADING = "## Authorise the flush";
  const NEXT_HEADING = "## Flush the cache";

  function entryAt(state: SessionState, index: number): HistoryEntry {
    const entry = state.history[index];
    if (entry === undefined) throw new Error(`expected a history entry at ${String(index)}`);
    return entry;
  }

  function snapshot(entry: HistoryEntry): HistoryEntry {
    return JSON.parse(JSON.stringify(entry)) as HistoryEntry;
  }

  // 1-based line number of a heading, counted in the text itself.
  function lineOf(text: string, heading: string): number {
    const index = text.split("\n").indexOf(heading);
    if (index === -1) throw new Error(`heading not found: ${heading}`);
    return index + 1;
  }

  it("the corrected text differs from the fixture only in step three and the last Required line", () => {
    const fixtureLines = fixtureText.split("\n");
    const correctedLines = CORRECTED_CACHE_FLUSH_TEXT.split("\n");
    const oldStart = fixtureLines.indexOf(OLD_HEADING);
    const oldNext = fixtureLines.indexOf(NEXT_HEADING);
    const newStart = correctedLines.indexOf(NEW_HEADING);
    const newNext = correctedLines.indexOf(NEXT_HEADING);
    expect(oldStart).toBeGreaterThan(0);
    expect(newStart).toBe(oldStart);
    // Everything before step three is identical.
    expect(correctedLines.slice(0, newStart)).toEqual(fixtureLines.slice(0, oldStart));
    // Everything from step four on is identical except the last Required line, which is
    // followed by the empty string left by the final newline.
    const oldTail = fixtureLines.slice(oldNext);
    const newTail = correctedLines.slice(newNext);
    expect(newTail.slice(0, -2)).toEqual(oldTail.slice(0, -2));
    expect(oldTail.slice(-2)).toEqual([
      "Required: `cache-host-reachable` (resource), `cache-flush-permission` (resource)",
      "",
    ]);
    expect(newTail.slice(-2)).toEqual([
      "Required: `cache-host-reachable` (resource), `second-reader-named` (assumption)",
      "",
    ]);
  });

  it("walks block, correct, replay and confirm: three runs, two revisions, run 1 untouched", () => {
    // Point 1: load the fixture, run the sample scenario. Run 1 is blocked at the old step three.
    let s = dispatch(
      initialState,
      { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "RUN_REHEARSAL" }
    );
    const run1 = entryAt(s, 0);
    const run1AtPoint1 = snapshot(run1);
    expect(s.stage).toBe("dead-step");
    expect(run1.trace.outcome).toBe("blocked");
    const blocked1 = run1.trace.blockedAt;
    if (blocked1 === null) throw new Error("expected run 1 to be blocked");
    expect(run1.steps.find((st) => st.id === blocked1.stepId)?.title).toBe(
      "Obtain flush permission from the on-call lead"
    );
    expect(blocked1.missingDependencies).toEqual([
      { name: "cache-flush-permission", kind: "resource" },
    ]);
    expect(blocked1.sourceLines).toEqual({
      startLine: lineOf(fixtureText, OLD_HEADING),
      endLine: lineOf(fixtureText, NEXT_HEADING) - 1,
    });

    // Point 2: correct the document and replay without touching a toggle.
    s = dispatch(
      s,
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: CORRECTED_CACHE_FLUSH_TEXT },
      { type: "SUBMIT_IMPORT" },
      { type: "ACCEPT_ALL_PROPOSALS" },
      { type: "ADVANCE_TO_SCENARIO" }
    );
    // The scenario stage lists the new names. cache-flush-permission is gone, and the
    // existing toggles keep their values. second-reader-named is new, so it starts false.
    const names = selectDependencyNames(s);
    expect(names.resources).toEqual(["cache-host-reachable", "app-read-only-mode"]);
    expect(names.assumptions).toEqual(["ops-team-notified", "second-reader-named"]);
    expect(Object.keys(s.scenarioResources)).not.toContain("cache-flush-permission");
    expect(s.scenarioResources["cache-host-reachable"]).toBe(true);
    expect(s.scenarioResources["app-read-only-mode"]).toBe(true);
    expect(s.scenarioAssumptions["ops-team-notified"]).toBe(true);
    expect(s.scenarioAssumptions["second-reader-named"]).toBe(false);

    s = reduce(s, { type: "RUN_REHEARSAL" });
    const run2 = entryAt(s, 1);
    expect(run2.revisionId).not.toBe(run1.revisionId);
    expect(run2.trace.revisionId).toBe(run2.revisionId);
    expect(s.stage).toBe("dead-step");
    const blocked2 = run2.trace.blockedAt;
    if (blocked2 === null) throw new Error("expected run 2 to be blocked");
    expect(run2.steps.find((st) => st.id === blocked2.stepId)?.title).toBe("Authorise the flush");
    expect(blocked2.missingDependencies).toEqual([
      { name: "second-reader-named", kind: "assumption" },
    ]);

    // Point 3: confirm the new name and run again on the same revision.
    s = dispatch(
      s,
      { type: "RETURN_TO_REVIEW" },
      { type: "ADVANCE_TO_SCENARIO" },
      { type: "TOGGLE_ASSUMPTION", name: "second-reader-named" },
      { type: "RUN_REHEARSAL" }
    );
    const run3 = entryAt(s, 2);
    expect(s.stage).toBe("rehearsal");
    expect(run3.trace.outcome).toBe("completed");
    expect(run3.revisionId).toBe(run2.revisionId);
    expect(run3.trace.revisionId).toBe(run3.revisionId);
    const simulated = run3.trace.entries.filter((e) => e.label === "Simulated");
    expect(run3.steps).toHaveLength(4);
    expect(simulated.map((e) => e.stepId)).toEqual(run3.steps.map((st) => st.id));
    const secondReader = run3.trace.entries.filter((e) => e.dependencyName === "second-reader-named");
    expect(secondReader.length).toBeGreaterThan(0);
    expect(secondReader.every((e) => e.label === "Assumed")).toBe(true);
    expect(secondReader.some((e) => e.label === "Observed")).toBe(false);

    // Point 4: three entries, and run 1 is exactly what it was at point 1.
    expect(s.history.map((e) => e.runNumber)).toEqual([1, 2, 3]);
    expect(entryAt(s, 0)).toEqual(run1AtPoint1);
    expect(entryAt(s, 0).rawText).toBe(fixtureText);
    expect(entryAt(s, 1).rawText).toBe(CORRECTED_CACHE_FLUSH_TEXT);
    expect(entryAt(s, 2).rawText).toBe(CORRECTED_CACHE_FLUSH_TEXT);
    for (const entry of s.history) {
      expect(entry.trace.revisionId).toBe(entry.revisionId);
    }
  });
});
