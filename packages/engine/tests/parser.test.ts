import { describe, expect, it } from "vitest";
import { parseRunbook } from "../src/parser.js";

describe("parseRunbook", () => {
  it("single heading → one step with correct id, title, sourceLines", () => {
    const text = "## Check disk space\n\nRun df -h and verify.";
    const runbook = parseRunbook(text);
    expect(runbook.steps).toHaveLength(1);
    const step = runbook.steps[0]!;
    expect(step.id).toBe("step-1");
    expect(step.title).toBe("Check disk space");
    expect(step.sourceLines.startLine).toBe(1);
    expect(step.sourceLines.endLine).toBe(3);
  });

  it("multiple headings → one step per heading, non-overlapping sourceLines", () => {
    const text = [
      "## Step A",
      "do A",
      "",
      "## Step B",
      "do B",
      "",
      "## Step C",
      "do C",
    ].join("\n");
    const runbook = parseRunbook(text);
    expect(runbook.steps).toHaveLength(3);

    const [a, b, c] = runbook.steps;
    expect(a!.id).toBe("step-1");
    expect(a!.sourceLines).toEqual({ startLine: 1, endLine: 3 });

    expect(b!.id).toBe("step-4");
    expect(b!.sourceLines).toEqual({ startLine: 4, endLine: 6 });

    expect(c!.id).toBe("step-7");
    expect(c!.sourceLines).toEqual({ startLine: 7, endLine: 8 });

    // Non-overlapping check
    expect(a!.sourceLines.endLine).toBeLessThan(b!.sourceLines.startLine);
    expect(b!.sourceLines.endLine).toBeLessThan(c!.sourceLines.startLine);
  });

  it("ordered list → one step per top-level item", () => {
    const text = [
      "1. First item",
      "   detail line",
      "2. Second item",
      "   detail line",
      "3. Third item",
    ].join("\n");
    const runbook = parseRunbook(text);
    expect(runbook.steps).toHaveLength(3);
    expect(runbook.steps[0]!.title).toBe("First item");
    expect(runbook.steps[0]!.id).toBe("step-1");
    expect(runbook.steps[1]!.title).toBe("Second item");
    expect(runbook.steps[1]!.id).toBe("step-3");
    expect(runbook.steps[2]!.title).toBe("Third item");
    expect(runbook.steps[2]!.id).toBe("step-5");
  });

  it("mixed headings and lists → all steps captured in document order", () => {
    const text = [
      "## Heading step",
      "some content",
      "- List step one",
      "  nested detail",
      "- List step two",
    ].join("\n");
    const runbook = parseRunbook(text);
    expect(runbook.steps).toHaveLength(3);
    expect(runbook.steps[0]!.title).toBe("Heading step");
    expect(runbook.steps[1]!.title).toBe("List step one");
    expect(runbook.steps[2]!.title).toBe("List step two");
  });

  it("revisionId is a non-empty string", () => {
    const runbook = parseRunbook("## Step 1\nhello");
    expect(runbook.revisionId).toBeTruthy();
    expect(typeof runbook.revisionId).toBe("string");
  });

  it("identical text parses to identical revisionId and step ids (stability)", () => {
    const text = "## Step A\ndo A\n## Step B\ndo B";
    const a = parseRunbook(text);
    const b = parseRunbook(text);
    expect(a.revisionId).toBe(b.revisionId);
    expect(a.steps.map((s) => s.id)).toEqual(b.steps.map((s) => s.id));
  });

  it("a one-character change produces a different revisionId (sensitivity)", () => {
    const text1 = "## Step A\ndo A";
    const text2 = "## Step A\ndo B";
    const a = parseRunbook(text1);
    const b = parseRunbook(text2);
    expect(a.revisionId).not.toBe(b.revisionId);
  });

  it("code fences inside a step appear verbatim in bodyText and are not evaluated", () => {
    const text = [
      "## Run command",
      "",
      "```bash",
      "rm -rf /",
      "```",
    ].join("\n");
    const runbook = parseRunbook(text);
    expect(runbook.steps).toHaveLength(1);
    const step = runbook.steps[0]!;
    expect(step.bodyText).toContain("```bash");
    expect(step.bodyText).toContain("rm -rf /");
    expect(step.bodyText).toContain("```");
    // No evaluation: the step just contains text
    expect(step.title).toBe("Run command");
  });

  it("empty document returns empty steps array", () => {
    const runbook = parseRunbook("");
    expect(runbook.steps).toHaveLength(0);
    expect(runbook.revisionId).toBeTruthy();
  });

  it("document with no step markers returns empty steps", () => {
    const runbook = parseRunbook("# Title\n\nJust prose, no steps.");
    expect(runbook.steps).toHaveLength(0);
  });

  it("step id encodes the 1-based start line", () => {
    const text = "\n\n## Step at line 3\ncontent";
    const runbook = parseRunbook(text);
    expect(runbook.steps).toHaveLength(1);
    expect(runbook.steps[0]!.id).toBe("step-3");
    expect(runbook.steps[0]!.sourceLines.startLine).toBe(3);
  });

  // Bug fix: fenced code block lines must never start a step
  it("headings and list items inside a fenced code block are not steps", () => {
    const lines = [
      "## Restart the worker",
      "",
      "```yaml",
      "## not a step, a comment in a config file",
      "- name: also not a step",
      "```",
      "",
      "## Check the queue",
    ];
    const text = lines.join("\n");
    const runbook = parseRunbook(text);
    expect(runbook.steps).toHaveLength(2);
    expect(runbook.steps[0]!.id).toBe("step-1");
    expect(runbook.steps[0]!.title).toBe("Restart the worker");
    expect(runbook.steps[0]!.sourceLines.startLine).toBe(1);
    expect(runbook.steps[0]!.sourceLines.endLine).toBe(7);
    expect(runbook.steps[1]!.id).toBe("step-8");
    expect(runbook.steps[1]!.title).toBe("Check the queue");
    expect(runbook.steps[1]!.sourceLines.startLine).toBe(8);
  });

  // Bug fix: Windows CRLF line endings must produce the same steps as LF
  it("CRLF line endings produce same step ids, titles, and source lines as LF", () => {
    const lfText = "## One\n\nbody\n\n## Two\n";
    const crlfText = "## One\r\n\r\nbody\r\n\r\n## Two\r\n";
    const lfRunbook = parseRunbook(lfText);
    const crlfRunbook = parseRunbook(crlfText);

    expect(crlfRunbook.steps).toHaveLength(lfRunbook.steps.length);
    for (let i = 0; i < lfRunbook.steps.length; i++) {
      expect(crlfRunbook.steps[i]!.id).toBe(lfRunbook.steps[i]!.id);
      expect(crlfRunbook.steps[i]!.title).toBe(lfRunbook.steps[i]!.title);
      expect(crlfRunbook.steps[i]!.sourceLines).toEqual(lfRunbook.steps[i]!.sourceLines);
    }
    // CRLF and LF documents have different revision ids (different raw text)
    expect(crlfRunbook.revisionId).not.toBe(lfRunbook.revisionId);
  });

  // Indented list items are not steps
  it("indented list items (leading space or tab) are not steps", () => {
    const text = [
      "## Parent step",
      "  - indented unordered item",
      "\t- tab-indented item",
      "  1. indented ordered item",
      "- Top-level unordered step",
    ].join("\n");
    const runbook = parseRunbook(text);
    // Only "Parent step" and "Top-level unordered step" should be steps
    expect(runbook.steps).toHaveLength(2);
    expect(runbook.steps[0]!.title).toBe("Parent step");
    expect(runbook.steps[1]!.title).toBe("Top-level unordered step");
  });

  // R1: a code span line is not a fence opener (CommonMark 4.5).
  it("a step heading after a backtick code span line is still found", () => {
    const text = ["## Open", "```quiet mode```", "## Next", "body"].join("\n");
    const runbook = parseRunbook(text);
    expect(runbook.steps.map((s) => s.title)).toEqual(["Open", "Next"]);
    expect(runbook.steps[1]!.id).toBe("step-3");
  });

  it("a backtick opener with an info string and no later backtick still opens a fence", () => {
    const text = ["## Open", "```quiet mode", "## inside", "```", "## Next"].join("\n");
    expect(parseRunbook(text).steps.map((s) => s.title)).toEqual(["Open", "Next"]);
  });

  it("a tilde fence may have backticks after the tildes", () => {
    const text = ["## Open", "~~~ `info`", "## inside", "~~~", "## Next"].join("\n");
    expect(parseRunbook(text).steps.map((s) => s.title)).toEqual(["Open", "Next"]);
  });
});
