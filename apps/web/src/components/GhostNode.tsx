import "./GhostNode.css";
import { GHOST_ARIA_PREFIX, DEP_KIND_TAG } from "../copy.js";
import type { DependencyKind } from "../session/types.js";

interface GhostNodeProps {
  name: string;
  kind: DependencyKind;
}

// A small ghost: a rounded head and a wavy hem, drawn as an outline in 36 by 44 units.
export const GHOST_PATH =
  "M4,40 V17 Q4,3 18,3 Q32,3 32,17 V40 " +
  "Q28.5,45 25,40 Q21.5,35 18,40 Q14.5,45 11,40 Q7.5,35 4,40 Z";

// A missing dependency. The ghost shape is decorative. The name and kind are real
// text beside it, and a visually hidden prefix says what the thing is.
export function GhostNode({ name, kind }: GhostNodeProps): JSX.Element {
  return (
    <span className="ghost-node">
      <svg
        className="ghost-node__shape"
        width="36"
        height="44"
        viewBox="0 0 36 44"
        aria-hidden="true"
        focusable="false"
      >
        <path className="ghost-node__body" d={GHOST_PATH} />
        <circle className="ghost-node__eye" cx="13" cy="19" r="2" />
        <circle className="ghost-node__eye" cx="23" cy="19" r="2" />
      </svg>
      <span className="ghost-node__label">
        <span className="sr-only">{GHOST_ARIA_PREFIX} </span>
        <span className="ghost-node__name">{name}</span>
        <span className="ghost-node__kind">{DEP_KIND_TAG(kind)}</span>
      </span>
    </span>
  );
}
