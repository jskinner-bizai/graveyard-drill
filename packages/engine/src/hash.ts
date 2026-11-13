// hash.ts — deterministic revision id hashing utility.
// No imports needed: globalThis.crypto is available in Node 22 and modern browsers.

/**
 * Compute a revision id from the given text using SHA-256.
 * Returns the first 16 bytes as lowercase hex (32 hex characters).
 * Pure and deterministic: same text always produces the same id.
 */
export async function computeRevisionId(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await globalThis.crypto.subtle.digest("SHA-256", data);
  const hashArray = new Uint8Array(hashBuffer);
  // Take first 16 bytes → 32 hex chars
  return Array.from(hashArray.slice(0, 16))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Synchronous revision id using a djb2-style hash.
 * Used by the parser where async is not convenient.
 * Deterministic: same text always produces the same id.
 * Returns a 16-character lowercase hex string.
 */
export function computeRevisionIdSync(text: string): string {
  // Two independent djb2 accumulators to reduce collisions.
  // Both use 32-bit unsigned arithmetic via >>> 0.
  let h1 = 5381;
  let h2 = 52711;

  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = (((h1 << 5) + h1) ^ c) >>> 0;  // h1 = h1 * 33 XOR c
    h2 = (((h2 << 5) + h2) ^ (c * 1540483477)) >>> 0;
  }

  // Also mix in the string length so that "" vs "\0" differ.
  h1 = (h1 ^ text.length) >>> 0;
  h2 = (h2 ^ (text.length * 2654435761)) >>> 0;

  const toHex = (n: number): string => n.toString(16).padStart(8, "0");
  return toHex(h1) + toHex(h2);
}
