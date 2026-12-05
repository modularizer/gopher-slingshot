/** First visits open the guide; choosing a costume alone does not make a returning player. */
import { describe, expect, it } from "vitest";
import { markGuideComplete, needsFirstRunGuide } from "./guideProgress";

function local(initial: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem(key: string, value: string): void {
      entries.set(key, value);
    },
  };
}

describe("first-run tutorial", () => {
  it("opens for new players and ignores an unplayed costume preference", () => {
    expect(needsFirstRunGuide(local())).toBe(true);
    expect(needsFirstRunGuide(local({ "gopher-costume": "pilot" }))).toBe(true);
  });

  it("remembers the skip or completion even before a game", () => {
    const storage = local();
    markGuideComplete(storage);
    expect(needsFirstRunGuide(storage)).toBe(false);
  });

  it("does not interrupt someone who has already played", () => {
    expect(needsFirstRunGuide(local({ "gopher-played-costumes-v1": '["classic"]' }))).toBe(false);
    expect(needsFirstRunGuide(local({ "gopher-played-costumes-v1": "invalid" }))).toBe(true);
  });
});
