// The one arched headstone outline. StepMarker draws it at 48 by 64 and the header
// scene reuses it for the silhouettes, so both read as the same graveyard.
// The stone fills the box x 6 to 42, y 6 to 64 inside a 48 by 64 view box.
export const STONE_PATH = "M6,64 V24 Q6,6 24,6 Q42,6 42,24 V64 Z";

export const STONE_BOX = { x: 6, y: 6, width: 36, height: 58 } as const;
