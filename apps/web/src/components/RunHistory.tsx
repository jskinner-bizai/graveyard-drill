import "./RunHistory.css";
import {
  HISTORY_HEADING,
  HISTORY_ENTRY,
  HISTORY_CURRENT,
  HISTORY_OLDER,
} from "../copy.js";
import { selectHistory } from "../session/selectors.js";
import type { Action, SessionState } from "../session/types.js";

interface RunHistoryProps {
  state: SessionState;
  dispatch: (a: Action) => void;
}

export function RunHistory({ state, dispatch }: RunHistoryProps): JSX.Element | null {
  const history = selectHistory(state);
  if (history.length === 0) return null;

  const latestEntry = state.history[state.history.length - 1];
  const latestRunNumber = latestEntry !== undefined ? latestEntry.runNumber : null;

  return (
    <div className="run-history">
      <h3 className="run-history__heading">{HISTORY_HEADING}</h3>
      <ul className="run-history__list">
        {history.map((he) => {
          // Which run is shown (aria-current) and which run is the newest (the tag) are
          // two facts. The tag is chronology: only the highest run number is current.
          const isLatest = he.runNumber === latestRunNumber;
          const isViewing =
            state.viewingRun === null ? isLatest : state.viewingRun === he.runNumber;

          return (
            <li
              key={he.runNumber}
              className={`run-history__item${isViewing ? " run-history__item--viewing" : ""}`}
            >
              <button
                type="button"
                className="btn"
                aria-current={isViewing ? "true" : undefined}
                onClick={() =>
                  dispatch({ type: "SELECT_HISTORY_ENTRY", runNumber: he.runNumber })
                }
              >
                {HISTORY_ENTRY(
                  he.runNumber,
                  he.revisionId.slice(0, 8),
                  he.scenario.name,
                  he.trace.outcome
                )}
              </button>
              <span className="run-history__tag">
                {isLatest ? HISTORY_CURRENT : HISTORY_OLDER}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
