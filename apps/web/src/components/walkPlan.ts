// walkPlan.ts: the beat numbers behind the rehearsal walk. Pure. No React state, no timers.
//
// The walk is CSS only. This module decides which beat each element belongs to, and
// the stages put that number on the element as the custom property --walk-step.
// walk.css turns it into animation-delay with calc(). A beat is a time slot of
// --walk-beat, which is set on the stage root.
//
// Beat numbers (n = number of steps, k = index of the blocked step, both 0-based):
//   completed run: stone i is at beat i, the thread above stone i draws at beat i,
//                   and the outcome message comes in at beat n.
//   blocked run:    stones 0 to k are at beats 0 to k. The crack, the snapped thread
//                   below stone k and the "Blocked here." label come in at beat k+1.
//                   The dead step panel, the ghost nodes and the stones after the
//                   blocked one settle at beat k+2.

import type { CSSProperties } from "react";

/** One beat, in milliseconds. */
export const WALK_BEAT_MS = 650;

/** The whole walk never runs longer than this, however many steps there are. */
export const WALK_CAP_MS = 4000;

export interface WalkPlan {
  /** Length of one beat in milliseconds, shortened for long runbooks. */
  beatMs: number;
  /** Number of beats the whole walk takes. beatMs times beats never exceeds WALK_CAP_MS. */
  beats: number;
  /** Beat of each stone, by step index. */
  stoneSteps: number[];
  /** Beat of the thread below each stone, by step index of the stone above it. */
  threadSteps: number[];
  /** Beat of the outcome message (completed) or of the dead step panel and ghosts (blocked). */
  tailStep: number;
}

/**
 * Plan the walk for a run of stepCount steps. blockedIdx is the 0-based index of
 * the blocked step, or null for a run that completed.
 */
export function planWalk(stepCount: number, blockedIdx: number | null): WalkPlan {
  const stoneSteps: number[] = [];
  const threadSteps: number[] = [];
  let beats: number;
  let tailStep: number;

  if (blockedIdx === null || blockedIdx < 0 || blockedIdx >= stepCount) {
    for (let i = 0; i < stepCount; i += 1) {
      stoneSteps.push(i);
      // The thread below stone i is drawn in the beat of the stone under it.
      threadSteps.push(i + 1);
    }
    tailStep = stepCount;
    beats = stepCount + 1;
  } else {
    for (let i = 0; i < stepCount; i += 1) {
      if (i <= blockedIdx) {
        stoneSteps.push(i);
      } else {
        stoneSteps.push(blockedIdx + 2);
      }
      if (i < blockedIdx) {
        threadSteps.push(i + 1);
      } else if (i === blockedIdx) {
        threadSteps.push(blockedIdx + 1);
      } else {
        threadSteps.push(blockedIdx + 2);
      }
    }
    tailStep = blockedIdx + 2;
    beats = blockedIdx + 3;
  }

  const beatMs = Math.max(1, Math.min(WALK_BEAT_MS, Math.floor(WALK_CAP_MS / beats)));
  return { beatMs, beats, stoneSteps, threadSteps, tailStep };
}

/** The beat of a trace entry: the beat of the stone of the step it belongs to. */
export function entryWalkStep(plan: WalkPlan, stepIds: readonly string[], stepId: string): number {
  const idx = stepIds.indexOf(stepId);
  if (idx < 0) return 0;
  return plan.stoneSteps[idx] ?? 0;
}

/** Inline style that carries a step position as a plain number custom property. */
export function walkStepStyle(step: number): CSSProperties {
  return { "--walk-step": step } as CSSProperties;
}

/** Inline style for the stage root: the beat length. */
export function walkBeatStyle(plan: WalkPlan): CSSProperties {
  return { "--walk-beat": `${String(plan.beatMs)}ms` } as CSSProperties;
}
