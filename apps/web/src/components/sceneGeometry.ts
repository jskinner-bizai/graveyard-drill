// sceneGeometry.ts: the numbers behind the header scene, in SVG view box units.
// Kept apart from SceneHeader.tsx so a test can check that no silhouette sits behind
// the product name and tagline.

import { STONE_BOX } from "./stonePath.js";

export const SCENE_WIDTH = 800;
export const SCENE_HEIGHT = 200;

// The stones stand on this line. The fence rails are drawn over it.
export const GROUND_Y = 176;

export interface SceneStone {
  x: number; // left edge of the stone
  w: number; // width
  h: number; // height from the ground line to the top of the arch
  tilt?: number; // degrees, about the middle of the base
  cross?: boolean; // a small cross on top of the arch
  back?: boolean; // drawn fainter, behind the front row
}

export const STONES: readonly SceneStone[] = [
  { x: 90, w: 20, h: 30, back: true },
  { x: 200, w: 22, h: 34, back: true },
  { x: 318, w: 20, h: 28, back: true },
  { x: 444, w: 22, h: 36, back: true },
  { x: 600, w: 22, h: 34, back: true },
  { x: 24, w: 24, h: 40 },
  { x: 64, w: 28, h: 52 },
  { x: 112, w: 22, h: 36 },
  { x: 166, w: 30, h: 54 },
  { x: 226, w: 26, h: 40, tilt: -7 },
  { x: 290, w: 22, h: 34 },
  { x: 344, w: 30, h: 58 },
  { x: 406, w: 26, h: 46, cross: true },
  { x: 470, w: 32, h: 70 },
  { x: 524, w: 24, h: 44 },
  { x: 570, w: 28, h: 58 },
  { x: 664, w: 26, h: 48 },
  { x: 704, w: 30, h: 64 },
];

// Height of the small cross above the arch.
export const CROSS_HEIGHT = 20;

export const MOON = { cx: 640, cy: 56, r: 22, haloR: 56 } as const;

// The product name and tagline sit over the top left of the scene. Nothing dark may
// stand above this line, and everything that rises above it stays to the right of
// RIGHT_ZONE_MIN_X. At the narrowest wide layout (640px) the text ends near x 562.
export const TITLE_CLEAR_BELOW_Y = 88;
export const RIGHT_ZONE_MIN_X = 570;

// Bare tree, one stroke per limb. Every coordinate pair is written as x,y.
export interface TreeLimb {
  d: string;
  width: number;
}

export const TREE: readonly TreeLimb[] = [
  { d: "M756,176 C754,150 760,130 754,104", width: 8 },
  { d: "M754,104 C742,92 730,86 718,70", width: 4 },
  { d: "M754,104 C764,88 772,76 784,62", width: 4 },
  { d: "M718,70 C712,62 708,58 702,52", width: 2.5 },
  { d: "M718,70 C720,60 718,54 722,44", width: 2.5 },
  { d: "M784,62 C788,54 788,46 794,38", width: 2.5 },
  { d: "M772,76 C766,66 762,60 760,50", width: 2.5 },
  { d: "M738,82 C730,74 732,64 728,56", width: 2.5 },
];

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Top edge of a stone, not counting the cross. */
export function stoneTop(stone: SceneStone): number {
  return GROUND_Y - stone.h;
}

/** Top edge of everything the stone draws, including the cross. */
export function stoneReach(stone: SceneStone): number {
  return stoneTop(stone) - (stone.cross === true ? CROSS_HEIGHT : 0);
}

/**
 * Transform that maps the shared stone outline (x 6 to 42, y 6 to 64) onto a stone
 * whose left edge is stone.x, whose base is on the ground line and whose size is w by h.
 */
export function stoneTransform(stone: SceneStone): string {
  const sx = stone.w / STONE_BOX.width;
  const sy = stone.h / STONE_BOX.height;
  const tx = stone.x - STONE_BOX.x * sx;
  const ty = GROUND_Y - (STONE_BOX.y + STONE_BOX.height) * sy;
  const move = `translate(${String(round(tx))} ${String(round(ty))}) scale(${String(round(sx))} ${String(round(sy))})`;
  const tilt = stone.tilt ?? 0;
  if (tilt === 0) return move;
  const pivotX = stone.x + stone.w / 2;
  return `rotate(${String(tilt)} ${String(round(pivotX))} ${String(GROUND_Y)}) ${move}`;
}

/** Outline of the small cross on top of a stone. */
export function crossPath(stone: SceneStone): string {
  const cx = stone.x + stone.w / 2;
  const t = stoneTop(stone) + 3;
  const p = (dx: number, y: number): string => `${String(cx + dx)},${String(y)}`;
  return [
    `M${p(-2, t)}`,
    `V${String(t - 10)}`,
    `H${String(cx - 6)}`,
    `V${String(t - 14)}`,
    `H${String(cx - 2)}`,
    `V${String(t - 20)}`,
    `H${String(cx + 2)}`,
    `V${String(t - 14)}`,
    `H${String(cx + 6)}`,
    `V${String(t - 10)}`,
    `H${String(cx + 2)}`,
    `V${String(t)}`,
    "Z",
  ].join(" ");
}

export const PICKET_SPACING = 14;

/** One path holding every fence picket: a pointed top, 4 units wide. */
export function picketsPath(): string {
  const count = Math.ceil(SCENE_WIDTH / PICKET_SPACING) + 1;
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = i * PICKET_SPACING + 3;
    parts.push(
      `M${String(x)},${String(GROUND_Y)} V152 L${String(x + 2)},148 L${String(x + 4)},152 V${String(GROUND_Y)} Z`
    );
  }
  return parts.join(" ");
}
