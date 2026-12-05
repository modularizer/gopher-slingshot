/** Guards the phone lobby header: the room code must stay readable at phone width. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./roomLobby.css", import.meta.url), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

/** The declarations of every rule whose selector list contains `selector`. */
function declarationsFor(selector: string): string[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selectors]) => selectors?.split(",").some((part) => part.trim() === selector))
    .map(([, , body]) => body ?? "");
}

describe("phone lobby header", () => {
  it("does not zero the font size of the heading that contains the room code button", () => {
    // Regression: `font-size: 0` on `.room-invite h2` hid the label but also made the inherited
    // room code button text invisible on phones.
    const rules = declarationsFor(".room-invite h2");
    expect(rules.length).toBeGreaterThan(0);
    for (const body of rules) expect(body).not.toMatch(/font-size:\s*0(px|rem|em)?\s*;/);
  });

  it("hides only the 'Room' label, leaving it available to assistive tech", () => {
    const [label] = declarationsFor(".room-invite-label");
    expect(label).toMatch(/clip-path/);
    expect(label).not.toMatch(/display:\s*none/);
  });

  it("hides the Home button while the lobby is showing", () => {
    expect(css).toMatch(
      /body:has\(\.room-lobby-landing, \.room-connecting\) \.home-button\s*\{[^}]*display:\s*none/,
    );
  });

  it("hides the redundant Players heading visually without removing it", () => {
    // The selector has a base rule and a phone-width rule; it is the phone one that hides it.
    const rules = declarationsFor(".room-lobby-roster > h3");
    expect(rules.some((body) => /clip-path/.test(body))).toBe(true);
    for (const body of rules) expect(body).not.toMatch(/display:\s*none/);
  });
});
