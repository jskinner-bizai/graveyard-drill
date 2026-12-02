// walkPlan.test.ts: the beat numbers behind the rehearsal walk. Pure, no DOM.

import { describe, it, expect } from "vitest";
import {
  WALK_BEAT_MS,
  WALK_CAP_MS,
  entryWalkStep,
  planWalk,
  walkBeatStyle,
  walkStepStyle,
} from "../src/components/walkPlan.js";

describe("planWalk: completed run", () => {
  it("puts each stone on its own beat and the outcome after the last stone", () => {
    const plan = planWalk(3, null);
    expect(plan.stoneSteps).toEqual([0, 1, 2]);
    expect(plan.tailStep).toBe(3);
    expect(plan.beats).toBe(4);
    expect(plan.beatMs).toBe(650);
  });

  it("draws each thread in the beat of the stone below it", () => {
    const plan = planWalk(3, null);
    expect(plan.threadSteps).toEqual([1, 2, 3]);
  });

  it("has an empty walk for no steps", () => {
    const plan = planWalk(0, null);
    expect(plan.stoneSteps).toEqual([]);
    expect(plan.threadSteps).toEqual([]);
    expect(plan.tailStep).toBe(0);
    expect(plan.beats).toBe(1);
  });
});

describe("planWalk: blocked run", () => {
  it("walks to the blocked stone, then the crack and snap, then the panel and the unreached stones", () => {
    const plan = planWalk(4, 1);
    // Stones 0 and 1 are walked in order. Stones 2 and 3 settle with the panel.
    expect(plan.stoneSteps).toEqual([0, 1, 3, 3]);
    // The thread below the blocked stone snaps one beat after the stone. The threads
    // after it settle with the panel.
    expect(plan.threadSteps).toEqual([1, 2, 3, 3]);
    expect(plan.tailStep).toBe(3);
    expect(plan.beats).toBe(4);
  });

  it("settles every stone after a blocked first step at beat 2", () => {
    const plan = planWalk(4, 0);
    expect(plan.stoneSteps).toEqual([0, 2, 2, 2]);
    expect(plan.threadSteps).toEqual([1, 2, 2, 2]);
    expect(plan.tailStep).toBe(2);
    expect(plan.beats).toBe(3);
  });

  it("never lets an element come in after the last beat", () => {
    for (let n = 1; n <= 40; n += 1) {
      for (let k = 0; k < n; k += 1) {
        const plan = planWalk(n, k);
        // The crack, the label and the snap come one beat after the blocked stone.
        const latest = Math.max(
          ...plan.stoneSteps,
          ...plan.threadSteps,
          plan.tailStep,
          (plan.stoneSteps[k] ?? 0) + 1
        );
        expect(latest + 1).toBeLessThanOrEqual(plan.beats);
      }
    }
  });

  it("treats a blocked index outside the steps as a run with nothing blocked", () => {
    expect(planWalk(3, 7)).toEqual(planWalk(3, null));
    expect(planWalk(3, -1)).toEqual(planWalk(3, null));
  });
});

describe("planWalk: beat length and the cap", () => {
  it("uses the full 650ms beat for a short runbook", () => {
    expect(WALK_BEAT_MS).toBe(650);
    expect(planWalk(4, null).beatMs).toBe(650);
  });

  it("shortens the beat for a long runbook", () => {
    const plan = planWalk(30, null);
    expect(plan.beatMs).toBeLessThan(650);
    expect(plan.beatMs).toBe(Math.floor(WALK_CAP_MS / plan.beats));
  });

  it("keeps the whole walk within about 4 seconds for any number of steps", () => {
    expect(WALK_CAP_MS).toBe(4000);
    for (let n = 0; n <= 300; n += 1) {
      const completed = planWalk(n, null);
      expect(completed.beatMs * completed.beats).toBeLessThanOrEqual(WALK_CAP_MS);
      expect(completed.beatMs).toBeGreaterThanOrEqual(1);
      if (n > 0) {
        const blocked = planWalk(n, n - 1);
        expect(blocked.beatMs * blocked.beats).toBeLessThanOrEqual(WALK_CAP_MS);
        expect(blocked.beatMs).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("is deterministic", () => {
    expect(planWalk(9, 4)).toEqual(planWalk(9, 4));
  });
});

describe("entryWalkStep", () => {
  it("gives a trace entry the beat of its step's stone", () => {
    const plan = planWalk(4, 1);
    const ids = ["step-1", "step-5", "step-9", "step-14"];
    expect(entryWalkStep(plan, ids, "step-1")).toBe(0);
    expect(entryWalkStep(plan, ids, "step-5")).toBe(1);
  });

  it("falls back to the first beat for an unknown step id", () => {
    expect(entryWalkStep(planWalk(2, null), ["a", "b"], "zzz")).toBe(0);
  });
});

describe("custom property styles", () => {
  it("carries the step position as a plain number, not a colour", () => {
    expect(Object.entries(walkStepStyle(3))).toEqual([["--walk-step", 3]]);
  });

  it("carries the beat length as a time", () => {
    expect(Object.entries(walkBeatStyle(planWalk(3, null)))).toEqual([["--walk-beat", "650ms"]]);
  });
});
