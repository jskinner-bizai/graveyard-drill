// smoke.test.ts: the full rehearsal loop on the cache-flush fixture, driven by actions.
// Block, edit the document, replay, and check that the old run stays under the old revision.

import { describe, it, expect } from "vitest";
import { initialState, reduce } from "../src/session/reducer.js";
import { selectCurrentScenario } from "../src/session/selectors.js";
import { cacheFlushRaw, CACHE_FLUSH_SCENARIO } from "../src/fixtures.js";
import { buildReportText } from "../src/report.js";
import { generateReport } from "@graveyard-drill/engine";
import { REHEARSAL_DISCLAIMER } from "../src/copy.js";
import type { Action, SessionState } from "../src/session/types.js";

function apply(state: SessionState, actions: Action[]): SessionState {
  return actions.reduce(reduce, state);
}

describe("smoke: cache-flush-drill, block then correct and replay", () => {
  it("blocks at the flush permission step, then completes against the edited document", () => {
    // 1. Load the fixture text and parse it. The reducer stores text with LF endings.
    const originalText = cacheFlushRaw.replace(/\r\n?/g, "\n");
    let state = apply(initialState, [
      { type: "SET_RAW_TEXT", text: originalText },
      { type: "SUBMIT_IMPORT" },
    ]);

    // 2. Accept every proposal.
    state = apply(state, [{ type: "ACCEPT_ALL_PROPOSALS" }, { type: "ADVANCE_TO_SCENARIO" }]);

    // 3. Run the sample scenario. The text is exactly the fixture, so the scenario screen
    //    applied the sample (name and ticks). It leaves out cache-flush-permission. The
    //    test does not click the sample names again: a second click would clear them.
    expect(state.scenarioName).toBe(CACHE_FLUSH_SCENARIO.name);
    expect(selectCurrentScenario(state).availableResources).toEqual(
      CACHE_FLUSH_SCENARIO.availableResources
    );
    expect(selectCurrentScenario(state).confirmedAssumptions).toEqual(
      CACHE_FLUSH_SCENARIO.confirmedAssumptions
    );
    state = reduce(state, { type: "RUN_REHEARSAL" });

    // 4. The run is blocked at the flush permission step.
    expect(state.stage).toBe("dead-step");
    const firstRun = state.history[0];
    if (firstRun === undefined) throw new Error("expected a first history entry");
    const blockedAt = firstRun.trace.blockedAt;
    expect(firstRun.trace.outcome).toBe("blocked");
    expect(blockedAt).not.toBeNull();
    if (blockedAt === null) throw new Error("expected blockedAt");
    const blockedStep = firstRun.steps.find((s) => s.id === blockedAt.stepId);
    expect(blockedStep?.title.toLowerCase()).toContain("flush permission");
    expect(blockedAt.sourceLines.startLine).toBeGreaterThan(0);
    expect(blockedAt.sourceLines.endLine).toBeGreaterThanOrEqual(blockedAt.sourceLines.startLine);
    expect(blockedAt.missingDependencies.map((d) => d.name)).toContain("cache-flush-permission");

    // 5. History holds exactly one entry, run 1.
    expect(state.history).toHaveLength(1);
    expect(firstRun.runNumber).toBe(1);

    // 6. Edit the document: add one sentence to step three. The edit gives a new revision id.
    //    It does not feed the scenario, so the replay below toggles the resource itself.
    const anchor =
      "Record the authorisation in the incident thread with the approver name and timestamp.";
    expect(originalText).toContain(anchor);
    const editedText = originalText.replace(
      anchor,
      `${anchor}\nIf the on-call lead is unreachable, ask the deputy to authorise.`
    );
    expect(editedText).not.toBe(originalText);
    state = apply(state, [
      { type: "RETURN_TO_IMPORT" },
      { type: "SET_RAW_TEXT", text: editedText },
      { type: "SUBMIT_IMPORT" },
    ]);

    // 7. Replay the same scenario against the new revision, with the permission available.
    state = apply(state, [{ type: "ACCEPT_ALL_PROPOSALS" }, { type: "ADVANCE_TO_SCENARIO" }]);
    state = reduce(state, { type: "TOGGLE_RESOURCE", name: "cache-flush-permission" });
    state = reduce(state, { type: "RUN_REHEARSAL" });

    // 8. The second run completes.
    expect(state.stage).toBe("rehearsal");
    expect(state.currentTrace?.outcome).toBe("completed");

    // 9. History holds two entries, and the first is unchanged.
    expect(state.history).toHaveLength(2);
    expect(state.history[0]).toEqual(firstRun);
    const secondRun = state.history[1];
    if (secondRun === undefined) throw new Error("expected a second history entry");
    expect(secondRun.runNumber).toBe(2);

    // 10. The document edit produced a new revision id, and each trace carries its own.
    expect(firstRun.revisionId).not.toBe(secondRun.revisionId);
    expect(firstRun.trace.revisionId).toBe(firstRun.revisionId);
    expect(secondRun.trace.revisionId).toBe(secondRun.revisionId);
    expect(firstRun.rawText).toBe(originalText);
    expect(secondRun.rawText).toBe(editedText);

    // 11. The exported report is the engine report, with the disclaimer on one line and
    //     no claim that production is safe.
    const report = buildReportText(secondRun);
    expect(report).toBe(generateReport(secondRun.trace, secondRun.meta));
    expect(report.split("\n")).toContain(REHEARSAL_DISCLAIMER);
    expect(report).toContain("A passing rehearsal does not mean production is safe.");
    const lower = report.toLowerCase();
    let from = 0;
    for (;;) {
      const at = lower.indexOf("production is safe", from);
      if (at === -1) break;
      expect(lower.slice(Math.max(0, at - "does not mean ".length), at)).toBe("does not mean ");
      from = at + 1;
    }
    for (const claim of ["safe to run in production", "production-ready", "safe for production"]) {
      expect(lower).not.toContain(claim);
    }

    // 12. The report names steps the way the dead step sentence does, and never by id.
    //     Run 1 is blocked at step 3, lines 33-39 of the original document.
    const firstReport = buildReportText(firstRun);
    expect(firstReport.split("\n")).toContain(
      "At      : Step 3, Obtain flush permission from the on-call lead (lines 33-39)"
    );
    expect(firstReport).toMatch(
      /^\[Unresolved\] Step 3, Obtain flush permission from the on-call lead \(lines 33-39\) +\(resource: cache-flush-permission\)$/m
    );
    for (const text of [firstReport, report]) {
      expect(text).not.toMatch(/step-\d+/);
      const traceLines = text.split("\n").filter((line) => /^\[(Observed|Assumed|Simulated|Unresolved)\s*\]/.test(line));
      expect(traceLines.length).toBeGreaterThan(0);
      for (const line of traceLines) {
        expect(line).toMatch(/^\[\w+\s*\] Step \d+, .+ \(lines \d+-\d+\)/);
      }
    }
  });
});
