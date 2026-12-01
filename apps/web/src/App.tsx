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
import { selectViewedEntry } from "./session/selectors.js";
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
  const [liveText, setLiveText] = useState("");
  const mainRef = useRef<HTMLElement>(null);

  // Move focus to the stage heading when the screen changes: a new stage, or a new
  // run on the same stage (Replay). The first render is left alone so the skip link
  // stays the first tab stop. Comparing against the previous key (not a first-run
  // flag) keeps this correct when StrictMode runs effects twice.
  const focusKey = `${state.stage}:${String(state.history.length)}`;
  const previousFocusKey = useRef(focusKey);
  useEffect(() => {
    if (previousFocusKey.current === focusKey) return;
    previousFocusKey.current = focusKey;
    const heading = mainRef.current?.querySelector<HTMLElement>(".stage-heading");
    if (heading === null || heading === undefined) return;
    heading.tabIndex = -1;
    heading.focus();
  }, [focusKey]);

  function handleAnnounce(msg: string): void {
    setLiveText(msg);
  }

  const currentTrailKey = trailCurrent(state.stage);

  function renderStage(): JSX.Element {
    switch (state.stage) {
      case "import":
        return <ImportStage dispatch={dispatch} state={state} />;
      case "review":
        return <ReviewStage dispatch={dispatch} state={state} />;
      case "scenario":
        return <ScenarioStage dispatch={dispatch} state={state} />;
      case "rehearsal": {
        return (
          <RehearsalStage dispatch={dispatch} state={state} onAnnounce={handleAnnounce} />
        );
      }
      case "dead-step": {
        return (
          <DeadStepStage dispatch={dispatch} state={state} onAnnounce={handleAnnounce} />
        );
      }
      case "history": {
        // Choose the screen based on the viewed entry's outcome.
        const viewed = selectViewedEntry(state);
        if (viewed !== null && viewed.trace.outcome === "blocked") {
          return (
            <DeadStepStage dispatch={dispatch} state={state} onAnnounce={handleAnnounce} />
          );
        }
        return (
          <RehearsalStage dispatch={dispatch} state={state} onAnnounce={handleAnnounce} />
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
        {liveText}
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

        {state.parsed !== null && (
          <p className="revision-bar">{APP_REVISION_BAR(state.parsed.revisionId)}</p>
        )}

        {renderStage()}
      </main>
    </>
  );
}
