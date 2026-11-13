// contrast.ts: pure WCAG 2.1 relative luminance and contrast ratio functions.
// Imported by the contrast test.

/** Parse a 6-digit hex colour string (with or without #) to [r, g, b] in [0, 255]. */
function hexToRgb(hex: string): [number, number, number] {
  const stripped = hex.startsWith("#") ? hex.slice(1) : hex;
  if (stripped.length !== 6) {
    throw new Error("Expected a 6-digit hex colour, got: " + hex);
  }
  const r = parseInt(stripped.slice(0, 2), 16);
  const g = parseInt(stripped.slice(2, 4), 16);
  const b = parseInt(stripped.slice(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) {
    throw new Error("Could not parse hex colour: " + hex);
  }
  return [r, g, b];
}

/** Linearise a single 8-bit channel value as per WCAG 2.1 formula. */
function linearise(channel: number): number {
  const sRGB = channel / 255;
  if (sRGB <= 0.04045) {
    return sRGB / 12.92;
  }
  return Math.pow((sRGB + 0.055) / 1.055, 2.4);
}

/** Compute relative luminance of a hex colour as per WCAG 2.1. */
function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * linearise(r) + 0.7152 * linearise(g) + 0.0722 * linearise(b);
}

/**
 * Compute the WCAG 2.1 contrast ratio between two hex colours.
 * Returns a value between 1 and 21.
 */
export function wcagRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
