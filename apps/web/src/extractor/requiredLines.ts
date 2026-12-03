// requiredLines.ts: every Required line of a document is accounted for (US-W2.2b).
//
// A Required line is a line that, after leading horizontal white space and any number of
// list and quote markers, continues with Required: in any letter case. Every such line in
// the whole document, before the first step, inside steps and inside what the scanner
// takes for a code fence, ends up as exactly one of two things: read as a declaration
// (the extractor proposes its items with that source line), or named here by its line
// number with the reason it was not read. When more than one reason fits, the first in
// this order wins: inside a fence, before the first step, after a marker, not valid.
// Pure, no DOM.

import type { ParsedStep } from "@graveyard-drill/engine";
import { fenceOpenerLines } from "../fences.js";
import { isMarkedRequiredLine, isRequiredLine, isValidDeclarationLine } from "./dependencyExtractor.js";

export type RequiredNoteReason = "fenced" | "before-first-step" | "marked" | "malformed";

export interface RequiredLineNote {
  /** 1-based line number in the document. */
  line: number;
  reason: RequiredNoteReason;
  /** The step the line belongs to, for the reasons marked and malformed; else null. */
  stepId: string | null;
  /** The line that opened the fence, for the reason fenced; else null. */
  openedAt: number | null;
}

/**
 * The notes for the Required lines of a document that are not read as declarations, in
 * line order. A valid declaration inside a step gets no note: the extractor proposes it.
 * The steps are the parsed steps of this text, in document order.
 */
export function requiredLineNotes(text: string, steps: readonly ParsedStep[]): RequiredLineNote[] {
  // The same line breaks as the engine parser: CR LF, CR, LF, U+2028 and U+2029 (W3).
  const lines = text.split(/\r\n|[\r\n\u2028\u2029]/);
  const owners = fenceOpenerLines(lines);
  const firstStart = steps[0]?.sourceLines.startLine ?? Number.POSITIVE_INFINITY;
  const notes: RequiredLineNote[] = [];
  let stepIndex = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (!isRequiredLine(line)) continue;
    const lineNumber = i + 1;

    const openedAt = owners[i] ?? null;
    if (openedAt !== null) {
      notes.push({ line: lineNumber, reason: "fenced", stepId: null, openedAt });
      continue;
    }
    if (lineNumber < firstStart) {
      notes.push({ line: lineNumber, reason: "before-first-step", stepId: null, openedAt: null });
      continue;
    }

    // The step whose range holds the line: the last step that starts at or before it.
    for (;;) {
      const next = steps[stepIndex + 1];
      if (next === undefined || next.sourceLines.startLine > lineNumber) break;
      stepIndex++;
    }
    const stepId = steps[stepIndex]?.id ?? null;

    if (isMarkedRequiredLine(line)) {
      notes.push({ line: lineNumber, reason: "marked", stepId, openedAt: null });
    } else if (!isValidDeclarationLine(line)) {
      notes.push({ line: lineNumber, reason: "malformed", stepId, openedAt: null });
    }
  }
  return notes;
}
