import "./ThreadLine.css";
import { BLOCKED_TRANSITION_TITLE } from "../copy.js";

type ThreadLineState = "pending" | "satisfied" | "broken" | "dashed-dim";

interface ThreadLineProps {
  state: ThreadLineState;
}

export function ThreadLine({ state }: ThreadLineProps): JSX.Element {
  if (state === "satisfied") {
    return (
      <div className="thread-line">
        <svg
          className="thread-line__svg"
          width="4"
          height="32"
          viewBox="0 0 4 32"
          aria-hidden="true"
          focusable="false"
        >
          <line
            x1="2"
            y1="0"
            x2="2"
            y2="32"
            stroke="var(--color-thread-active)"
            strokeWidth="2"
          />
        </svg>
      </div>
    );
  }

  if (state === "broken") {
    return (
      <div className="thread-line">
        <svg
          className="thread-line__svg"
          width="16"
          height="32"
          viewBox="0 0 16 32"
          aria-hidden="true"
          focusable="false"
          role="img"
        >
          <title>{BLOCKED_TRANSITION_TITLE}</title>
          {/* Upper segment */}
          <path
            d="M8,0 L8,11"
            stroke="var(--color-unresolved)"
            strokeWidth="2"
            fill="none"
          />
          {/* Frayed forks at bottom of upper */}
          <path
            d="M8,11 L4,16 M8,11 L12,16"
            stroke="var(--color-unresolved)"
            strokeWidth="1.5"
            fill="none"
          />
          {/* Lower segment */}
          <path
            d="M8,21 L8,32"
            stroke="var(--color-unresolved)"
            strokeWidth="2"
            fill="none"
          />
          {/* Frayed forks at top of lower */}
          <path
            d="M8,21 L4,16 M8,21 L12,16"
            stroke="var(--color-unresolved)"
            strokeWidth="1.5"
            fill="none"
          />
        </svg>
      </div>
    );
  }

  if (state === "dashed-dim") {
    return (
      <div className="thread-line">
        <svg
          className="thread-line__svg"
          width="4"
          height="32"
          viewBox="0 0 4 32"
          aria-hidden="true"
          focusable="false"
        >
          <line
            x1="2"
            y1="0"
            x2="2"
            y2="32"
            stroke="var(--color-border)"
            strokeWidth="2"
            strokeDasharray="4 4"
            opacity="0.4"
          />
        </svg>
      </div>
    );
  }

  // pending
  return (
    <div className="thread-line">
      <svg
        className="thread-line__svg"
        width="4"
        height="32"
        viewBox="0 0 4 32"
        aria-hidden="true"
        focusable="false"
      >
        <line
          x1="2"
          y1="0"
          x2="2"
          y2="32"
          stroke="var(--color-border)"
          strokeWidth="2"
          strokeDasharray="4 4"
        />
      </svg>
    </div>
  );
}
