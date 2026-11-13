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
];
