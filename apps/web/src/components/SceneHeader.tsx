import "./SceneHeader.css";
import { SCENE_PRODUCT_NAME, SCENE_TAGLINE } from "../copy.js";

// The scene is a decorative SVG. The product name and tagline live in a sibling
// header element, not in the SVG, so they scale with the type tokens and stay
// readable to assistive technology.
export function SceneHeader(): JSX.Element {
  return (
    <div className="scene-header">
      <svg
        className="scene-header__svg"
        viewBox="0 0 860 160"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        {/* Background */}
        <rect width="860" height="160" fill="var(--color-bg)" />

        {/* Moon */}
        <circle
          cx="790"
          cy="38"
          r="28"
          fill="var(--color-moon-fill)"
          stroke="var(--color-lantern)"
          strokeOpacity="0.5"
          strokeWidth="1.5"
        />

        {/* Headstone silhouettes (decorative shapes) */}
        <rect x="60" y="90" width="24" height="48" rx="4" ry="4" fill="var(--color-headstone)" />
        <rect x="100" y="80" width="28" height="56" rx="4" ry="4" fill="var(--color-headstone)" />
        <rect x="145" y="95" width="20" height="40" rx="4" ry="4" fill="var(--color-headstone)" />
        <rect x="680" y="85" width="26" height="52" rx="4" ry="4" fill="var(--color-headstone)" />
        <rect x="720" y="78" width="30" height="58" rx="4" ry="4" fill="var(--color-headstone)" />
        <rect x="760" y="92" width="22" height="44" rx="4" ry="4" fill="var(--color-headstone)" />

        {/* Fence silhouette */}
        <polyline
          points="0,135 860,135"
          stroke="var(--color-border-strong)"
          strokeWidth="2"
          fill="none"
        />
        {Array.from({ length: 54 }, (_, i) => (
          <line
            key={i}
            x1={i * 16 + 4}
            y1="120"
            x2={i * 16 + 4}
            y2="136"
            stroke="var(--color-border-strong)"
            strokeWidth="2"
          />
        ))}
      </svg>

      <div className="scene-header__fog" aria-hidden="true" />

      <header className="scene-header__title-block">
        <h1 className="scene-header__title">{SCENE_PRODUCT_NAME}</h1>
        <p className="scene-header__tagline">{SCENE_TAGLINE}</p>
      </header>
    </div>
  );
}
