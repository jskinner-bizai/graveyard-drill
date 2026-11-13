import { describe, expect, it } from "vitest";
import { computeRevisionId, computeRevisionIdSync } from "../src/hash.js";

describe("computeRevisionId (async SHA-256)", () => {
  it("returns a 32-character hex string", async () => {
    const id = await computeRevisionId("hello");
    expect(id).toMatch(/^[0-9a-f]{32}$/);
  });

  it("same text produces the same id", async () => {
    const text = "some runbook content\n## Step 1\ndo the thing";
    const a = await computeRevisionId(text);
    const b = await computeRevisionId(text);
    expect(a).toBe(b);
  });

  it("empty string produces a valid non-empty string", async () => {
    const id = await computeRevisionId("");
    expect(id.length).toBeGreaterThan(0);
    expect(id).toMatch(/^[0-9a-f]{32}$/);
  });

  it("different texts produce different ids for 20+ pairs", async () => {
    const pairs: Array<[string, string]> = [
      ["a", "b"],
      ["hello", "hello "],
      ["", "x"],
      ["abc", "ABC"],
      ["step 1", "step 2"],
      ["foo\nbar", "foo\nbaz"],
      ["x", "xx"],
      ["1", "2"],
      ["alpha", "beta"],
      ["run", "ran"],
      ["cat", "bat"],
      ["  ", " "],
      ["tab\there", "tab here"],
      ["UPPER", "upper"],
      ["日本語", "中文"],
      ["emoji😀", "emoji😁"],
      ["line\r\nending", "line\nending"],
      ["null\0char", "null char"],
      ["long" + "x".repeat(1000), "long" + "x".repeat(999) + "y"],
      ["trailing\n", "trailing"],
    ];

    for (const [t1, t2] of pairs) {
      const id1 = await computeRevisionId(t1);
      const id2 = await computeRevisionId(t2);
      expect(id1, `texts "${t1}" and "${t2}" should produce different ids`).not.toBe(id2);
    }
  });
});

describe("computeRevisionIdSync (djb2)", () => {
  it("returns a 16-character hex string", () => {
    const id = computeRevisionIdSync("hello");
    expect(id).toMatch(/^[0-9a-f]{16}$/);
  });

  it("same text produces the same id", () => {
    const text = "some runbook content\n## Step 1\ndo the thing";
    expect(computeRevisionIdSync(text)).toBe(computeRevisionIdSync(text));
  });

  it("empty string produces a valid non-empty string", () => {
    const id = computeRevisionIdSync("");
    expect(id.length).toBeGreaterThan(0);
  });

  it("different texts produce different ids for 20+ pairs", () => {
    const pairs: Array<[string, string]> = [
      ["a", "b"],
      ["hello", "hello "],
      ["", "x"],
      ["abc", "ABC"],
      ["step 1", "step 2"],
      ["foo\nbar", "foo\nbaz"],
      ["x", "xx"],
      ["1", "2"],
      ["alpha", "beta"],
      ["run", "ran"],
      ["cat", "bat"],
      ["  ", " "],
      ["tab\there", "tab here"],
      ["UPPER", "upper"],
      ["日本語", "中文"],
      ["emoji😀", "emoji😁"],
      ["line\r\nending", "line\nending"],
      ["null\0char", "null char"],
      ["long" + "x".repeat(1000), "long" + "x".repeat(999) + "y"],
      ["trailing\n", "trailing"],
    ];

    for (const [t1, t2] of pairs) {
      const id1 = computeRevisionIdSync(t1);
      const id2 = computeRevisionIdSync(t2);
      expect(id1, `texts "${t1}" and "${t2}" should produce different ids`).not.toBe(id2);
    }
  });
});
