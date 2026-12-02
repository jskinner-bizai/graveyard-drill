// fences.ts: which lines of a document are part of a fenced code block.
// Same rule as the engine parser: a line with up to three leading spaces and then three
// or more backticks or tildes opens a fence. A backtick opener cannot have another
// backtick later on its line (CommonMark 4.5, the info string of a backtick fence cannot
// contain a backtick), so a code span line such as three backticks, text, three
// backticks opens nothing. A tilde opener may have backticks after the tildes. The fence
// closes on the next line made of that character, at least as many times, and nothing
// but spaces after it. An unclosed fence runs to the end of the document. Pure, no DOM.

/**
 * One flag per line. True for the opening line, every line inside, and the closing
 * line of a fence. Text inside a fence is code, so nothing in it is a heading or a
 * Required line.
 */
export function fencedLineFlags(lines: readonly string[]): boolean[] {
  const flags: boolean[] = [];
  let fenceChar: string | null = null;
  let fenceLength = 0;

  for (const line of lines) {
    if (fenceChar !== null) {
      flags.push(true);
      const closing = new RegExp(`^ {0,3}${fenceChar}{${String(fenceLength)},}\\s*$`);
      if (closing.test(line)) {
        fenceChar = null;
        fenceLength = 0;
      }
      continue;
    }
    const open = /^ {0,3}(?:(`{3,})[^`]*$|(~{3,}))/.exec(line);
    const fence = open?.[1] ?? open?.[2];
    if (fence !== undefined) {
      fenceChar = fence.charAt(0);
      fenceLength = fence.length;
      flags.push(true);
      continue;
    }
    flags.push(false);
  }

  return flags;
}
