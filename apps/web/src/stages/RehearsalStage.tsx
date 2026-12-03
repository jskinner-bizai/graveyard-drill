import { useEffect } from "react";
import "./RehearsalStage.css";
import "../styles/walk.css";
import { LanternBadge } from "../components/LanternBadge.js";
import { LineGutter } from "../components/LineGutter.js";
import { Legend } from "../components/Legend.js";
import { StepMarker } from "../components/StepMarker.js";
import { ThreadLine } from "../components/ThreadLine.js";
import { TraceList } from "../components/TraceList.js";
import { ReportPanel } from "../components/ReportPanel.js";
import { RunHistory } from "../components/RunHistory.js";
import {
  entryWalkStep,
  planWalk,
  walkBeatStyle,
  walkStepStyle,
} from "../components/walkPlan.js";
import {
  REHEARSAL_HEADING,
  REHEARSAL_COMPLETED,
  REHEARSAL_BLOCKED,
  REHEARSAL_DISCLAIMER,
  REHEARSAL_BTN_REPLAY,
  DEAD_BTN_EDIT_RUNBOOK,
  REHEARSAL_NO_DATA,
  ANNOUNCE_BLOCKED,
  ANNOUNCE_COMPLETED,
  VIEWING_RUN_NOTICE,
  VIEWING_BACK_TO_LATEST,
  SOURCE_RUN_HEADING,
} from "../copy.js";
import { selectLanternTarget, selectViewedEntry } from "../session/selectors.js";
import { canReplay } from "../session/eligibility.js";
import type { Action, SessionState } from "../session/types.js";

interface RehearsalStageProps {
  dispatch: (a: Action) => void;
  state: SessionState;
  onAnnounce: (msg: string) => void;
  /**
   * True when the rehearsal walk plays: the latest run, shown for the first time.
   * App decides this. Without it the final state is shown at once.
   */
  walk?: boolean;
}

function threadStateForIndex(
  index: number,
  total: number,
  blockedIdx: number | null
): "pending" | "satisfied" | "broken" | "dashed-dim" {
  if (index >= total - 1) return "pending";
  if (blockedIdx === null) return "satisfied";
  if (index < blockedIdx) return "satisfied";
  if (index === blockedIdx) return "broken";
  return "dashed-dim";
}

function markerStateForIndex(
  index: number,
  blockedIdx: number | null,
  outcome: string
): "default" | "completed" | "blocked" | "not-reached" {
  if (blockedIdx === null) {
    if (outcome === "completed") return "completed";
    return "default";
  }
  if (index < blockedIdx) return "completed";
  if (index === blockedIdx) return "blocked";
  return "not-reached";
}

export function RehearsalStage({
  dispatch,
  state,
  onAnnounce,
  walk = false,
}: RehearsalStageProps): JSX.Element {
  const entry = selectViewedEntry(state);
  const lanternTarget = selectLanternTarget(state);

  const entryRunNumber = entry?.runNumber ?? null;

  useEffect(() => {
    if (entry === null) return;
    const trace = entry.trace;
    const blockedAt = trace.blockedAt;
    if (trace.outcome === "blocked" && blockedAt !== null) {
      const n = blockedAt.missingDependencies.length;
      const stepEntry = trace.entries.find((e) => e.stepId === blockedAt.stepId);
      const title = stepEntry?.stepTitle ?? blockedAt.stepId;
      // The engine guarantees the blocked step is one of the run's steps.
      const idx = entry.steps.findIndex((s) => s.id === blockedAt.stepId);
      onAnnounce(ANNOUNCE_BLOCKED(idx >= 0 ? idx + 1 : 1, title, n));
    } else {
      onAnnounce(ANNOUNCE_COMPLETED(entry.steps.length));
    }
  }, [entryRunNumber]);

  if (entry === null) {
    return <div className="rehearsal-stage"><p>{REHEARSAL_NO_DATA}</p></div>;
  }

  const trace = entry.trace;
  const isBlocked = trace.outcome === "blocked";
  const blockedStepId = trace.blockedAt?.stepId ?? null;

  // Find the index of the blocked step in the entry.steps array.
  let blockedIdx: number | null = null;
  if (blockedStepId !== null) {
    blockedIdx = entry.steps.findIndex((s) => s.id === blockedStepId);
    if (blockedIdx === -1) blockedIdx = null;
  }

  const isViewingOlder = state.viewingRun !== null;
  const latestEntry = state.history[state.history.length - 1];
  const latestRunNumber = latestEntry !== undefined ? latestEntry.runNumber : null;

  // The walk: every animated element carries its beat as a custom property. The
  // elements below are keyed by run number so a new run starts its walk again.
  const plan = planWalk(entry.steps.length, blockedIdx);
  const stepIds = entry.steps.map((s) => s.id);
  const traceSteps = trace.entries.map((e) => entryWalkStep(plan, stepIds, e.stepId));
  const runKey = `run-${String(entry.runNumber)}`;

  return (
    <div
      className={walk ? "rehearsal-stage graveyard-walk" : "rehearsal-stage"}
      style={walkBeatStyle(plan)}
    >
      <h2
        key={`heading-${runKey}`}
        className="stage-heading walk-in"
        style={walkStepStyle(plan.tailStep)}
      >
        {REHEARSAL_HEADING}
      </h2>

      {isViewingOlder && (
        <p className="rehearsal-stage__viewing-notice">
          {VIEWING_RUN_NOTICE(state.viewingRun ?? 0)}
        </p>
      )}
      {isViewingOlder && latestRunNumber !== null && (
        <button
          id="back-to-latest"
          type="button"
          className="btn"
          onClick={() => dispatch({ type: "SELECT_HISTORY_ENTRY", runNumber: latestRunNumber })}
        >
          {VIEWING_BACK_TO_LATEST}
        </button>
      )}

      {isViewingOlder && (
        <section className="rehearsal-stage__source">
          <h3 id="rehearsal-source-heading" className="rehearsal-stage__source-heading">
            {SOURCE_RUN_HEADING(entry.runNumber, entry.revisionId.slice(0, 8))}
          </h3>
          {/* A scroll box is a tab stop so the keyboard can scroll it. */}
          <div
            className="rehearsal-stage__source-body"
            role="region"
            aria-labelledby="rehearsal-source-heading"
            tabIndex={0}
          >
            <LineGutter rawText={entry.rawText} highlight={null} />
          </div>
        </section>
      )}

      <div
        key={`outcome-${runKey}`}
        className={`rehearsal-stage__outcome rehearsal-stage__outcome--${isBlocked ? "blocked" : "completed"} walk-in`}
        style={walkStepStyle(plan.tailStep)}
      >
        {isBlocked ? REHEARSAL_BLOCKED : REHEARSAL_COMPLETED}
      </div>

      <p className="rehearsal-stage__disclaimer">{REHEARSAL_DISCLAIMER}</p>

      <div className="graveyard-layout">
        <div key={`path-${runKey}`} className="graveyard-layout__path">
          {entry.steps.map((step, i) => {
            const markerState = markerStateForIndex(i, blockedIdx, trace.outcome);
            return (
              <div key={step.id}>
                <StepMarker
                  index={i + 1}
                  title={step.title}
                  state={markerState}
                  walkStep={plan.stoneSteps[i] ?? 0}
                />
                {i < entry.steps.length - 1 && (
                  <ThreadLine
                    state={threadStateForIndex(i, entry.steps.length, blockedIdx)}
                    walkStep={plan.threadSteps[i] ?? 0}
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="graveyard-layout__detail">
          <Legend />
          <TraceList key={`trace-${runKey}`} entries={trace.entries} walkSteps={traceSteps} />

          <div className="rehearsal-stage__actions">
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: "REPLAY" })}
              disabled={!canReplay(state)}
            >
              {REHEARSAL_BTN_REPLAY}
            </button>

            <button
              id="edit-runbook"
              type="button"
              className="btn"
              onClick={() => dispatch({ type: "RETURN_TO_IMPORT" })}
              data-lantern={lanternTarget === "edit-runbook" ? "true" : undefined}
            >
              {lanternTarget === "edit-runbook" ? (
                <LanternBadge>{DEAD_BTN_EDIT_RUNBOOK}</LanternBadge>
              ) : (
                DEAD_BTN_EDIT_RUNBOOK
              )}
            </button>
          </div>

          <ReportPanel entry={entry} onAnnounce={onAnnounce} />

          <RunHistory state={state} dispatch={dispatch} />
        </div>
      </div>
    </div>
  );
}
