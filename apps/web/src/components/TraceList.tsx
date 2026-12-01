import "./TraceList.css";
import type { TraceEntry } from "@graveyard-drill/engine";
import { TRACE_DEP } from "../copy.js";

interface TraceListProps {
  entries: TraceEntry[];
}

// Every entry shows its own label badge, step title and dependency. The engine
// emits no entries for steps after the blocked one, so there is nothing to dim.
export function TraceList({ entries }: TraceListProps): JSX.Element {
  return (
    <ol className="trace-list">
      {entries.map((entry, i) => (
        <li key={`${entry.stepId}-${String(i)}`} className="trace-list__item">
          <span className="trace-list__badge" data-label={entry.label}>
            {entry.label}
          </span>
          <span className="trace-list__title">{entry.stepTitle}</span>
          {entry.dependencyName !== undefined && entry.dependencyKind !== undefined && (
            <span className="trace-list__dep">
              {TRACE_DEP(entry.dependencyKind, entry.dependencyName)}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
