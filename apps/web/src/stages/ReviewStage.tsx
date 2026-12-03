import { useMemo, useState } from "react";
import "./ReviewStage.css";
import { LanternBadge } from "../components/LanternBadge.js";
import {
  REVIEW_HEADING,
  REVIEW_STEP_LABEL,
  REVIEW_PROPOSED,
  REVIEW_CONFIRMED,
  REVIEW_BTN_ACCEPT,
  REVIEW_BTN_REMOVE,
  REVIEW_BTN_RENAME,
  REVIEW_BTN_ADD,
  REVIEW_BTN_MARK_DONE,
  REVIEW_BTN_ACCEPT_ALL,
  REVIEW_BTN_NEXT,
  REVIEW_UNREVIEWED,
  REVIEW_WAITING_COUNT,
  REVIEW_DEP_NAME_LABEL,
  REVIEW_DEP_NAME_PLACEHOLDER,
  REVIEW_DEP_NEW_NAME_LABEL,
  REVIEW_DEP_KIND_LABEL,
  REVIEW_DEP_KIND_OPTION_RESOURCE,
  REVIEW_DEP_KIND_OPTION_ASSUMPTION,
  REVIEW_DEP_KIND_SELECTOR_LABEL,
  REVIEW_BTN_SAVE,
  REVIEW_BTN_CANCEL,
  REVIEW_RENAME_ARIA,
  DEP_KIND_TAG,
  REVIEW_SOURCE_LINE,
  REVIEW_NO_STEPS,
  REVIEW_MALFORMED_REQUIRED,
  REVIEW_MARKED_REQUIRED,
  REVIEW_UNCLOSED_FENCE,
  REVIEW_BEFORE_FIRST_STEP_REQUIRED,
  REVIEW_FENCED_REQUIRED,
  REVIEW_STEP_COUNT,
  REVIEW_BTN_BACK,
  SOURCE_DOCUMENT_HEADING,
  STEP_ID_TAG,
} from "../copy.js";
import { LineGutter } from "../components/LineGutter.js";
import { requiredLineNotes } from "../extractor/requiredLines.js";
import type { RequiredLineNote } from "../extractor/requiredLines.js";
import { unclosedFenceLine } from "../fences.js";
import {
  selectAllReviewed,
  selectConfirmedLine,
  selectLanternTarget,
  selectOpenProposals,
  selectParsedText,
  selectUnreviewedCount,
} from "../session/selectors.js";
import { canAcceptAll, canAddDependency, canAdvanceToScenario } from "../session/eligibility.js";
import type { Action, Dependency, ReviewedStep, SessionState } from "../session/types.js";

interface ReviewStageProps {
  dispatch: (a: Action) => void;
  state: SessionState;
}

interface StepCardProps {
  rs: ReviewedStep;
  index: number;
  dispatch: (a: Action) => void;
  /** The Required line notes of this step (marked or malformed), in line order. */
  notes: readonly RequiredLineNote[];
  /** Whether the reducer would add this dependency to this step (US-W1.12). */
  canAdd: (dep: Dependency) => boolean;
}

// The text of one Required line note (US-W2.2b). Each reason has its own wording.
function noteText(note: RequiredLineNote): string {
  switch (note.reason) {
    case "fenced":
      return REVIEW_FENCED_REQUIRED(note.line, note.openedAt ?? note.line);
    case "before-first-step":
      return REVIEW_BEFORE_FIRST_STEP_REQUIRED(note.line);
    case "marked":
      return REVIEW_MARKED_REQUIRED(note.line);
    case "malformed":
      return REVIEW_MALFORMED_REQUIRED(note.line);
    default: {
      const _exhaustive: never = note.reason;
      return _exhaustive;
    }
  }
}

const NO_NOTES: readonly RequiredLineNote[] = [];

function StepCard({ rs, index, dispatch, notes, canAdd }: StepCardProps): JSX.Element {
  // The rename form is bound to the dependency it was opened on (name and kind), never
  // to a position in the list, so removing or adding another row cannot move it onto a
  // different dependency (R2). All other pending state here is a text value or a kind
  // choice for the add form, and none of it points at a row.
  const [renaming, setRenaming] = useState<Dependency | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [addName, setAddName] = useState("");
  const [addKind, setAddKind] = useState<"resource" | "assumption">("resource");

  const stepId = rs.parsed.id;

  // If the dependency the form was opened on is gone, the form goes with it.
  if (renaming !== null && !rs.confirmed.some((d) => d.name === renaming.name && d.kind === renaming.kind)) {
    setRenaming(null);
  }

  function handleAcceptProposal(dep: Dependency, sourceLine: number): void {
    dispatch({ type: "ACCEPT_DEPENDENCY", stepId, dep, sourceLine });
  }

  function handleRemoveConfirmed(dep: Dependency): void {
    dispatch({ type: "REMOVE_DEPENDENCY", stepId, dep });
  }

  function handleStartRename(dep: Dependency): void {
    setRenaming({ name: dep.name, kind: dep.kind });
    setRenameValue(dep.name);
  }

  function handleConfirmRename(): void {
    if (renaming === null) return;
    // The original dependency must still be there. If not, close the form and change
    // nothing.
    const dep = rs.confirmed.find((d) => d.name === renaming.name && d.kind === renaming.kind);
    const trimmed = renameValue.trim();
    // An empty value, or a value that is the same name once trimmed, changes nothing:
    // the form closes and nothing is dispatched.
    if (dep === undefined || trimmed.length === 0 || trimmed === dep.name) {
      setRenaming(null);
      return;
    }
    dispatch({
      type: "RENAME_DEPENDENCY",
      stepId,
      oldName: dep.name,
      newDep: { name: trimmed, kind: dep.kind },
    });
    setRenaming(null);
  }

  // The Add button is enabled exactly when the reducer would add the name: not empty
  // after trimming and not already on the step (US-W1.12, W5).
  const addEnabled = canAdd({ name: addName.trim(), kind: addKind });

  function handleAdd(): void {
    if (!addEnabled) return;
    dispatch({ type: "ADD_DEPENDENCY", stepId, dep: { name: addName.trim(), kind: addKind } });
    setAddName("");
  }

  function handleMarkReviewed(): void {
    dispatch({ type: "MARK_STEP_REVIEWED", stepId });
  }

  const src = rs.parsed.sourceLines;
  const label = REVIEW_STEP_LABEL(index + 1, rs.parsed.title, src.startLine, src.endLine);

  // A proposal that is confirmed or discarded is not shown again. A group label shows
  // only when its group has at least one dependency, so after Accept all there is no
  // empty "Proposed" label above "Confirmed".
  const openProposals = selectOpenProposals(rs);
  // The notes come from the stage, computed once per document and step list
  // (US-W2.2b, U6), so typing in a form on this card scans nothing.

  return (
    <div className="review-step">
      <h3 className="review-step__header">{label}</h3>
      <p className="step-id review-step__id">{STEP_ID_TAG(rs.parsed.id)}</p>

      {rs.reviewed ? (
        <p className="review-step__status">{REVIEW_CONFIRMED}</p>
      ) : (
        <p className="review-step__status review-step__status--unreviewed">{REVIEW_UNREVIEWED}</p>
      )}

      {notes.map((note) => (
        <p key={note.line} className="review-step__note">
          {noteText(note)}
        </p>
      ))}

      {openProposals.length > 0 && (
        <div className="review-step__deps">
          <strong className="review-step__proposal-label">{REVIEW_PROPOSED}</strong>
          {openProposals.map((p, pi) => (
            <div key={pi} className="review-step__dep-row">
              <span className="review-step__dep-name">{p.name}</span>
              <span className="review-step__dep-kind">{DEP_KIND_TAG(p.kind)}</span>
              <span className="review-step__dep-line">{REVIEW_SOURCE_LINE(p.sourceLine)}</span>
              <button
                type="button"
                className="btn"
                onClick={() => handleAcceptProposal({ name: p.name, kind: p.kind }, p.sourceLine)}
              >
                {REVIEW_BTN_ACCEPT}
              </button>
            </div>
          ))}
        </div>
      )}

      {rs.confirmed.length > 0 && (
        <div className="review-step__deps">
          <strong className="review-step__confirmed-label">{REVIEW_CONFIRMED}</strong>
          {rs.confirmed.map((d) => (
            <div key={`${d.kind}:${d.name}`} className="review-step__dep-row">
              {renaming !== null && renaming.name === d.name && renaming.kind === d.kind ? (
                <span className="review-step__rename-form">
                  <input
                    type="text"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    aria-label={REVIEW_RENAME_ARIA(d.name)}
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={handleConfirmRename}
                  >
                    {REVIEW_BTN_SAVE}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setRenaming(null)}
                  >
                    {REVIEW_BTN_CANCEL}
                  </button>
                </span>
              ) : (
                <>
                  <span className="review-step__dep-name">{d.name}</span>
                  <span className="review-step__dep-kind">{DEP_KIND_TAG(d.kind)}</span>
                  {selectConfirmedLine(rs, d) !== null && (
                    <span className="review-step__dep-line">
                      {REVIEW_SOURCE_LINE(selectConfirmedLine(rs, d) ?? 0)}
                    </span>
                  )}
                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleRemoveConfirmed(d)}
                  >
                    {REVIEW_BTN_REMOVE}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleStartRename(d)}
                  >
                    {REVIEW_BTN_RENAME}
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="review-step__add-form">
        <label>
          <span className="sr-only">{REVIEW_DEP_NAME_LABEL}</span>
          <input
            type="text"
            value={addName}
            onChange={(e) => setAddName(e.target.value)}
            placeholder={REVIEW_DEP_NAME_PLACEHOLDER}
            aria-label={REVIEW_DEP_NEW_NAME_LABEL}
          />
        </label>
        <label>
          <span className="sr-only">{REVIEW_DEP_KIND_SELECTOR_LABEL}</span>
          <select
            value={addKind}
            onChange={(e) => setAddKind(e.target.value as "resource" | "assumption")}
            aria-label={REVIEW_DEP_KIND_LABEL}
          >
            <option value={REVIEW_DEP_KIND_OPTION_RESOURCE}>{REVIEW_DEP_KIND_OPTION_RESOURCE}</option>
            <option value={REVIEW_DEP_KIND_OPTION_ASSUMPTION}>{REVIEW_DEP_KIND_OPTION_ASSUMPTION}</option>
          </select>
        </label>
        <button type="button" className="btn" onClick={handleAdd} disabled={!addEnabled}>
          {REVIEW_BTN_ADD}
        </button>
      </div>

      <div className="review-step__actions">
        {!rs.reviewed && (
          <button type="button" className="btn" onClick={handleMarkReviewed}>
            {REVIEW_BTN_MARK_DONE}
          </button>
        )}
      </div>
    </div>
  );
}

export function ReviewStage({ dispatch, state }: ReviewStageProps): JSX.Element {
  const allReviewed = selectAllReviewed(state);
  const unreviewedCount = selectUnreviewedCount(state);
  const lanternTarget = selectLanternTarget(state);
  // Each button is enabled exactly when the reducer accepts its action (US-W1.12).
  const acceptAllEnabled = canAcceptAll(state);
  const advanceEnabled = canAdvanceToScenario(state);

  function handleAcceptAll(): void {
    dispatch({ type: "ACCEPT_ALL_PROPOSALS" });
  }

  function handleAdvance(): void {
    dispatch({ type: "ADVANCE_TO_SCENARIO" });
  }

  function handleBack(): void {
    dispatch({ type: "RETURN_TO_IMPORT" });
  }

  const noSteps = state.reviewedSteps.length === 0;
  // The review shows the text the steps were parsed from, never a newer text in the
  // editor (US-W1.10).
  const parsedText = selectParsedText(state);
  // A fence still open at the last line turned everything after it into code (S6).
  const openFenceLine = unclosedFenceLine(parsedText.split("\n"));

  // Every Required line is accounted for (US-W2.2b). The notes are computed once per
  // document and step list, not on every render (U6). The parsed steps of the shown
  // revision are used; a state built without a parse falls back to the reviewed steps.
  const parsedSteps = state.parsed?.steps;
  const fallbackSteps = parsedSteps === undefined ? state.reviewedSteps : null;
  const allNotes = useMemo(
    () => requiredLineNotes(parsedText, parsedSteps ?? (fallbackSteps ?? []).map((rs) => rs.parsed)),
    [parsedText, parsedSteps, fallbackSteps]
  );
  const { documentNotes, stepNotes } = useMemo(() => {
    const byStep = new Map<string, RequiredLineNote[]>();
    const doc: RequiredLineNote[] = [];
    for (const note of allNotes) {
      if (note.stepId === null) {
        doc.push(note);
        continue;
      }
      const list = byStep.get(note.stepId);
      if (list === undefined) byStep.set(note.stepId, [note]);
      else list.push(note);
    }
    return { documentNotes: doc, stepNotes: byStep };
  }, [allNotes]);

  return (
    <div className="review-stage">
      <h2 className="stage-heading">{REVIEW_HEADING}</h2>
      <p className="review-stage__step-count">{REVIEW_STEP_COUNT(state.reviewedSteps.length)}</p>

      {openFenceLine !== null && (
        <p className="review-stage__fence-note">{REVIEW_UNCLOSED_FENCE(openFenceLine)}</p>
      )}

      {documentNotes.map((note) => (
        <p key={note.line} className="review-stage__line-note">
          {noteText(note)}
        </p>
      ))}

      {noSteps && (
        <div className="review-stage__no-steps">
          <p>{REVIEW_NO_STEPS}</p>
          <button
            id="review-back"
            type="button"
            className="btn btn--primary"
            onClick={handleBack}
            data-lantern={lanternTarget === "review-back" ? "true" : undefined}
          >
            {lanternTarget === "review-back" ? (
              <LanternBadge>{REVIEW_BTN_BACK}</LanternBadge>
            ) : (
              REVIEW_BTN_BACK
            )}
          </button>
        </div>
      )}

      {!noSteps && !allReviewed && (
        <p className="review-stage__summary">{REVIEW_WAITING_COUNT(unreviewedCount)}</p>
      )}

      <div className="review-stage__actions">
        <button
          id="accept-all-proposals"
          type="button"
          className="btn"
          onClick={handleAcceptAll}
          disabled={!acceptAllEnabled}
          data-lantern={lanternTarget === "accept-all-proposals" ? "true" : undefined}
        >
          {lanternTarget === "accept-all-proposals" ? (
            <LanternBadge>{REVIEW_BTN_ACCEPT_ALL}</LanternBadge>
          ) : (
            REVIEW_BTN_ACCEPT_ALL
          )}
        </button>
        <button
          id="advance-to-scenario"
          type="button"
          className="btn btn--primary"
          onClick={handleAdvance}
          disabled={!advanceEnabled}
          data-lantern={lanternTarget === "advance-to-scenario" ? "true" : undefined}
        >
          {lanternTarget === "advance-to-scenario" ? (
            <LanternBadge>{REVIEW_BTN_NEXT}</LanternBadge>
          ) : (
            REVIEW_BTN_NEXT
          )}
        </button>
      </div>

      <div className="review-steps">
        {state.reviewedSteps.map((rs, i) => (
          <StepCard
            key={rs.parsed.id}
            rs={rs}
            index={i}
            dispatch={dispatch}
            notes={stepNotes.get(rs.parsed.id) ?? NO_NOTES}
            canAdd={(dep) => canAddDependency(state, rs.parsed.id, dep)}
          />
        ))}
      </div>

      <section className="review-stage__source">
        <h3 className="review-stage__source-heading">{SOURCE_DOCUMENT_HEADING}</h3>
        <LineGutter rawText={parsedText} highlight={null} />
      </section>
    </div>
  );
}
