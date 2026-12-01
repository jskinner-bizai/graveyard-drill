import "./StepMarker.css";
import { NOT_REACHED, BLOCKED_HERE, PASSED } from "../copy.js";

type StepMarkerState = "default" | "completed" | "blocked" | "not-reached" | "current";

interface StepMarkerProps {
  index: number;
  title: string;
  state: StepMarkerState;
}

export function StepMarker({ index, title, state }: StepMarkerProps): JSX.Element {
  const ariaLabel = buildAriaLabel(index, title, state);

  if (state === "not-reached") {
    return (
      <div className="step-marker step-marker--not-reached" aria-label={ariaLabel}>
        <svg
          className="step-marker__svg"
          width="48"
          height="64"
          viewBox="0 0 48 64"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M6,64 V24 Q6,6 24,6 Q42,6 42,24 V64 Z"
            fill="var(--color-ghost-fill)"
            stroke="var(--color-ghost-border)"
            strokeWidth="2"
            opacity="0.5"
          />
          <text
            x="24"
            y="38"
            textAnchor="middle"
            fontFamily="var(--font-mono)"
            fontSize="13"
            fill="var(--color-text-secondary)"
          >
            {String(index)}
          </text>
        </svg>
        <span className="step-marker__label" aria-hidden="true">
          {NOT_REACHED}
        </span>
      </div>
    );
  }

  if (state === "blocked") {
    return (
      <div className="step-marker" aria-label={ariaLabel}>
        <svg
          className="step-marker__svg"
          width="48"
          height="64"
          viewBox="0 0 48 64"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M6,64 V24 Q6,6 24,6 Q42,6 42,24 V64 Z"
            fill="var(--color-headstone)"
            stroke="var(--color-unresolved)"
            strokeWidth="2"
          />
          <path
            d="M24,10 L20,28 L26,28 L18,52"
            stroke="var(--color-unresolved)"
            strokeWidth="1.5"
            fill="none"
            opacity="0.7"
          />
          <text
            x="24"
            y="38"
            textAnchor="middle"
            fontFamily="var(--font-mono)"
            fontSize="13"
            fill="var(--color-lantern)"
          >
            {String(index)}
          </text>
        </svg>
        <span className="step-marker__label" aria-hidden="true">
          {BLOCKED_HERE}
        </span>
      </div>
    );
  }

  if (state === "completed") {
    return (
      <div className="step-marker" aria-label={ariaLabel}>
        <svg
          className="step-marker__svg"
          width="48"
          height="64"
          viewBox="0 0 48 64"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M6,64 V24 Q6,6 24,6 Q42,6 42,24 V64 Z"
            fill="var(--color-headstone)"
            stroke="var(--color-simulated)"
            strokeWidth="2"
          />
          <text
            x="24"
            y="38"
            textAnchor="middle"
            fontFamily="var(--font-mono)"
            fontSize="13"
            fill="var(--color-text-primary)"
          >
            {String(index)}
          </text>
        </svg>
        <span className="sr-only">{PASSED}</span>
      </div>
    );
  }

  if (state === "current") {
    return (
      <div className="step-marker" aria-label={ariaLabel}>
        <svg
          className="step-marker__svg"
          width="48"
          height="64"
          viewBox="0 0 48 64"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M6,64 V24 Q6,6 24,6 Q42,6 42,24 V64 Z"
            fill="var(--color-headstone)"
            stroke="var(--color-lantern)"
            strokeWidth="2"
          />
          <text
            x="24"
            y="38"
            textAnchor="middle"
            fontFamily="var(--font-mono)"
            fontSize="13"
            fill="var(--color-text-primary)"
          >
            {String(index)}
          </text>
        </svg>
      </div>
    );
  }

  // default
  return (
    <div className="step-marker" aria-label={ariaLabel}>
      <svg
        className="step-marker__svg"
        width="48"
        height="64"
        viewBox="0 0 48 64"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M6,64 V24 Q6,6 24,6 Q42,6 42,24 V64 Z"
          fill="var(--color-headstone)"
          stroke="var(--color-headstone-top)"
          strokeWidth="2"
        />
        <text
          x="24"
          y="38"
          textAnchor="middle"
          fontFamily="var(--font-mono)"
          fontSize="13"
          fill="var(--color-text-primary)"
        >
          {String(index)}
        </text>
      </svg>
    </div>
  );
}

function buildAriaLabel(index: number, title: string, state: StepMarkerState): string {
  const base = `Step ${String(index)}: ${title}`;
  if (state === "blocked") return `${base} (blocked)`;
  if (state === "not-reached") return `${base} (not reached)`;
  if (state === "completed") return `${base} (passed)`;
  if (state === "current") return `${base} (current)`;
  return base;
}
