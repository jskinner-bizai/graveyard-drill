import "./ThreadLine.css";
import { BLOCKED_TRANSITION_TITLE } from "../copy.js";
import { walkStepStyle } from "./walkPlan.js";

export type ThreadLineState = "pending" | "satisfied" | "broken" | "dashed-dim";

interface ThreadLineProps {
  state: ThreadLineState;
  /** Beat this thread draws in, set as the --walk-step custom property. */
  walkStep?: number;
}

// A thread hangs between two stones, so it sags a little to one side. All of it is
// drawn in a 24 by 44 view box, centred on x 12.
export const THREAD_PATH = "M12,0 Q16,22 12,44";

// A snapped thread: an upper strand and a lower strand, each ending in three frayed
// strands, with a clear gap between the two sets of frays.
export const SNAPPED_UPPER = "M12,0 Q14,6 12,12";
export const SNAPPED_UPPER_FRAYS = "M12,12 L8,18 M12,12 L12,19 M12,12 L16,17";
export const SNAPPED_LOWER = "M12,44 Q10,38 12,32";
export const SNAPPED_LOWER_FRAYS = "M12,32 L8,26 M12,32 L12,25 M12,32 L16,27";

// The state is carried by the wrapper class, which ThreadLine.css turns into colour
// and dashes. The broken thread also carries a title for assistive technology.
export function ThreadLine({ state, walkStep }: ThreadLineProps): JSX.Element {
  const style = walkStep === undefined ? undefined : walkStepStyle(walkStep);
  if (state === "broken") {
    return (
      <div className="thread-line thread-line--broken" style={style}>
        <svg
          className="thread-line__svg"
          width="24"
          height="44"
          viewBox="0 0 24 44"
          aria-hidden="true"
          focusable="false"
          role="img"
        >
          <title>{BLOCKED_TRANSITION_TITLE}</title>
          <path className="thread-line__strand" d={SNAPPED_UPPER} />
          <path className="thread-line__fray" d={SNAPPED_UPPER_FRAYS} />
          <path className="thread-line__strand" d={SNAPPED_LOWER} />
          <path className="thread-line__fray" d={SNAPPED_LOWER_FRAYS} />
        </svg>
      </div>
    );
  }

  return (
    <div className={`thread-line thread-line--${state}`} style={style}>
      <svg
        className="thread-line__svg"
        width="24"
        height="44"
        viewBox="0 0 24 44"
        aria-hidden="true"
        focusable="false"
      >
        <path className="thread-line__strand" d={THREAD_PATH} />
      </svg>
    </div>
  );
}
