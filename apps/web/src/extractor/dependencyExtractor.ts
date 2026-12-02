// dependencyExtractor.ts: pure function to extract proposed dependencies from a step.
// Reads Required: declaration lines. A declaration is the whole line: after Required:
// come one or more items, each a backtick quoted name followed by (resource) or
// (assumption), separated by commas, with nothing else on the line except spaces and one
// optional full stop at the end (US-W2.2). Prose that merely mentions an item is not a
// declaration and proposes nothing.

import type { DependencyKind, ParsedStep } from "@graveyard-drill/engine";
import type { ProposedDependency } from "../session/types.js";
import { fencedLineFlags } from "../fences.js";

export type { ProposedDependency };

// A line that starts with Required: (case-insensitive), at the left edge.
const REQUIRED_START_RE = /^Required:/i;

// The prefix of a declaration: Required: and at least one space or tab. The rest of the
// line is captured.
const REQUIRED_PREFIX_RE = /^Required:[ \t]+(.*)$/i;

// One item, matched at the scan position: `name` (resource) or `name` (assumption).
// Spaces or tabs may sit between the closing backtick and the bracket.
const ITEM_SOURCE = "`([^`]+)`[ \\t]*\\((resource|assumption)\\)";

interface Item {
  name: string;
  kind: DependencyKind;
}

/**
 * Read the text after "Required:" as a declaration. Returns the items in order, or null
 * when the text is not a valid declaration (anything else on the line, an empty item
 * list, a stray comma). Pure.
 */
function parseDeclaration(rest: string): Item[] | null {
  const itemRe = new RegExp(ITEM_SOURCE, "y");
  const items: Item[] = [];
  let pos = 0;
  for (;;) {
    itemRe.lastIndex = pos;
    const m = itemRe.exec(rest);
    if (m === null) return null;
    const rawKind = m[2] ?? "";
    items.push({ name: m[1] ?? "", kind: rawKind === "resource" ? "resource" : "assumption" });
    pos = itemRe.lastIndex;
    while (rest.charAt(pos) === " " || rest.charAt(pos) === "\t") pos++;
    if (pos >= rest.length) return items;
    if (rest.charAt(pos) === ".") {
      pos++;
      while (rest.charAt(pos) === " " || rest.charAt(pos) === "\t") pos++;
      return pos >= rest.length ? items : null;
    }
    if (rest.charAt(pos) !== ",") return null;
    pos++;
    while (rest.charAt(pos) === " " || rest.charAt(pos) === "\t") pos++;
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
 * "Required:" outside a fence and are not a valid declaration. Such a line proposes
 * nothing, so the review screen names it instead of letting a typing mistake hide a
 * real requirement (US-W2.2). Pure: reads only the step.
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
