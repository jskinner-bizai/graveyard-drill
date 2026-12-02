// fences.ts: which lines of a document are part of a fenced code block.
// Same rule as the engine parser (packages/engine/src/parser.ts). Keep the two in step.
//
// A line with up to three leading spaces and then three or more backticks or tildes
// opens a fence. A backtick opener cannot have another backtick later on its line
// (CommonMark 4.5, the info string of a backtick fence cannot contain a backtick), so a
// code span line such as three backticks, text, three backticks opens nothing. A tilde
// opener may have backticks after the tildes. The fence closes on the next line made of
// that character, at least as many times, with at most three columns of indentation,
// and nothing after the fence characters but spaces and tabs. A no-break space, a form
// feed or any other character there means the line is not a closer. An unclosed fence
// runs to the end of the document.
//
// List items (US-1.7, US-W2.2a). Widths are columns, and a tab runs to the next tab stop
// of four columns. The scanner keeps the content column of the current top level list
// item: the column after its marker and the white space after the marker. A line that is
// not blank and starts left of that column, or a step heading, ends the item. A fence
// bound to the item opens directly after the marker or on a continuation line indented
// zero to three columns from the content column. Its closer may be indented up to the
// content column plus three. It also ends without a closer at a line that is not blank
// and starts left of the content column; that line is outside the fence and is read
// normally, at the top level, so a fence delimiter on it opens a new fence. That test
// comes before the test for a closer: such a line is never the closer (V4). Pure, no DOM.

interface Fence {
  char: string;
  length: number;
  /** Most columns of indentation a closing line may have. */
  closeIndent: number;
  /** 1-based line number of the opening line. */
  line: number;
  /** Content column of the list item the fence belongs to, or null. */
  listContent: number | null;
}

// A top level list marker and the white space after it: a hyphen, asterisk or plus, or
// digits then a point or a closing bracket, then one or more spaces or tabs.
const LIST_MARKER_RE = /^(?:[-*+]|\d+[.)])[ \t]+/;

// A step heading, the same pattern as the engine parser: two or three hashes after up to
// three spaces, then white space and a title. It ends the current list item.
const STEP_HEADING_RE = /^ {0,3}#{2,3}\s+(.+)$/;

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

// A heading whose title is empty after trimming is not a step (engine US-1.9, V7), so it
// does not end a list item either.
function isStepHeading(line: string): boolean {
  const m = STEP_HEADING_RE.exec(line);
  return m !== null && (m[1] ?? "").trim().length > 0;
}

function fenceIn(text: string): { char: string; length: number } | null {
  const m = /^(?:(`{3,})[^`]*$|(~{3,}))/.exec(text);
  const fence = m?.[1] ?? m?.[2];
  if (fence === undefined) return null;
  return { char: fence.charAt(0), length: fence.length };
}

function closes(line: string, fence: Fence): boolean {
  const indent = indentOf(line);
  if (indent.cols > fence.closeIndent) return false;
  // [ \t]* and not \s: a no-break space or a form feed is not padding.
  const re = new RegExp(`^${fence.char}{${String(fence.length)},}[ \\t]*$`);
  return re.test(line.slice(indent.chars));
}

interface LineResult {
  open: Fence | null;
  listContent: number | null;
}

// Read one line that is not inside a fence: does it open one, and what is the content
// column of the list item after it.
function readOutside(line: string, lineNumber: number, listContent: number | null): LineResult {
  const blank = isBlank(line);
  const indent = indentOf(line);
  let content = listContent;
  if (content !== null && !blank && indent.cols < content) content = null;
  if (isStepHeading(line)) return { open: null, listContent: null };

  const marker = LIST_MARKER_RE.exec(line);
  if (marker !== null) {
    const col = columnsOf(marker[0]);
    const inner = fenceIn(line.slice(marker[0].length));
    const open = inner === null ? null : { ...inner, closeIndent: col + 3, line: lineNumber, listContent: col };
    return { open, listContent: col };
  }

  if (content !== null && !blank) {
    // A continuation line of the list item: indent.cols is at least the content column.
    if (indent.cols <= content + 3) {
      const inner = fenceIn(line.slice(indent.chars));
      if (inner !== null) {
        return {
          open: { ...inner, closeIndent: content + 3, line: lineNumber, listContent: content },
          listContent: content,
        };
      }
    }
    return { open: null, listContent: content };
  }

  const spaces = /^ {0,3}/.exec(line)?.[0] ?? "";
  const direct = fenceIn(line.slice(spaces.length));
  const open = direct === null ? null : { ...direct, closeIndent: 3, line: lineNumber, listContent: null };
  return { open, listContent: content };
}

interface FenceScan {
  /** Per line, the 1-based line that opened the fence it is part of, or null. */
  owners: Array<number | null>;
  /** The fence still open after the last line, or null. */
  open: Fence | null;
}

function scan(lines: readonly string[]): FenceScan {
  const owners: Array<number | null> = [];
  let open: Fence | null = null;
  let listContent: number | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (open !== null) {
      // A line that is not blank and starts left of the content column of the list item
      // the fence is bound to ends the list item and its fence first, before the line is
      // tested as a closer (V4). It is then read below at the top level, where a fence
      // delimiter opens a new fence.
      const bound = open.listContent;
      if (bound !== null && !isBlank(line) && indentOf(line).cols < bound) {
        open = null;
        listContent = null;
      } else {
        if (closes(line, open)) {
          owners.push(open.line);
          open = null;
          continue;
        }
        owners.push(open.line);
        continue;
      }
    }
    const result = readOutside(line, i + 1, listContent);
    open = result.open;
    listContent = result.listContent;
    owners.push(open !== null ? i + 1 : null);
  }
  return { owners, open };
}

/**
 * One flag per line. True for the opening line, every line inside, and the closing
 * line of a fence. Text inside a fence is code, so nothing in it is a heading or a
 * Required line.
 */
export function fencedLineFlags(lines: readonly string[]): boolean[] {
  return scan(lines).owners.map((owner) => owner !== null);
}

/**
 * One entry per line: the 1-based number of the line that opened the fence the line is
 * part of (its opening line, a line inside or its closing line), or null outside a fence.
 */
export function fenceOpenerLines(lines: readonly string[]): Array<number | null> {
  return scan(lines).owners;
}

/**
 * The 1-based number of the line that opened a fence which is still open at the last
 * line, or null when every fence is closed. Everything from that line to the end was
 * read as code (S6).
 */
export function unclosedFenceLine(lines: readonly string[]): number | null {
  return scan(lines).open?.line ?? null;
}
