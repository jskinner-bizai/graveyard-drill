import "./Legend.css";
import {
  TRACE_LABEL_OBSERVED,
  TRACE_LABEL_ASSUMED,
  TRACE_LABEL_SIMULATED,
  TRACE_LABEL_UNRESOLVED,
} from "../copy.js";

const LABELS = [
  { key: "observed", label: TRACE_LABEL_OBSERVED, cls: "legend__swatch--observed" },
  { key: "assumed", label: TRACE_LABEL_ASSUMED, cls: "legend__swatch--assumed" },
  { key: "simulated", label: TRACE_LABEL_SIMULATED, cls: "legend__swatch--simulated" },
  { key: "unresolved", label: TRACE_LABEL_UNRESOLVED, cls: "legend__swatch--unresolved" },
] as const;

export function Legend(): JSX.Element {
  return (
    <ul className="legend" role="list">
      {LABELS.map((item) => (
        <li key={item.key} className="legend__item" role="listitem">
          <span className={`legend__swatch ${item.cls}`} aria-hidden="true" />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
