import "./Legend.css";

const LABELS = [
  { key: "observed", label: "Observed", cls: "legend__swatch--observed" },
  { key: "assumed", label: "Assumed", cls: "legend__swatch--assumed" },
  { key: "simulated", label: "Simulated", cls: "legend__swatch--simulated" },
  { key: "unresolved", label: "Unresolved", cls: "legend__swatch--unresolved" },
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
