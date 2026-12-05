/** A room topic is stable per origin and code and differs across hosting origins. */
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
});
