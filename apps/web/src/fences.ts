// fences.ts: which lines of a document are part of a fenced code block.
// Same rule as the engine parser (packages/engine/src/parser.ts). Keep the two in step.
// A line with up to three leading spaces and then three or more backticks or tildes
// opens a fence. A backtick opener cannot have another backtick later on its line
// (CommonMark 4.5, the info string of a backtick fence cannot contain a backtick), so a
// code span line such as three backticks, text, three backticks opens nothing. A tilde
// opener may have backticks after the tildes. A fence can also open directly after a top
// level list marker (hyphen, space, three tildes, text). The fence closes on the next
// line made of that character, at least as many times, with at most three leading
// spaces (the marker width plus three for a block opened after a list marker), and
// nothing after the fence characters but spaces and tabs. A no-break space, a form feed
// or any other character there means the line is not a closer. An unclosed fence runs to
// the end of the document. Pure, no DOM.

interface Fence {
  char: string;
  length: number;
  closeIndent: number;
  /** 1-based line number of the opening line. */
  line: number;
}

// A top level list marker and the white space after it: a hyphen, asterisk or plus, or
// digits then a point or a closing bracket, then one or more spaces or tabs.
const LIST_MARKER_RE = /^(?:[-*+]|\d+[.)])[ \t]+/;

function fenceIn(text: string): { char: string; length: number } | null {
  const m = /^(?:(`{3,})[^`]*$|(~{3,}))/.exec(text);
  const fence = m?.[1] ?? m?.[2];
  if (fence === undefined) return null;
  return { char: fence.charAt(0), length: fence.length };
}

function openerOf(line: string, lineNumber: number): Fence | null {
  const indent = /^ {0,3}/.exec(line)?.[0] ?? "";
  const direct = fenceIn(line.slice(indent.length));
  if (direct !== null) return { ...direct, closeIndent: 3, line: lineNumber };
  const marker = LIST_MARKER_RE.exec(line);
  if (marker === null) return null;
  const inner = fenceIn(line.slice(marker[0].length));
  if (inner === null) return null;
  return { ...inner, closeIndent: marker[0].length + 3, line: lineNumber };
}

function closes(line: string, fence: Fence): boolean {
  // [ \t]* and not \s: a no-break space or a form feed is not padding.
  const re = new RegExp(`^ {0,${String(fence.closeIndent)}}${fence.char}{${String(fence.length)},}[ \\t]*$`);
  return re.test(line);
}

interface FenceScan {
  flags: boolean[];
  /** The fence still open after the last line, or null. */
  open: Fence | null;
}

function scan(lines: readonly string[]): FenceScan {
  const flags: boolean[] = [];
  let open: Fence | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (open !== null) {
      flags.push(true);
      if (closes(line, open)) open = null;
      continue;
    }
    const opener = openerOf(line, i + 1);
    if (opener !== null) {
      open = opener;
      flags.push(true);
      continue;
    }
    flags.push(false);
  }
  return { flags, open };
}

/**
 * One flag per line. True for the opening line, every line inside, and the closing
 * line of a fence. Text inside a fence is code, so nothing in it is a heading or a
 * Required line.
 */
export function fencedLineFlags(lines: readonly string[]): boolean[] {
  return scan(lines).flags;
}

/**
 * The 1-based number of the line that opened a fence which is still open at the last
 * line, or null when every fence is closed. Everything from that line to the end was
 * read as code (S6).
 */
export function unclosedFenceLine(lines: readonly string[]): number | null {
  return scan(lines).open?.line ?? null;
}
