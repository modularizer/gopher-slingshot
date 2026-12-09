/** The final standings header leaves hit space for Home and can wrap on narrow screens. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const headerCss = readFileSync(new URL("./compactMatchResults.css", import.meta.url), "utf8");
const homeCss = readFileSync(new URL("./homeButton.css", import.meta.url), "utf8");

describe("final standings controls", () => {
  it("reserves the same width the fixed Home control uses", () => {
    expect(homeCss).toMatch(/\.home-button\s*\{[^}]*width:\s*var\(--floating-home-size\)/);
    expect(headerCss).toMatch(
      /\.compact-match-heading\s*\{[^}]*padding-right:\s*calc\(\s*var\(--floating-home-size/,
    );
  });

  it("accounts for Home's safe-area offset beyond the page gutter", () => {
    expect(homeCss).toMatch(/--floating-home-right:\s*max\([^;]*env\(safe-area-inset-right\)/);
    expect(homeCss).toMatch(/right:\s*var\(--floating-home-right\)/);
    expect(headerCss).toContain(
      "var(--floating-home-right, 0.6rem) - var(--final-page-right-gutter)",
    );
    expect(headerCss).toContain("--final-page-right-gutter: max(12px, env(safe-area-inset-right))");
  });

  it("lets the header wrap when Home and the details action cannot fit on one row", () => {
    expect(headerCss).toMatch(/\.compact-match-heading\s*\{[^}]*flex-wrap:\s*wrap/);
  });
});
