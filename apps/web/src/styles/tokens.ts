// tokens.ts: source of truth for palette hex values used in WCAG contrast tests.
// Every hex value here must match the corresponding value in tokens.css.
// The contrast test in apps/web/tests/contrast.test.ts imports PALETTE_PAIRS and
// asserts that wcagRatio(fg, bg) >= minRatio for every row.

export interface PalettePair {
  fg: string;
  bg: string;
  label: string;
  minRatio: number;
}

// Backgrounds used in the palette.
const BG = "#0a0c0f";
const SURFACE = "#12161c";
const SURFACE_RAISED = "#1a2029";
const HEADSTONE = "#2a3340";

// Foreground tokens.
const TEXT_PRIMARY = "#d6dce6";
const TEXT_SECONDARY = "#8a9bb0";
const TEXT_DIM = "#6e8296";
const THREAD_ACTIVE = "#6ab0d8";
const LANTERN = "#e8c97a";
const ASSUMED = "#a78bd4";
const SIMULATED = "#7cbf8e";
const UNRESOLVED = "#c46f6f";

// Backgrounds that are alpha tints composited over a base surface.
// Each hex is the composite of the label colour over the surface it sits on.
const OBSERVED_TINT = "#1d2833"; // observed at 12% over surface
const ASSUMED_TINT = "#242432"; // assumed at 12% over surface
const SIMULATED_TINT = "#1f2a2a"; // simulated at 12% over surface
const UNRESOLVED_TINT = "#1d1b21"; // unresolved at 6% over surface (12% fails AA)
const UNRESOLVED_HIGHLIGHT = "#261b1d"; // unresolved at 15% over bg, behind source lines
const SKY_TOP = "#070b14"; // top of the page sky gradient
const SKY_HORIZON = "#10161f"; // lowest sky colour, near the header ground line
const FOG_PEAK = "#272f3a"; // fog mist at 14% over sky-horizon, the brightest fog point
const BORDER_STRONG = "#3d4f61"; // the primary button at rest
const PRIMARY_HOVER = "#38627f"; // the primary button on hover. #3d6b8c gave 4.14, under AA.
// The ground colour (--color-ground) has no text on it, so it has no contrast row.

/**
 * Derived tokens defined in tokens.css. A test checks that each line below appears
 * in tokens.css exactly as written here. The moon, the lantern glow and the ground
 * have no text on them. The sky tokens and the brightest fog point have rows in
 * PALETTE_PAIRS.
 */
export const DERIVED_TOKENS: Record<string, string> = {
  "--color-moon-fill": "rgba(232, 201, 122, 0.18)",
  "--color-moon-disc": "rgba(232, 201, 122, 0.42)",
  "--color-moon-halo-clear": "rgba(232, 201, 122, 0)",
  "--color-lantern-glow-strong": "rgba(232, 201, 122, 0.4)",
  "--color-fog-clear": "rgba(180, 200, 220, 0)",
  "--color-fog-mist": "rgba(180, 200, 220, 0.14)",
  "--color-fog-mist-faint": "rgba(180, 200, 220, 0.08)",
  "--color-sky-top": SKY_TOP,
  "--color-sky-horizon": SKY_HORIZON,
  "--color-ground": "#0d1117",
  "--color-observed-tint": OBSERVED_TINT,
  "--color-assumed-tint": ASSUMED_TINT,
  "--color-simulated-tint": SIMULATED_TINT,
  "--color-unresolved-tint": UNRESOLVED_TINT,
  "--color-unresolved-highlight": UNRESOLVED_HIGHLIGHT,
  "--color-primary-hover": PRIMARY_HOVER,
};

/**
 * PALETTE_PAIRS covers every foreground/background combination from the contrast
 * table in design.md. minRatio values are set to the verified lower bound from
 * the spec (using a conservative floor to account for rounding).
 */
export const PALETTE_PAIRS: PalettePair[] = [
  // text-primary on all backgrounds
  { fg: TEXT_PRIMARY, bg: BG,            label: "text-primary on bg",            minRatio: 14.0 },
  { fg: TEXT_PRIMARY, bg: SURFACE,       label: "text-primary on surface",       minRatio: 13.0 },
  { fg: TEXT_PRIMARY, bg: SURFACE_RAISED, label: "text-primary on raised",       minRatio: 11.5 },
  { fg: TEXT_PRIMARY, bg: HEADSTONE,     label: "text-primary on headstone",     minRatio: 9.0 },

  // text-secondary on all backgrounds
  { fg: TEXT_SECONDARY, bg: BG,          label: "text-secondary on bg",          minRatio: 6.5 },
  { fg: TEXT_SECONDARY, bg: SURFACE,     label: "text-secondary on surface",     minRatio: 6.0 },
  { fg: TEXT_SECONDARY, bg: SURFACE_RAISED, label: "text-secondary on raised",   minRatio: 5.5 },
  // text-secondary on headstone is 4.49; below 4.5; excluded from normal-text usage per spec notes.
  // We include it at a lower bound of 4.4 to document the value without claiming AA for body text.
  { fg: TEXT_SECONDARY, bg: HEADSTONE,   label: "text-secondary on headstone",   minRatio: 4.4 },

  // text-dim on bg only (approved usage; see spec notes)
  { fg: TEXT_DIM, bg: BG,               label: "text-dim on bg",                minRatio: 4.4 },
  { fg: TEXT_DIM, bg: SURFACE,          label: "text-dim on surface",            minRatio: 4.0 },

  // thread-active (teal) on backgrounds
  { fg: THREAD_ACTIVE, bg: BG,          label: "thread-active on bg",           minRatio: 8.0 },
  { fg: THREAD_ACTIVE, bg: SURFACE,     label: "thread-active on surface",      minRatio: 7.5 },
  { fg: THREAD_ACTIVE, bg: SURFACE_RAISED, label: "thread-active on raised",    minRatio: 6.7 },
  { fg: THREAD_ACTIVE, bg: HEADSTONE,   label: "thread-active on headstone",    minRatio: 5.2 },

  // lantern (amber) on backgrounds
  { fg: LANTERN, bg: BG,               label: "lantern on bg",                  minRatio: 12.0 },
  { fg: LANTERN, bg: SURFACE,          label: "lantern on surface",             minRatio: 11.0 },
  { fg: LANTERN, bg: SURFACE_RAISED,   label: "lantern on raised",              minRatio: 10.0 },
  { fg: LANTERN, bg: HEADSTONE,        label: "lantern on headstone",           minRatio: 7.8 },

  // assumed (lavender) on backgrounds
  { fg: ASSUMED, bg: BG,               label: "assumed on bg",                  minRatio: 6.6 },
  { fg: ASSUMED, bg: SURFACE,          label: "assumed on surface",             minRatio: 6.1 },
  { fg: ASSUMED, bg: SURFACE_RAISED,   label: "assumed on raised",              minRatio: 5.5 },

  // simulated (sage) on backgrounds
  { fg: SIMULATED, bg: BG,             label: "simulated on bg",                minRatio: 8.9 },
  { fg: SIMULATED, bg: SURFACE,        label: "simulated on surface",           minRatio: 8.2 },
  { fg: SIMULATED, bg: SURFACE_RAISED, label: "simulated on raised",            minRatio: 7.4 },
  { fg: SIMULATED, bg: HEADSTONE,      label: "simulated on headstone",         minRatio: 5.7 },

  // unresolved (muted red) on backgrounds
  { fg: UNRESOLVED, bg: BG,            label: "unresolved on bg",               minRatio: 5.3 },
  { fg: UNRESOLVED, bg: SURFACE,       label: "unresolved on surface",          minRatio: 4.9 },
  { fg: UNRESOLVED, bg: SURFACE_RAISED, label: "unresolved on raised",          minRatio: 4.4 },

  // label colours on their badge tints (trace list badges)
  { fg: THREAD_ACTIVE, bg: OBSERVED_TINT,   label: "observed on observed-tint",     minRatio: 5.5 },
  { fg: ASSUMED, bg: ASSUMED_TINT,          label: "assumed on assumed-tint",       minRatio: 5.0 },
  { fg: SIMULATED, bg: SIMULATED_TINT,      label: "simulated on simulated-tint",   minRatio: 6.0 },
  { fg: UNRESOLVED, bg: UNRESOLVED_TINT,    label: "unresolved on unresolved-tint", minRatio: 4.5 },

  // highlighted source lines in the dead-step view
  { fg: TEXT_PRIMARY, bg: UNRESOLVED_HIGHLIGHT, label: "text-primary on unresolved-highlight", minRatio: 11.0 },
  { fg: UNRESOLVED, bg: UNRESOLVED_HIGHLIGHT,   label: "unresolved on unresolved-highlight",   minRatio: 4.5 },

  // scene title and tagline over the brightest point of the fog
  { fg: TEXT_PRIMARY, bg: FOG_PEAK,    label: "text-primary on fog-peak",    minRatio: 9.5 },
  { fg: TEXT_SECONDARY, bg: FOG_PEAK,  label: "text-secondary on fog-peak",  minRatio: 4.5 },

  // page text over the sky gradient: the darkest and the lightest sky colour
  { fg: TEXT_PRIMARY, bg: SKY_TOP,       label: "text-primary on sky-top",       minRatio: 14.0 },
  { fg: TEXT_SECONDARY, bg: SKY_TOP,     label: "text-secondary on sky-top",     minRatio: 6.5 },
  { fg: TEXT_DIM, bg: SKY_TOP,           label: "text-dim on sky-top",           minRatio: 4.5 },
  { fg: TEXT_PRIMARY, bg: SKY_HORIZON,   label: "text-primary on sky-horizon",   minRatio: 13.0 },
  { fg: TEXT_SECONDARY, bg: SKY_HORIZON, label: "text-secondary on sky-horizon", minRatio: 6.0 },
  { fg: TEXT_DIM, bg: SKY_HORIZON,       label: "text-dim on sky-horizon",       minRatio: 4.4 },

  // Hover and focus states that carry text. The primary button at rest and on hover,
  // and the skip link on focus (dark text on the lantern colour).
  { fg: TEXT_PRIMARY, bg: BORDER_STRONG, label: "text-primary on border-strong (primary button)", minRatio: 5.5 },
  { fg: TEXT_PRIMARY, bg: PRIMARY_HOVER, label: "text-primary on primary-hover (primary button hover)", minRatio: 4.5 },
  { fg: BG, bg: LANTERN,                 label: "bg on lantern (skip link on focus)", minRatio: 12.0 },
];
