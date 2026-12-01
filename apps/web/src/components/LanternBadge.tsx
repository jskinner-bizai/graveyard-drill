import "./LanternBadge.css";
import { LANTERN_ARIA } from "../copy.js";
import type { ReactNode } from "react";

interface LanternBadgeProps {
  children: ReactNode;
}

export function LanternBadge({ children }: LanternBadgeProps): JSX.Element {
  return (
    <span className="lantern-badge">
      <svg
        className="lantern-badge__icon"
        width="14"
        height="18"
        viewBox="0 0 14 18"
        aria-hidden="true"
        focusable="false"
      >
        {/* Lantern body */}
        <rect
          x="2"
          y="4"
          width="10"
          height="12"
          rx="2"
          fill="var(--color-lantern-glow)"
          stroke="var(--color-lantern)"
          strokeWidth="1.5"
        />
        {/* Bail (handle) */}
        <path
          d="M5,4 Q7,1 9,4"
          stroke="var(--color-lantern)"
          strokeWidth="1.5"
          fill="none"
        />
        {/* Light glow */}
        <circle cx="7" cy="10" r="2.5" fill="var(--color-lantern)" opacity="0.6" />
      </svg>
      <span className="sr-only">{LANTERN_ARIA}</span>
      {children}
    </span>
  );
}
