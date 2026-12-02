import { useEffect, useReducer, useRef, useState } from "react";
import { SceneHeader } from "./components/SceneHeader.js";
import { ImportStage } from "./stages/ImportStage.js";
import { ReviewStage } from "./stages/ReviewStage.js";
import { ScenarioStage } from "./stages/ScenarioStage.js";
import { RehearsalStage } from "./stages/RehearsalStage.js";
import { DeadStepStage } from "./stages/DeadStepStage.js";
import { reduce, initialState } from "./session/reducer.js";
import {
  FOCUS_SKIP,
  STAGE_TRAIL_IMPORT,
  STAGE_TRAIL_REVIEW,
  STAGE_TRAIL_SCENARIO,
  STAGE_TRAIL_REHEARSE,
  APP_NAV_LABEL,
  APP_REVISION_BAR,
} from "./copy.js";
import { selectRevisionBar, selectViewedEntry } from "./session/selectors.js";
import type { Stage } from "./session/types.js";

const STAGE_TRAIL: Array<{ key: Stage | "rehearsal-or-dead"; label: string }> = [
  { key: "import", label: STAGE_TRAIL_IMPORT },
  { key: "review", label: STAGE_TRAIL_REVIEW },
  { key: "scenario", label: STAGE_TRAIL_SCENARIO },
  { key: "rehearsal-or-dead", label: STAGE_TRAIL_REHEARSE },
];

function trailCurrent(stage: Stage): string {
  if (stage === "import") return "import";
  if (stage === "review") return "review";
  if (stage === "scenario") return "scenario";
  if (stage === "rehearsal" || stage === "dead-step" || stage === "history") return "rehearsal-or-dead";
  return "";
}

export default function App(): JSX.Element {
  const [state, dispatch] = useReducer(reduce, initialState);
  const [live, setLive] = useState({ text: "", count: 0 });
  const mainRef = useRef<HTMLElement>(null);

  // The rehearsal walk plays for the latest run when it is first shown, and not again
  // when the user opens an earlier run and comes back. walkRun is the run number whose
  // walk is live. It is set when a new run appears and cleared as soon as an earlier
  // run is opened, so returning to the latest run finds it cleared. This is derived
  // during render from the history length and viewingRun, so no effect or timer is
  // involved and there is no new reducer state. The stages key their animated parts by
  // run number, so a Replay starts a fresh walk.
  const latestRun = state.history.length;
  const [seenRun, setSeenRun] = useState(0);
  const [walkRun, setWalkRun] = useState<number | null>(null);
  if (latestRun !== seenRun) {
    setSeenRun(latestRun);
    setWalkRun(latestRun > 0 ? latestRun : null);
  } else if (state.viewingRun !== null && walkRun !== null) {
    setWalkRun(null);
  }
  const walking = walkRun !== null && walkRun === latestRun && state.viewingRun === null;

  // Move focus to the stage heading when the screen changes: a new stage, a new run on
  // the same stage (Replay), or another run opened from the history. Opening a run can
  // swap the result component (a blocked run to a completed one), which unmounts the
  // history button that was clicked, so focus would fall to the document body. The first
  // render is left alone so the skip link stays the first tab stop. Comparing against
  // the previous key (not a first-run flag) keeps this correct when StrictMode runs
  // effects twice.
  const focusKey = `${state.stage}:${String(state.history.length)}:${String(state.viewingRun)}`;
  const previousFocusKey = useRef(focusKey);
  useEffect(() => {
    if (previousFocusKey.current === focusKey) return;
    previousFocusKey.current = focusKey;
    const heading = mainRef.current?.querySelector<HTMLElement>(".stage-heading");
    if (heading === null || heading === undefined) return;
    heading.tabIndex = -1;
    heading.focus();
  }, [focusKey]);

  // Every announcement replaces the node in the live region, so the same sentence twice
  // (a Replay with the same outcome) is still a change that assistive technology reads.
  function handleAnnounce(msg: string): void {
    setLive((previous) => ({ text: msg, count: previous.count + 1 }));
  }

  const revisionBarId = selectRevisionBar(state);

  const currentTrailKey = trailCurrent(state.stage);

  function renderStage(): JSX.Element {
    switch (state.stage) {
      case "import":
        return <ImportStage dispatch={dispatch} state={state} />;
      case "review":
        return <ReviewStage dispatch={dispatch} state={state} />;
      case "scenario":
        return <ScenarioStage dispatch={dispatch} state={state} />;
      case "rehearsal":
      case "dead-step":
      case "history": {
        // Choose the screen from the viewed entry's outcome, not from the stage alone.
        // Selecting an earlier run does not change the stage, so a blocked run 1 must
        // still show its dead step when the latest run completed.
        const viewed = selectViewedEntry(state);
        const showDeadStep =
          viewed !== null ? viewed.trace.outcome === "blocked" : state.stage === "dead-step";
        return showDeadStep ? (
          <DeadStepStage
            dispatch={dispatch}
            state={state}
            onAnnounce={handleAnnounce}
            walk={walking}
          />
        ) : (
          <RehearsalStage
            dispatch={dispatch}
            state={state}
            onAnnounce={handleAnnounce}
            walk={walking}
          />
        );
      }
      default: {
        const _exhaustive: never = state.stage;
        return _exhaustive;
      }
    }
  }

  return (
    <>
      <a href="#main-content" className="skip-link">
        {FOCUS_SKIP}
      </a>

      {/* Live region for screen reader announcements */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {live.text === "" ? null : <span key={live.count}>{live.text}</span>}
      </div>

      <SceneHeader />

      <main id="main-content" ref={mainRef}>
        <nav aria-label={APP_NAV_LABEL}>
          <ol className="stage-trail">
            {STAGE_TRAIL.map((item) => {
              const isCurrent = currentTrailKey === item.key;
              return (
                <li
                  key={item.key}
                  className="stage-trail__item"
                  {...(isCurrent ? { "aria-current": "step" as const } : {})}
                >
                  {item.label}
                </li>
              );
            })}
          </ol>
        </nav>

        {revisionBarId !== null && (
          <p className="revision-bar">{APP_REVISION_BAR(revisionBarId)}</p>
        )}

        {renderStage()}
      </main>
    </>
  );
}
