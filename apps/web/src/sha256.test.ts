/** The plain SHA-256 fallback must match the standard vectors and Web Crypto exactly. */
import { describe, expect, it } from "vitest";
import { sha256 } from "./sha256";

const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const text = (value: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(value);

describe("sha256 fallback", () => {
  it("matches the standard test vectors", () => {
    expect(hex(sha256(text("")))).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(hex(sha256(text("abc")))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(hex(sha256(text("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")))).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    );
  });
  it("agrees with Web Crypto on origins and long inputs", async () => {
    for (const value of ["http://modu2:5199", "https://a.example", "x".repeat(1000)]) {
      const expected = new Uint8Array(await crypto.subtle.digest("SHA-256", text(value)));
      expect(hex(sha256(text(value)))).toBe(hex(expected));
    }
  });
});
