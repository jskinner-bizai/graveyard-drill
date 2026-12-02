// parser.ts: parse Markdown text into a ParsedRunbook.
// Synchronous, pure, no I/O. Treats all Markdown content as inert text.
//
// Line ending normalisation: the parser splits on CRLF, lone CR, or LF before
// processing. After splitting, every line carries no trailing carriage return.
// bodyText lines are joined with LF. The revisionId is computed from the exact
// original text passed in, so a CRLF document and its LF twin get different ids.
//
// Fenced code blocks: a line whose first non-whitespace characters (up to three
// leading spaces allowed) are three or more backticks or three or more tildes
// opens a fence. A backtick opener cannot have another backtick later on its line
// (CommonMark 4.5), so a code span line opens nothing. The fence closes on the next line that starts with the same
// character repeated at least as many times and nothing else but spaces. An
// unclosed fence runs to end of document. Lines inside a fence never start steps.

import { computeRevisionIdSync } from "./hash.js";
import type { ParsedRunbook, ParsedStep, SourceRange } from "./model.js";

// ATX heading: ## or ### (but not # which is typically the runbook title)
const HEADING_RE = /^#{2,3}\s+(.+)$/;

// Top-level unordered list item: starts with -, *, or + and a space, not indented
const UNORDERED_ITEM_RE = /^[-*+]\s+(.+)$/;

// Top-level ordered list item: starts with a digit(s) followed by . or ) and a space
const ORDERED_ITEM_RE = /^\d+[.)]\s+(.+)$/;

/**
 * Returns true if the line opens a fenced code block and returns the fence
 * character and fence length, or null if it does not.
 */
function parseFenceOpen(line: string): { char: string; length: number } | null {
  // Up to three leading spaces are allowed before the fence characters.
  // A backtick fence cannot have a backtick in its info string (CommonMark 4.5), so a
  // line such as three backticks, text, three backticks is a code span, not an opener.
  // A tilde fence may have backticks after the tildes.
  const m = /^[ ]{0,3}(?:(`{3,})[^`]*$|(~{3,}))/.exec(line);
  if (m === null) return null;
  const fence = m[1] ?? m[2];
  if (fence === undefined) return null;
  return { char: fence[0] ?? "`", length: fence.length };
}

/**
 * Returns true if the line closes a fence with the given character and minimum
 * length. The closing line must consist only of that character (at least fenceLen
 * times) and optional trailing spaces.
 */
function isFenceClose(line: string, fenceChar: string, fenceLen: number): boolean {
  const escaped = fenceChar === "`" ? "`" : "~";
  const re = new RegExp(`^[ ]{0,3}${escaped}{${String(fenceLen)},}\\s*$`);
  return re.test(line);
}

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
 * Line numbers are 1-based. Lines inside fenced code blocks are never steps.
 * Input may use CRLF, lone CR, or LF line endings; all are normalised before
 * parsing. The revisionId is a hash of the original text before normalisation.
 */
export function parseRunbook(text: string): ParsedRunbook {
  const revisionId = computeRevisionIdSync(text);

  // Split on CRLF first, then lone CR or LF.
  const lines = text.split(/\r\n|\r|\n/);

  // Collect boundary positions: { lineNumber (1-based), title }
  const boundaries: Array<{ lineNumber: number; title: string }> = [];

  // Fence state: null when not inside a fence, or { char, length } when inside.
  let fence: { char: string; length: number } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";

    if (fence !== null) {
      // Inside a fenced block: look for the matching closing fence.
      if (isFenceClose(line, fence.char, fence.length)) {
        fence = null;
      }
      // Lines inside the fence never start steps.
      continue;
    }

    // Not inside a fence: check if this line opens one.
    const openFence = parseFenceOpen(line);
    if (openFence !== null) {
      fence = openFence;
      // The opening fence line itself does not start a step.
      continue;
    }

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
    // End line is one before the next boundary, or end of document.
    const nextBoundaryLine =
      idx + 1 < boundaries.length
        ? (boundaries[idx + 1]?.lineNumber ?? lines.length + 1)
        : lines.length + 1;
    const endLine = nextBoundaryLine - 1;

    const sourceLines: SourceRange = { startLine, endLine };

    // bodyText: raw lines of this step joined with LF (1-based to 0-based).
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
