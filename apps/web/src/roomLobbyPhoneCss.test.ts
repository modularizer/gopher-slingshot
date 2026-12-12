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

  it("lets the stage give up space without hiding overflow on the page", () => {
    const [stage] = declarationsFor(".room-lobby-landing .wardrobe-inline .wardrobe-view");
    expect(stage).toMatch(/flex:\s*1 0 7rem/);
    const main = declarationsFor('main:has(> [data-game-phase="lobby"] .room-lobby-landing)');
    expect(main.some((body) => /100dvh/.test(body))).toBe(true);
    for (const body of main) expect(body).not.toMatch(/overflow[^;]*:\s*hidden/);
  });

  it("confines scrolling for the full roster to its own list", () => {
    const [members] = declarationsFor(".room-lobby-members");
    expect(members).toMatch(/overflow-y:\s*auto/);
    expect(members).toMatch(/overscroll-behavior:\s*contain/);
  });
});
