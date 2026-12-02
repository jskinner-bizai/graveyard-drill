// fourthReviewRender.test.tsx: U6 of the fourth outside review, 2026-12-02 (T-W26).
// The Required line notes are computed once per document and step list, not on every
// render: typing in the Add dependency field of a step card must not scan the document
// again. The module is wrapped so its calls can be counted. Behaviour only, no clock.

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReviewStage } from "../src/stages/ReviewStage.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { requiredLineNotes } from "../src/extractor/requiredLines.js";
import { REVIEW_DEP_NEW_NAME_LABEL } from "../src/copy.js";
import type { SessionState } from "../src/session/types.js";

vi.mock("../src/extractor/requiredLines.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/extractor/requiredLines.js")>();
  return { ...actual, requiredLineNotes: vi.fn(actual.requiredLineNotes) };
});

describe("U6: the notes are not recomputed while typing on a step card", () => {
  // 200 names keep the rendered card small. The 4,000 name line is tested without a DOM
  // in fourthReview.test.ts.
  it("a long Required line, then typing in the add form: no new scan", async () => {
    const names = Array.from({ length: 200 }, (_, i) => `resource-${String(i).padStart(4, "0")}`);
    const text = ["## Big", "Required: " + names.map((n) => `\`${n}\` (resource)`).join(", "), "Required: oops", ""].join("\n");
    let state: SessionState = reduce(initialState, { type: "SET_RAW_TEXT", text });
    state = reduce(state, { type: "SUBMIT_IMPORT" });

    const counted = vi.mocked(requiredLineNotes);
    counted.mockClear();
    render(<ReviewStage dispatch={() => undefined} state={state} />);
    const afterRender = counted.mock.calls.length;
    expect(afterRender).toBeGreaterThan(0);
    // The malformed line on the card is named, so the notes were built.
    expect(document.querySelectorAll(".review-step__note")).toHaveLength(1);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(REVIEW_DEP_NEW_NAME_LABEL), "new-name");
    expect(counted.mock.calls.length).toBe(afterRender);
    expect((screen.getByLabelText(REVIEW_DEP_NEW_NAME_LABEL) as HTMLInputElement).value).toBe("new-name");
  });
});
