import "./GhostNode.css";
import { GHOST_ARIA_PREFIX, DEP_KIND_TAG } from "../copy.js";
import type { DependencyKind } from "../session/types.js";

interface GhostNodeProps {
  name: string;
  kind: DependencyKind;
}

export function GhostNode({ name, kind }: GhostNodeProps): JSX.Element {
  return (
    <span className="ghost-node">
      <span className="sr-only">{GHOST_ARIA_PREFIX} </span>
      <span className="ghost-node__name">{name}</span>
      <span className="ghost-node__kind">{DEP_KIND_TAG(kind)}</span>
    </span>
  );
}
