// parser.ts: parse Markdown text into a ParsedRunbook.
// Synchronous, pure, no I/O. Treats all Markdown content as inert text.
//
// Line ending normalisation: the parser splits on CRLF, lone CR, LF, U+2028 (line
// separator) or U+2029 (paragraph separator) before processing. After splitting, every
// line carries no trailing carriage return and no separator. bodyText lines are joined
// with LF. The revisionId is computed from the exact original text passed in, so a CRLF
// document and its LF twin get different ids.
//
// Step boundaries (US-1.9): an ATX heading of level two or three with up to three
// leading spaces, or a top level list item at the left edge. A heading or a list item
// whose title is empty after trimming is not a step boundary.
//
// Fenced code blocks (US-1.7): a line whose first non-whitespace characters (up to three
// leading spaces allowed) are three or more backticks or three or more tildes opens a
// fence. A backtick opener cannot have another backtick later on its line (CommonMark
// 4.5), so a code span line opens nothing. The fence closes on the next line that starts
// with the same character repeated at least as many times, with at most three columns of
// indentation, and nothing after the fence characters but spaces and tabs. A no-break
// space or a form feed there means the line is not a closer. An unclosed fence runs to
// end of document. Lines inside a fence never start steps.
//
// List items: widths are columns, a tab runs to the next tab stop of four. The scanner
// keeps the content column of the current top level list item. A line that is not blank
// and starts left of it, or a step heading, ends the item. A fence bound to the item opens
// directly after the marker (that line is still a step) or on a continuation line indented
// zero to three columns from the content column. Its closer may be indented up to the
// content column plus three, and it ends without a closer at a line that is not blank and
// starts left of the content column. That line is read normally, at the top level: this
// test comes before the test for a closing fence, so such a line is never the closer of
// that fence, and a fence delimiter on it opens a new fence. A heading whose title is
// empty after trimming is not a step boundary.
// The same rule is in apps/web/src/fences.ts. Keep the two in step.

import { computeRevisionIdSync } from "./hash.js";
import type { ParsedRunbook, ParsedStep, SourceRange } from "./model.js";

// ATX heading: ## or ### (but not # which is typically the runbook title), with up to
// three leading spaces. Four or more is not a heading.
const HEADING_RE = /^ {0,3}#{2,3}\s+(.+)$/;

// Top-level unordered list item: starts with -, *, or + and a space, not indented
const UNORDERED_ITEM_RE = /^[-*+]\s+(.+)$/;

// Top-level ordered list item: starts with a digit(s) followed by . or ) and a space
const ORDERED_ITEM_RE = /^\d+[.)]\s+(.+)$/;

// An open fence: its character, its length, how many columns of indentation its closing
// line may have, and the content column of the list item it belongs to (or null).
interface Fence {
  char: string;
  length: number;
  closeIndent: number;
  listContent: number | null;
}

// A top level list marker and the white space after it: a hyphen, asterisk or plus, or
// digits then a point or a closing bracket, then one or more spaces or tabs.
const LIST_MARKER_RE = /^(?:[-*+]|\d+[.)])[ \t]+/;

/** The column reached after the text, from column 0. A tab runs to the next stop of four. */
function columnsOf(text: string): number {
  let col = 0;
  for (const ch of text) col = ch === "\t" ? col + 4 - (col % 4) : col + 1;
  return col;
}

/** The leading spaces and tabs of a line: how many characters and how many columns. */
function indentOf(line: string): { chars: number; cols: number } {
  const lead = /^[ \t]*/.exec(line)?.[0] ?? "";
  return { chars: lead.length, cols: columnsOf(lead) };
}

function isBlank(line: string): boolean {
  return /^[ \t]*$/.test(line);
}

/**
 * Reads a fence opener at the start of the text. A backtick fence cannot have a
 * backtick in its info string (CommonMark 4.5), so a line such as three backticks,
 * text, three backticks is a code span, not an opener. A tilde fence may have
 * backticks after the tildes.
 */
function fenceIn(text: string): { char: string; length: number } | null {
  const m = /^(?:(`{3,})[^`]*$|(~{3,}))/.exec(text);
  if (m === null) return null;
  const fence = m[1] ?? m[2];
  if (fence === undefined) return null;
  return { char: fence[0] ?? "`", length: fence.length };
}

/**
 * The title of a step heading, trimmed, or null when the line is not a step heading. A
 * heading whose title is empty after trimming (two hashes and then only white space) is
 * not a step boundary and not a heading for the list item reset (US-1.9, V7).
 */
function headingTitle(line: string): string | null {
  const heading = HEADING_RE.exec(line);
  if (heading === null) return null;
  const title = heading[1]?.trim() ?? "";
  return title.length > 0 ? title : null;
}

/**
 * Reads one line that is not inside a fence. Returns the fence it opens (or null) and
 * the content column of the list item after it (or null).
 */
function readOutside(line: string, listContent: number | null): { open: Fence | null; listContent: number | null } {
  const blank = isBlank(line);
  const indent = indentOf(line);
  let content = listContent;
  if (content !== null && !blank && indent.cols < content) content = null;
  if (headingTitle(line) !== null) return { open: null, listContent: null };

  const marker = LIST_MARKER_RE.exec(line);
  if (marker !== null) {
    const col = columnsOf(marker[0]);
    const inner = fenceIn(line.slice(marker[0].length));
    const open = inner === null ? null : { ...inner, closeIndent: col + 3, listContent: col };
    return { open, listContent: col };
  }

  if (content !== null && !blank) {
    // A continuation line of the list item: indent.cols is at least the content column.
    if (indent.cols <= content + 3) {
      const inner = fenceIn(line.slice(indent.chars));
      if (inner !== null) {
        return { open: { ...inner, closeIndent: content + 3, listContent: content }, listContent: content };
      }
    }
    return { open: null, listContent: content };
  }

  const spaces = /^ {0,3}/.exec(line)?.[0] ?? "";
  const direct = fenceIn(line.slice(spaces.length));
  const open = direct === null ? null : { ...direct, closeIndent: 3, listContent: null };
  return { open, listContent: content };
}

/**
 * Returns true if the line closes the fence. The closing line is the fence character
 * (at least as many times as the opener) with at most closeIndent columns of
 * indentation, and after it only spaces and tabs. Not \s: a no-break space or a form
 * feed after the fence characters means the line is not a closer.
 */
function isFenceClose(line: string, fence: Fence): boolean {
  const indent = indentOf(line);
  if (indent.cols > fence.closeIndent) return false;
  const re = new RegExp(`^${fence.char}{${String(fence.length)},}[ \\t]*$`);
  return re.test(line.slice(indent.chars));
}

/**
 * Returns true if the line starts a new step boundary.
 * Extracts and returns the title if it does, or null otherwise.
 */
function extractStepTitle(line: string): string | null {
  const heading = headingTitle(line);
  if (heading !== null) return heading;

  const unordered = UNORDERED_ITEM_RE.exec(line);
  if (unordered !== null) return nonEmpty(unordered[1]);

  const ordered = ORDERED_ITEM_RE.exec(line);
  if (ordered !== null) return nonEmpty(ordered[1]);

  return null;
}

/** The trimmed title, or null when it is empty after trimming (US-1.9, W6). */
function nonEmpty(raw: string | undefined): string | null {
  const title = raw?.trim() ?? "";
  return title.length > 0 ? title : null;
}

/**
 * Parse a Markdown string into a ParsedRunbook.
 * Steps are identified by ATX headings (## or ###) or top-level list items.
 * Line numbers are 1-based. Lines inside fenced code blocks are never steps.
 * Input may use CRLF, lone CR, LF, U+2028 or U+2029 line endings; all are normalised before
 * parsing. The revisionId is a hash of the original text before normalisation.
 */
export function parseRunbook(text: string): ParsedRunbook {
  const revisionId = computeRevisionIdSync(text);

  // Split on CRLF first, then lone CR, LF, U+2028 and U+2029 (W3).
  const lines = text.split(/\r\n|[\r\n\u2028\u2029]/);

  // Collect boundary positions: { lineNumber (1-based), title }
  const boundaries: Array<{ lineNumber: number; title: string }> = [];

  // Fence state: null when not inside a fence, or the open fence.
  let fence: Fence | null = null;
  // Content column of the current top level list item, or null.
  let listContent: number | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";

    if (fence !== null) {
      // A line that is not blank and starts left of the content column of the list item
      // the fence is bound to ends the list item and its fence first, before the line is
      // tested as a closer (V4). It is read below as if no fence were open, at the top
      // level, where a fence delimiter opens a new fence.
      const bound = fence.listContent;
      if (bound !== null && !isBlank(line) && indentOf(line).cols < bound) {
        fence = null;
        listContent = null;
      } else {
        // Inside a fenced block: look for the matching closing fence. Lines inside the
        // fence never start steps.
        if (isFenceClose(line, fence)) {
          fence = null;
        }
        continue;
      }
    }

    const result = readOutside(line, listContent);
    fence = result.open;
    listContent = result.listContent;

    // A plain opening fence line does not start a step. A list item that opens a fence
    // is still a list item, so it is still a step; extractStepTitle finds it.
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
