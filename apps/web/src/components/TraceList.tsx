import "./TraceList.css";
import type { TraceEntry } from "@graveyard-drill/engine";
import { NOT_REACHED } from "../copy.js";

interface TraceListProps {
  entries: TraceEntry[];
  blockedStepId: string | null;
}

export function TraceList({ entries, blockedStepId }: TraceListProps): JSX.Element {
  // Find the index of the blocked step in the entries list.
  // All steps in entries before blockedAt are shown normally;
  // the blocked step gets Unresolved badge, steps after are "not reached".
  let blockedEntryIdx = -1;
  if (blockedStepId !== null) {
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry !== undefined && entry.stepId === blockedStepId) {
        blockedEntryIdx = i;
        break;
      }
    }
  }

  return (
    <ol className="trace-list">
      {entries.map((entry, i) => {
        const isNotReached =
          blockedEntryIdx !== -1 && i > blockedEntryIdx;
        return (
          <li
            key={`${entry.stepId}-${String(i)}`}
            className={`trace-list__item${isNotReached ? " trace-list__item--not-reached" : ""}`}
          >
            {isNotReached ? (
              <>
                <span className="trace-list__not-reached-label">{NOT_REACHED}</span>
                <span className="trace-list__title">{entry.stepTitle}</span>
              </>
            ) : (
              <>
                <span
                  className="trace-list__badge"
                  data-label={entry.label}
                >
                  {entry.label}
                </span>
                <span className="trace-list__title">{entry.stepTitle}</span>
                {entry.dependencyName !== undefined && entry.dependencyKind !== undefined && (
                  <span className="trace-list__dep">
                    ({entry.dependencyKind}: {entry.dependencyName})
                  </span>
                )}
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}
