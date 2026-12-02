import "./StepMarker.css";
import { STONE_PATH } from "./stonePath.js";
import { walkStepStyle } from "./walkPlan.js";
import {
  NOT_REACHED,
  BLOCKED_HERE,
  STEP_MARKER_ARIA,
  STEP_STATE_BLOCKED,
  STEP_STATE_NOT_REACHED,
  STEP_STATE_PASSED,
  STEP_STATE_CURRENT,
} from "../copy.js";

export type StepMarkerState = "default" | "completed" | "blocked" | "not-reached" | "current";

interface StepMarkerProps {
  index: number;
  title: string;
  state: StepMarkerState;
  /** Beat of this stone in the rehearsal walk, set as the --walk-step custom property. */
  walkStep?: number;
}

function stateLabel(state: StepMarkerState): string | null {
  switch (state) {
    case "blocked":
      return STEP_STATE_BLOCKED;
    case "not-reached":
      return STEP_STATE_NOT_REACHED;
    case "completed":
      return STEP_STATE_PASSED;
    case "current":
      return STEP_STATE_CURRENT;
    case "default":
      return null;
  }
}

function visibleLabel(state: StepMarkerState): string | null {
  if (state === "blocked") return BLOCKED_HERE;
  if (state === "not-reached") return NOT_REACHED;
  return null;
}

// A headstone for one step. Every state has its own class, and the state is also
// carried as text: in the aria-label for every state, and as visible text under the
// stone for blocked and not reached. The stone is not interactive, so it is not
// focusable. Colours come from the CSS class, never from inline values.
export function StepMarker({ index, title, state, walkStep }: StepMarkerProps): JSX.Element {
  const label = visibleLabel(state);
  return (
    <div
      className={`step-marker step-marker--${state}`}
      style={walkStep === undefined ? undefined : walkStepStyle(walkStep)}
      role="img"
      aria-label={STEP_MARKER_ARIA(index, title, stateLabel(state))}
    >
      <svg
        className="step-marker__svg"
        width="48"
        height="64"
        viewBox="0 0 48 64"
        aria-hidden="true"
        focusable="false"
      >
        <path className="step-marker__stone" d={STONE_PATH} />
        {state === "blocked" && (
          <path
            className="step-marker__crack"
            d="M24,10 L20,28 L26,28 L18,52"
            pathLength="1"
          />
        )}
        <text className="step-marker__index" x="24" y="38" textAnchor="middle">
          {String(index)}
        </text>
      </svg>
      {label !== null && (
        <span className="step-marker__label" aria-hidden="true">
          {label}
        </span>
      )}
    </div>
  );
}
