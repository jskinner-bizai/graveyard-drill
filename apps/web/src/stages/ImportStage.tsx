import "./ImportStage.css";
import type { ChangeEvent } from "react";
import { parseRunbook } from "@graveyard-drill/engine";
import { LanternBadge } from "../components/LanternBadge.js";
import {
  IMPORT_HEADING,
  IMPORT_EMPTY_STATE,
  IMPORT_TEXTAREA_LABEL,
  IMPORT_BTN_SUBMIT,
  IMPORT_BTN_CACHE,
  IMPORT_BTN_DB,
  IMPORT_REVISION,
  IMPORT_STEP_COUNT,
  IMPORT_TEXT_CHANGED,
} from "../copy.js";
import { selectLanternTarget } from "../session/selectors.js";
import { canSetText, canSubmitImport } from "../session/eligibility.js";
import type { Action, SessionState } from "../session/types.js";

interface ImportStageProps {
  dispatch: (a: Action) => void;
  state: SessionState;
}

export function ImportStage({ dispatch, state }: ImportStageProps): JSX.Element {
  const lanternTarget = selectLanternTarget(state);
  const isEmpty = state.rawText.trim().length === 0;
  // A button is enabled exactly when the reducer accepts its action (US-W1.12).
  const submitEnabled = canSubmitImport(state);
  const textEnabled = canSetText(state);

  // The revision id is a hash of the document text, so the text in the box is the text
  // of the shown revision exactly when parsing it gives the same id. parseRunbook is a
  // pure engine function, and the reducer calls it the same way.
  const textChanged =
    state.parsed !== null && parseRunbook(state.rawText).revisionId !== state.parsed.revisionId;

  function handleTextChange(e: ChangeEvent<HTMLTextAreaElement>): void {
    dispatch({ type: "SET_RAW_TEXT", text: e.target.value });
  }

  function handleSubmit(): void {
    dispatch({ type: "SUBMIT_IMPORT" });
  }

  function handleLoadCache(): void {
    dispatch({ type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" });
  }

  function handleLoadDb(): void {
    dispatch({ type: "LOAD_FIXTURE", fixtureId: "db-failover-drill" });
  }

  const submitButton = (
    <button
      id="submit-import"
      type="button"
      className="btn btn--primary"
      onClick={handleSubmit}
      disabled={!submitEnabled}
      data-lantern={lanternTarget === "submit-import" ? "true" : undefined}
    >
      {lanternTarget === "submit-import" ? (
        <LanternBadge>{IMPORT_BTN_SUBMIT}</LanternBadge>
      ) : (
        IMPORT_BTN_SUBMIT
      )}
    </button>
  );

  return (
    <div className="import-stage">
      <h2 className="stage-heading">{IMPORT_HEADING}</h2>

      <div className="import-stage__fixture-row">
        <button type="button" className="btn" onClick={handleLoadCache} disabled={!textEnabled}>
          {IMPORT_BTN_CACHE}
        </button>
        <button type="button" className="btn" onClick={handleLoadDb} disabled={!textEnabled}>
          {IMPORT_BTN_DB}
        </button>
      </div>

      <div className="import-stage__field">
        <label htmlFor="runbook-input" className="import-stage__label">
          {lanternTarget === "runbook-input" ? (
            <LanternBadge>{IMPORT_TEXTAREA_LABEL}</LanternBadge>
          ) : (
            IMPORT_TEXTAREA_LABEL
          )}
        </label>
        <textarea
          id="runbook-input"
          className="import-stage__textarea"
          value={state.rawText}
          onChange={handleTextChange}
          data-lantern={lanternTarget === "runbook-input" ? "true" : undefined}
          spellCheck={false}
        />
      </div>

      {isEmpty && (
        <p className="import-stage__empty-state">{IMPORT_EMPTY_STATE}</p>
      )}

      <div className="import-stage__actions">
        {submitButton}
      </div>

      {state.parsed !== null && (
        <div className="import-stage__meta">
          {textChanged ? (
            <span>{IMPORT_TEXT_CHANGED(state.parsed.revisionId)}</span>
          ) : (
            <>
              <span>{IMPORT_REVISION(state.parsed.revisionId)}</span>
              <span>{IMPORT_STEP_COUNT(state.parsed.steps.length)}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
