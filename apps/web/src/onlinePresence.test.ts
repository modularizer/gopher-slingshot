/** Protocol checks for the anonymous dashboard-only online count. */
import { describe, expect, it } from "vitest";
import { PresencePeers, presenceId, presenceLifetime } from "./onlinePresence";

const first = "a".repeat(24);
const second = "b".repeat(24);

describe("online presence", () => {
  it("counts each identity once, refreshes its expiration, and forgets inactive sessions", () => {
    const peers = new PresencePeers();
    expect(peers.receive("q" + first, 0)).toBe(true);
    expect(peers.receive("h" + second, 0)).toBe(false);
    expect(peers.receive("h" + first, 1)).toBe(false);
    expect(peers.count(1)).toBe(2);
    expect(peers.count(presenceLifetime)).toBe(1);
    expect(peers.count(presenceLifetime + 1)).toBe(0);
  });

  it("ignores malformed and overlong broker messages", () => {
    const peers = new PresencePeers();
    for (const packet of ["q", "?" + first, "q" + first + "1", "q" + "z".repeat(24)]) {
      expect(peers.receive(packet, 0)).toBe(false);
      expect(peers.count(0)).toBe(0);
    }
  });

  it("shares a pseudonym across same-day tabs but not across days or browser profiles", () => {
    function storage(): Pick<Storage, "getItem" | "setItem"> {
      const values = new Map<string, string>();
      return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => {
          values.set(key, value);
        },
      };
    }
    const browser = storage();
    const id = presenceId(browser, 1);
    expect(presenceId(browser, 60_000)).toBe(id);
    expect(presenceId(storage(), 60_000)).not.toBe(id);
    expect(presenceId(browser, 86_400_000)).not.toBe(id);
  });
});
