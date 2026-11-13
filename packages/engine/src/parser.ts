// parser.ts — parse Markdown text into a ParsedRunbook.
// Synchronous, pure, no I/O. Treats all Markdown content as inert text.

import { computeRevisionIdSync } from "./hash.js";
import type { ParsedRunbook, ParsedStep, SourceRange } from "./model.js";

// ATX heading: ## or ### (but not # which is typically the runbook title)
const HEADING_RE = /^#{2,3}\s+(.+)$/;

// Top-level unordered list item: starts with -, *, or + and a space, not indented
const UNORDERED_ITEM_RE = /^[-*+]\s+(.+)$/;

// Top-level ordered list item: starts with a digit(s) followed by . or ) and a space
const ORDERED_ITEM_RE = /^\d+[.)]\s+(.+)$/;

/**
 * Returns true if the line starts a new step boundary.
 * Extracts and returns the title if it does, or null otherwise.
 */
function extractStepTitle(line: string): string | null {
  const heading = HEADING_RE.exec(line);
  if (heading !== null) return heading[1]?.trim() ?? "";

  const unordered = UNORDERED_ITEM_RE.exec(line);
  if (unordered !== null) return unordered[1]?.trim() ?? "";

  const ordered = ORDERED_ITEM_RE.exec(line);
  if (ordered !== null) return ordered[1]?.trim() ?? "";

  return null;
}

/**
 * Parse a Markdown string into a ParsedRunbook.
 * Steps are identified by ATX headings (## or ###) or top-level list items.
 * Line numbers are 1-based.
 */
export function parseRunbook(text: string): ParsedRunbook {
  const revisionId = computeRevisionIdSync(text);
  const lines = text.split("\n");

  // Collect boundary positions: { lineNumber (1-based), title }
  const boundaries: Array<{ lineNumber: number; title: string }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const title = extractStepTitle(line);
    if (title !== null) {
      boundaries.push({ lineNumber: i + 1, title });
    }
  }

  if (boundaries.length === 0) {
    return { revisionId, steps: [] };
  }

  const steps: ParsedStep[] = boundaries.map((boundary, idx) => {
    const startLine = boundary.lineNumber;
    // End line is one before the next boundary, or end of document
    const nextBoundaryLine =
      idx + 1 < boundaries.length
        ? (boundaries[idx + 1]?.lineNumber ?? lines.length + 1)
        : lines.length + 1;
    const endLine = nextBoundaryLine - 1;

    const sourceLines: SourceRange = { startLine, endLine };

    // bodyText: raw lines of this step joined with newlines (1-based to 0-based)
    const bodyLines = lines.slice(startLine - 1, endLine);
    const bodyText = bodyLines.join("\n");

    const id = "step-" + String(startLine);

    return {
      id,
      title: boundary.title,
      sourceLines,
      bodyText,
    };
  });

  return { revisionId, steps };
}
