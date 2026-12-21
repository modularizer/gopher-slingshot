/** A room topic is stable per deployment, shared by production hosts, and differs from other origins. */
import { describe, expect, it } from "vitest";
import { roomTopic } from "./roomTopic";

describe("roomTopic", () => {
  it("is stable for one origin and code", async () => {
    expect(await roomTopic("ABCD", "https://a.example")).toBe(
      await roomTopic("ABCD", "https://a.example"),
    );
  });
  it("differs across origins and codes", async () => {
    const base = await roomTopic("ABCD", "https://a.example");
    expect(await roomTopic("ABCD", "https://b.example")).not.toBe(base);
    expect(await roomTopic("ABCE", "https://a.example")).not.toBe(base);
    expect(base).toMatch(/^gopher-room2-[a-f0-9]{12}-ABCD$/);
  });
  it("shares rooms between GitHub Pages and gopher.torinhalsted.com", async () => {
    expect(await roomTopic("ABCD", "https://gopher.torinhalsted.com")).toBe(
      await roomTopic("ABCD", "https://modularizer.github.io"),
    );
  });
});
