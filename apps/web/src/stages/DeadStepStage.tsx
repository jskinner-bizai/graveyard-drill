import { useEffect } from "react";
import "./DeadStepStage.css";
import "../styles/walk.css";
import { LanternBadge } from "../components/LanternBadge.js";
import { GhostNode } from "../components/GhostNode.js";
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
  DEAD_HEADING,
  DEAD_STEP_DETAIL,
  DEAD_MISSING_HEADING,
  DEAD_BTN_EDIT_RUNBOOK,
  DEAD_BTN_EDIT_DEPS,
  DEAD_BTN_REPLAY,
  DEAD_NO_DATA,
  REHEARSAL_DISCLAIMER,
  ANNOUNCE_BLOCKED,
  VIEWING_RUN_NOTICE,
  VIEWING_BACK_TO_LATEST,
  STEP_ID_TAG,
  SOURCE_FULL_TEXT_SUMMARY,
} from "../copy.js";
import { selectLanternTarget, selectViewedEntry } from "../session/selectors.js";
import { canReplay, canReturnToReview } from "../session/eligibility.js";
import type { Action, SessionState } from "../session/types.js";

interface DeadStepStageProps {
  dispatch: (a: Action) => void;
  state: SessionState;
  onAnnounce: (msg: string) => void;
  /**
   * True when the rehearsal walk plays: the latest run, shown for the first time.
   * App decides this. Without it the final state is shown at once.
   */
  walk?: boolean;
}

function markerStateForIndex(
  index: number,
  blockedIdx: number | null
): "default" | "completed" | "blocked" | "not-reached" {
  if (blockedIdx === null) return "default";
  if (index < blockedIdx) return "completed";
  if (index === blockedIdx) return "blocked";
  return "not-reached";
}

function threadStateForIndex(
  index: number,
  total: number,
  blockedIdx: number | null
): "pending" | "satisfied" | "broken" | "dashed-dim" {
  if (index >= total - 1) return "pending";
  if (blockedIdx === null) return "pending";
  if (index < blockedIdx) return "satisfied";
  if (index === blockedIdx) return "broken";
  return "dashed-dim";
}

export function DeadStepStage({
  dispatch,
  state,
  onAnnounce,
  walk = false,
}: DeadStepStageProps): JSX.Element {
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
    }
  }, [entryRunNumber]);

  const blockedAt = entry !== null ? entry.trace.blockedAt : null;

  if (entry === null || blockedAt === null) {
    return <div className="dead-step-stage"><p>{DEAD_NO_DATA}</p></div>;
  }

  const trace = entry.trace;
  const blockedStepId = blockedAt.stepId;

  const blockedStep = entry.steps.find((s) => s.id === blockedStepId);
  const blockedIdx = entry.steps.findIndex((s) => s.id === blockedStepId);
  const blockedIdxOrNull = blockedIdx >= 0 ? blockedIdx : null;

  const stepTitle = blockedStep?.title ?? blockedStepId;
  const stepNumber = blockedIdx >= 0 ? blockedIdx + 1 : 1;
  const sourceLines = blockedAt.sourceLines;
  const missingDeps = blockedAt.missingDependencies;

  const rawText = entry.rawText;

  const isViewingOlder = state.viewingRun !== null;
  const latestEntry = state.history[state.history.length - 1];
  const latestRunNumber = latestEntry !== undefined ? latestEntry.runNumber : null;

  // The walk: every animated element carries its beat as a custom property. The
  // elements below are keyed by run number so a new run starts its walk again.
  const plan = planWalk(entry.steps.length, blockedIdxOrNull);
  const stepIds = entry.steps.map((s) => s.id);
  const traceSteps = trace.entries.map((e) => entryWalkStep(plan, stepIds, e.stepId));
  const runKey = `run-${String(entry.runNumber)}`;

  return (
    <div
      className={walk ? "dead-step-stage graveyard-walk" : "dead-step-stage"}
      style={walkBeatStyle(plan)}
    >
      <h2
        key={`heading-${runKey}`}
        className="stage-heading walk-in"
        style={walkStepStyle(plan.tailStep)}
      >
        {DEAD_HEADING}
      </h2>

      {isViewingOlder && (
        <p className="dead-step-stage__viewing-notice">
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

      <div className="graveyard-layout">
        <div key={`path-${runKey}`} className="graveyard-layout__path">
          {entry.steps.map((step, i) => {
            const markerState = markerStateForIndex(i, blockedIdxOrNull);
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
                    state={threadStateForIndex(i, entry.steps.length, blockedIdxOrNull)}
                    walkStep={plan.threadSteps[i] ?? 0}
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="graveyard-layout__detail">
          <div
            key={`detail-${runKey}`}
            className="dead-step-stage__detail walk-in"
            style={walkStepStyle(plan.tailStep)}
          >
            <h3 className="dead-step-stage__step-title">{stepTitle}</h3>
            <p className="step-id dead-step-stage__step-id">{STEP_ID_TAG(blockedStepId)}</p>
            <p className="dead-step-stage__step-info">
              {DEAD_STEP_DETAIL(
                stepNumber,
                stepTitle,
                sourceLines.startLine,
                sourceLines.endLine,
                missingDeps.length
              )}
            </p>

            <div className="dead-step-stage__source">
              <LineGutter rawText={rawText} highlight={sourceLines} />
            </div>
            {isViewingOlder && (
              <details className="dead-step-stage__full-text">
                <summary className="dead-step-stage__full-text-summary">
                  {SOURCE_FULL_TEXT_SUMMARY(entry.runNumber, rawText.split("\n").length)}
                </summary>
                <LineGutter rawText={rawText} highlight={null} />
              </details>
            )}
          </div>

          <div
            key={`missing-${runKey}`}
            className="walk-in"
            style={walkStepStyle(plan.tailStep)}
          >
            <h3 className="dead-step-stage__missing-heading">{DEAD_MISSING_HEADING}</h3>
            <div className="dead-step-stage__ghost-list">
              {missingDeps.map((dep) => (
                <GhostNode key={`${dep.name}-${dep.kind}`} name={dep.name} kind={dep.kind} />
              ))}
            </div>
          </div>

          <Legend />
          <TraceList key={`trace-${runKey}`} entries={trace.entries} walkSteps={traceSteps} />

          <p className="dead-step-stage__disclaimer">{REHEARSAL_DISCLAIMER}</p>

          <div className="dead-step-stage__actions">
            <button
              id="edit-runbook"
              type="button"
              className="btn btn--primary"
              onClick={() => dispatch({ type: "RETURN_TO_IMPORT" })}
              data-lantern={lanternTarget === "edit-runbook" ? "true" : undefined}
            >
              {lanternTarget === "edit-runbook" ? (
                <LanternBadge>{DEAD_BTN_EDIT_RUNBOOK}</LanternBadge>
              ) : (
                DEAD_BTN_EDIT_RUNBOOK
              )}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: "RETURN_TO_REVIEW" })}
              disabled={!canReturnToReview(state)}
            >
              {DEAD_BTN_EDIT_DEPS}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: "REPLAY" })}
              disabled={!canReplay(state)}
            >
              {DEAD_BTN_REPLAY}
            </button>
          </div>

          <ReportPanel entry={entry} onAnnounce={onAnnounce} />

          <RunHistory state={state} dispatch={dispatch} />
        </div>
      </div>
    </div>
  );
}
