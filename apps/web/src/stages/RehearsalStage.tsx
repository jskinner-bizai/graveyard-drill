import { useEffect } from "react";
import "./RehearsalStage.css";
import { LanternBadge } from "../components/LanternBadge.js";
import { Legend } from "../components/Legend.js";
import { StepMarker } from "../components/StepMarker.js";
import { ThreadLine } from "../components/ThreadLine.js";
import { TraceList } from "../components/TraceList.js";
import { ReportPanel } from "../components/ReportPanel.js";
import { RunHistory } from "../components/RunHistory.js";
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
} from "../copy.js";
import { selectLanternTarget, selectViewedEntry } from "../session/selectors.js";
import type { Action, SessionState } from "../session/types.js";

interface RehearsalStageProps {
  dispatch: (a: Action) => void;
  state: SessionState;
  onAnnounce: (msg: string) => void;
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

export function RehearsalStage({ dispatch, state, onAnnounce }: RehearsalStageProps): JSX.Element {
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
      onAnnounce(ANNOUNCE_BLOCKED(title, n));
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

  return (
    <div className="rehearsal-stage">
      <h2 className="stage-heading">{REHEARSAL_HEADING}</h2>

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

      <div
        className={`rehearsal-stage__outcome rehearsal-stage__outcome--${isBlocked ? "blocked" : "completed"}`}
      >
        {isBlocked ? REHEARSAL_BLOCKED : REHEARSAL_COMPLETED}
      </div>

      <p className="rehearsal-stage__disclaimer">{REHEARSAL_DISCLAIMER}</p>

      <div className="graveyard-layout">
        <div className="graveyard-layout__path">
          {entry.steps.map((step, i) => {
            const markerState = markerStateForIndex(i, blockedIdx, trace.outcome);
            return (
              <div key={step.id}>
                <StepMarker index={i + 1} title={step.title} state={markerState} />
                {i < entry.steps.length - 1 && (
                  <ThreadLine
                    state={threadStateForIndex(i, entry.steps.length, blockedIdx)}
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="graveyard-layout__detail">
          <Legend />
          <TraceList entries={trace.entries} blockedStepId={blockedStepId} />

          <div className="rehearsal-stage__actions">
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: "REPLAY" })}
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
        </div>
      </div>

      <RunHistory state={state} dispatch={dispatch} />
    </div>
  );
}
