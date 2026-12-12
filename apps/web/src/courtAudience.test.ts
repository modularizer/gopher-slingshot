/** Visitors finish the hearing they were watching before moving to another case. */
import { describe, expect, it, vi } from "vitest";
import { watchedCase } from "./courtAudience";
import { createRoom } from "./room";

const alice = {
  who: "alice",
  round: 0,
  filedAt: 40_000,
  ticket: "ticket-alice",
  shared: true,
} as const;
const bob = { who: "bob", round: 0, filedAt: 40_010, ticket: "ticket-bob", shared: true } as const;
const room = createRoom("COURT", "alice", "Alice");
const none = new Set<string>();

describe("court spectators", () => {
  it("keeps a verdict and reaction visible while another hearing is in progress", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(56_005);
    try {
      const state = {
        ...room,
        scoreAppealCases: [bob],
        courtRulings: [{ ...alice, decision: "denied" as const, ruledAt: 56_000 }],
      };
      expect(watchedCase(state, none, "viewer", alice.ticket)).toMatchObject({
        item: alice,
        decision: "denied",
        dismissAt: 59_000,
      });
      now.mockReturnValue(59_100);
      expect(watchedCase(state, none, "viewer", alice.ticket)?.item).toBe(bob);
      expect(watchedCase(state, none, "bob", alice.ticket)).toBeUndefined();
    } finally {
      now.mockRestore();
    }
  });
});
