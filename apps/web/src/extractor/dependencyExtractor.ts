// dependencyExtractor.ts: pure function to extract proposed dependencies from a step.
// Reads Required: declaration lines. A declaration is the whole line: optional spaces or
// tabs (a Required line under a list item is indented), then Required:, then one or more
// items, each a backtick quoted name followed by (resource) or (assumption), separated
// by commas, with nothing else on the line except white space and one optional full stop
// at the end (US-W2.2). Any horizontal white space counts as a separator, including the
// no-break space and the other Unicode space separators that a paste brings in. Prose
// that merely mentions an item is not a declaration and proposes nothing.
//
// Deliberate rule (US-W2.2a, S9): a Required line that starts a line outside a fence
// counts as a declaration even when it sits inside a code span that runs over several
// lines. That errs on the side of blocking, which is the safe side, and reading spans
// across lines could hide a real requirement. An example belongs in a fence.

import type { DependencyKind, ParsedStep } from "@graveyard-drill/engine";
import type { ProposedDependency } from "../session/types.js";
import { fencedLineFlags } from "../fences.js";

export type { ProposedDependency };

// Horizontal white space: space, tab, no-break space and the Unicode space separators
// (U+1680, U+2000 to U+200A, U+202F, U+205F, U+3000). Line terminators are not in it.
const HSPACE = "[ \\t\\u00A0\\u1680\\u2000-\\u200A\\u202F\\u205F\\u3000]";
const HSPACE_RE = new RegExp(`^${HSPACE}$`);

function isHSpace(ch: string): boolean {
  return HSPACE_RE.test(ch);
}

// A line that starts with Required: (case-insensitive) after optional spaces or tabs.
const REQUIRED_START_RE = /^[ \t]*Required:/i;

// A line where Required: comes after a list marker or a quote marker at the start of the
// line. It is not read as a declaration, so the review screen names it instead.
const MARKED_REQUIRED_RE = /^[ \t]*(?:(?:>[ \t]*|(?:[-*+]|\d+[.)])[ \t]+))+Required:/i;

// The prefix of a declaration: Required: and at least one horizontal white space
// character. The rest of the line is captured.
const REQUIRED_PREFIX_RE = new RegExp(`^[ \\t]*Required:${HSPACE}+(.*)$`, "i");

// One item, matched at the scan position: `name` (resource) or `name` (assumption).
// Horizontal white space may sit between the closing backtick and the bracket.
const ITEM_SOURCE = `\`([^\`]+)\`${HSPACE}*\\((resource|assumption)\\)`;

interface Item {
  name: string;
  kind: DependencyKind;
}

function skipSpace(text: string, from: number): number {
  let pos = from;
  while (pos < text.length && isHSpace(text.charAt(pos))) pos++;
  return pos;
}

/**
 * Read the text after "Required:" as a declaration. Returns the items in order, or null
 * when the text is not a valid declaration (anything else on the line, an empty item
 * list, a stray comma, a name that is empty once trimmed). The name is trimmed. Two
 * items with the same trimmed name and kind on the line are one item. Pure.
 */
function parseDeclaration(rest: string): Item[] | null {
  const itemRe = new RegExp(ITEM_SOURCE, "y");
  const items: Item[] = [];
  let pos = skipSpace(rest, 0);
  for (;;) {
    itemRe.lastIndex = pos;
    const m = itemRe.exec(rest);
    if (m === null) return null;
    const name = (m[1] ?? "").trim();
    if (name.length === 0) return null;
    const kind: DependencyKind = m[2] === "resource" ? "resource" : "assumption";
    if (!items.some((it) => it.name === name && it.kind === kind)) items.push({ name, kind });
    pos = skipSpace(rest, itemRe.lastIndex);
    if (pos >= rest.length) return items;
    if (rest.charAt(pos) === ".") {
      pos = skipSpace(rest, pos + 1);
      return pos >= rest.length ? items : null;
    }
    if (rest.charAt(pos) !== ",") return null;
    pos = skipSpace(rest, pos + 1);
  }
}

/**
 * Extract proposed dependencies from a parsed step.
 *
 * Pure function: reads only step.bodyText and step.sourceLines.startLine.
 * Returns proposals in document order.
 */
export function extractDependencies(step: ParsedStep): ProposedDependency[] {
  const proposals: ProposedDependency[] = [];
  const lines = step.bodyText.split("\n");
  // A line inside a fenced code block is code, not a Required line (US-W2.2a).
  const fenced = fencedLineFlags(lines);

  for (let i = 0; i < lines.length; i++) {
    if (fenced[i] === true) {
      continue;
    }
    const line = lines[i] ?? "";
    const match = REQUIRED_PREFIX_RE.exec(line);
    if (match === null) {
      continue;
    }
    const items = parseDeclaration(match[1] ?? "");
    if (items === null) {
      continue;
    }

    // 1-based line in the document = step start line + offset within bodyText
    const sourceLine = step.sourceLines.startLine + i;

    for (const { name, kind } of items) {
      // Belt-and-suspenders: only emit if the name literally appears in bodyText
      if (name.length > 0 && step.bodyText.includes(name)) {
        proposals.push({ name, kind, sourceLine });
      }
    }
  }

  return proposals;
}

/**
 * Line numbers (1-based, in the document) of lines in the step that start with
 * "Required:" (after optional spaces or tabs) outside a fence and are not a valid
 * declaration. Such a line proposes nothing, so the review screen names it instead of
 * letting a typing mistake hide a real requirement (US-W2.2). Pure: reads only the step.
 */
export function findMalformedRequiredLines(step: ParsedStep): number[] {
  const lines = step.bodyText.split("\n");
  const fenced = fencedLineFlags(lines);
  const found: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i] === true) continue;
    const line = lines[i] ?? "";
    if (!REQUIRED_START_RE.test(line)) continue;
    const match = REQUIRED_PREFIX_RE.exec(line);
    const items = match === null ? null : parseDeclaration(match[1] ?? "");
    if (items === null) found.push(step.sourceLines.startLine + i);
  }
  return found;
}

/**
 * Line numbers (1-based, in the document) of lines outside a fence where Required:
 * comes after a list marker or a quote marker at the start of the line. They are not
 * read as declarations, so the review screen names them instead of staying silent
 * (S8). Pure: reads only the step.
 */
export function findMarkedRequiredLines(step: ParsedStep): number[] {
  const lines = step.bodyText.split("\n");
  const fenced = fencedLineFlags(lines);
  const found: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i] === true) continue;
    if (MARKED_REQUIRED_RE.test(lines[i] ?? "")) found.push(step.sourceLines.startLine + i);
  }
  return found;
}
