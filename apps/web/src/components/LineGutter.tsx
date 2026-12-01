import "./LineGutter.css";
import type { SourceRange } from "@graveyard-drill/engine";
import { LINE_GUTTER_ARIA } from "../copy.js";

interface LineGutterProps {
  rawText: string;
  highlight: SourceRange | null;
  contextLines?: number;
}

function Row({ lineNum, line, highlighted }: { lineNum: number; line: string; highlighted: boolean }): JSX.Element {
  return (
    <div
      className={`line-gutter__row${highlighted ? " line-gutter__row--highlighted" : ""}`}
    >
      <span className="line-gutter__number">{String(lineNum)}</span>
      <span className="line-gutter__content">{line}</span>
    </div>
  );
}

export function LineGutter({ rawText, highlight, contextLines = 3 }: LineGutterProps): JSX.Element {
  const allLines = rawText.split("\n");
  const total = allLines.length;

  if (highlight === null) {
    return (
      <div className="line-gutter">
        {allLines.map((line, i) => (
          <Row key={i + 1} lineNum={i + 1} line={line} highlighted={false} />
        ))}
      </div>
    );
  }

  const startShow = Math.max(1, highlight.startLine - contextLines);
  const endShow = Math.min(total, highlight.endLine + contextLines);

  const beforeRows: Array<{ lineNum: number; line: string }> = [];
  const highlightRows: Array<{ lineNum: number; line: string }> = [];
  const afterRows: Array<{ lineNum: number; line: string }> = [];

  for (let lineNum = startShow; lineNum <= endShow; lineNum++) {
    const line = allLines[lineNum - 1] ?? "";
    if (lineNum < highlight.startLine) {
      beforeRows.push({ lineNum, line });
    } else if (lineNum <= highlight.endLine) {
      highlightRows.push({ lineNum, line });
    } else {
      afterRows.push({ lineNum, line });
    }
  }

  const label = LINE_GUTTER_ARIA(highlight.startLine, highlight.endLine);

  return (
    <div className="line-gutter">
      {beforeRows.map(({ lineNum, line }) => (
        <Row key={lineNum} lineNum={lineNum} line={line} highlighted={false} />
      ))}
      <mark aria-label={label} className="line-gutter__highlight-region">
        {highlightRows.map(({ lineNum, line }) => (
          <Row key={lineNum} lineNum={lineNum} line={line} highlighted={true} />
        ))}
      </mark>
      {afterRows.map(({ lineNum, line }) => (
        <Row key={lineNum} lineNum={lineNum} line={line} highlighted={false} />
      ))}
    </div>
  );
}
