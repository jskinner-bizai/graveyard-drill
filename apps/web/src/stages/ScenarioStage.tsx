import "./ScenarioStage.css";
import type { ChangeEvent } from "react";
import { LanternBadge } from "../components/LanternBadge.js";
import {
  SCENARIO_HEADING,
  SCENARIO_NAME_LABEL,
  SCENARIO_RESOURCES_HEADING,
  SCENARIO_ASSUMPTIONS_HEADING,
  SCENARIO_BTN_RUN,
  SCENARIO_NO_DEPS,
} from "../copy.js";
import {
  selectDependencyNames,
  selectLanternTarget,
} from "../session/selectors.js";
import { canRunRehearsal } from "../session/eligibility.js";
import type { Action, SessionState } from "../session/types.js";
import { getToggle } from "../session/toggles.js";

interface ScenarioStageProps {
  dispatch: (a: Action) => void;
  state: SessionState;
}

export function ScenarioStage({ dispatch, state }: ScenarioStageProps): JSX.Element {
  const { resources, assumptions } = selectDependencyNames(state);
  const lanternTarget = selectLanternTarget(state);
  // The button is enabled exactly when the reducer would run (US-W3.9, US-W1.12).
  const runEnabled = canRunRehearsal(state);

  function handleToggleResource(name: string): void {
    dispatch({ type: "TOGGLE_RESOURCE", name });
  }

  function handleToggleAssumption(name: string): void {
    dispatch({ type: "TOGGLE_ASSUMPTION", name });
  }

  function handleNameChange(e: ChangeEvent<HTMLInputElement>): void {
    dispatch({ type: "SET_SCENARIO_NAME", name: e.target.value });
  }

  function handleRun(): void {
    dispatch({ type: "RUN_REHEARSAL" });
  }

  return (
    <div className="scenario-stage">
      <h2 className="stage-heading">{SCENARIO_HEADING}</h2>

      <div className="scenario-stage__name-row">
        <label className="scenario-stage__name-label" htmlFor="scenario-name">
          {SCENARIO_NAME_LABEL}
        </label>
        <input
          id="scenario-name"
          type="text"
          className="scenario-stage__name-input"
          value={state.scenarioName}
          onChange={handleNameChange}
        />
      </div>

      {resources.length > 0 && (
        <div className="scenario-stage__group">
          <h3 className="scenario-stage__group-heading">{SCENARIO_RESOURCES_HEADING}</h3>
          {resources.map((name) => (
            <label key={name} className="scenario-stage__checkbox-row">
              <input
                type="checkbox"
                checked={getToggle(state.scenarioResources, name)}
                onChange={() => handleToggleResource(name)}
              />
              {name}
            </label>
          ))}
        </div>
      )}

      {assumptions.length > 0 && (
        <div className="scenario-stage__group">
          <h3 className="scenario-stage__group-heading">{SCENARIO_ASSUMPTIONS_HEADING}</h3>
          {assumptions.map((name) => (
            <label key={name} className="scenario-stage__checkbox-row">
              <input
                type="checkbox"
                checked={getToggle(state.scenarioAssumptions, name)}
                onChange={() => handleToggleAssumption(name)}
              />
              {name}
            </label>
          ))}
        </div>
      )}

      {resources.length === 0 && assumptions.length === 0 && (
        <p className="scenario-stage__empty">{SCENARIO_NO_DEPS}</p>
      )}

      <div className="scenario-stage__actions">
        <button
          id="run-rehearsal"
          type="button"
          className="btn btn--primary"
          onClick={handleRun}
          disabled={!runEnabled}
          data-lantern={lanternTarget === "run-rehearsal" ? "true" : undefined}
        >
          {lanternTarget === "run-rehearsal" ? (
            <LanternBadge>{SCENARIO_BTN_RUN}</LanternBadge>
          ) : (
            SCENARIO_BTN_RUN
          )}
        </button>
      </div>
    </div>
  );
}
