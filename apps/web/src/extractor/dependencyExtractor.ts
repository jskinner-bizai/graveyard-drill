// dependencyExtractor.ts: pure function to extract proposed dependencies from a step.
// Scans bodyText for Required: lines and backtick-quoted names with (resource|assumption).

import type { DependencyKind, ParsedStep } from "@graveyard-drill/engine";
import type { ProposedDependency } from "../session/types.js";
import { fencedLineFlags } from "../fences.js";

export type { ProposedDependency };

// Matches a full Required: line (case-insensitive).
const REQUIRED_LINE_RE = /^Required:\s+(.+)$/i;

// Matches each `name` (kind) token within the captured group.
const TOKEN_RE = /`([^`]+)`\s*\((resource|assumption)\)/g;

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
    const match = REQUIRED_LINE_RE.exec(line);
    if (match === null) {
      continue;
    }

    const captured = match[1] ?? "";
    // 1-based line in the document = step start line + offset within bodyText
    const sourceLine = step.sourceLines.startLine + i;

    TOKEN_RE.lastIndex = 0;
    let tokenMatch = TOKEN_RE.exec(captured);
    while (tokenMatch !== null) {
      const name = tokenMatch[1] ?? "";
      const rawKind = tokenMatch[2] ?? "";
      const kind: DependencyKind =
        rawKind === "resource" ? "resource" : "assumption";

      // Belt-and-suspenders: only emit if the name literally appears in bodyText
      if (name.length > 0 && step.bodyText.includes(name)) {
        proposals.push({ name, kind, sourceLine });
      }

      tokenMatch = TOKEN_RE.exec(captured);
    }
  }

  return proposals;
}
