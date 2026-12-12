/** Relay scheduling and validation tests; the browser harness exercises the real data channels. */
import { expect, it, vi } from "vitest";
import { attachLeaderboardRtchat, type LeaderboardTreePlacement } from "./leaderboardRtchat";
import { leaderboardRank, summarizeShard, type LeaderboardSummary } from "./globalLeaderboard";
import type { RtchatClient } from "./rtchatPort";

const config = {
  matchId: "shared-game",
  playerCount: 4,
  shardSize: 2,
  maxScore: 100,
  bucketWidth: 10,
};
type Receive = (packet: unknown, sender: unknown) => void;
function network() {
  const callbacks = new Map<string, Receive>();
  const send = vi.fn((from: string, to: string, wire: string) => callbacks.get(to)?.(wire, from));
  function install(name: string, placement: LeaderboardTreePlacement, ids: string[]) {
    const client: RtchatClient = {
      on: (_event, callback) => callbacks.set(name, callback),
      off: () => callbacks.delete(name),
      sendOverRTC: (_event, wire, to) => send(name, to, wire),
    };
    const results: LeaderboardSummary[] = [];
    const onConflict = vi.fn();
    const board = attachLeaderboardRtchat({
      config,
      client,
      placement,
      peers: new Set(ids),
      onSnapshot: (next) => results.push(next),
      onConflict,
    });
    return { board, results, onConflict };
  }
  return { install, send };
}

it("batches upward and downward, stays provisional if a child is missing, then repairs", () => {
  vi.useFakeTimers();
  const { install, send } = network();
  const root = install("root", { firstShard: 0, span: 2, left: "L", right: "R" }, ["L", "R"]);
  const l = install("L", { firstShard: 0, span: 1, parent: "root" }, ["root"]);
  const r = install("R", { firstShard: 1, span: 1, parent: "root" }, ["root"]);
  try {
    l.board.publishLocal(summarizeShard(config, 0, [{ seat: 0, score: 42 }]));
    l.board.publishLocal(
      summarizeShard(
        config,
        0,
        [
          { seat: 0, score: 42 },
          { seat: 1, score: 90 },
        ],
        true,
      ),
    );
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(root.results.at(-1)).toMatchObject({ resolved: 2, final: false });
    expect(r.results.at(-1)).toMatchObject({ resolved: 2, final: false });
    expect(send.mock.calls.filter(([from]) => from === "L")).toHaveLength(1);
    r.board.publishLocal(
      summarizeShard(
        config,
        1,
        [
          { seat: 2, score: 72 },
          { seat: 3, score: null },
        ],
        true,
      ),
    );
    vi.advanceTimersByTime(300);
    const final = root.results.at(-1);
    if (!final) throw new Error("No final board");
    expect(final).toMatchObject({ resolved: 4, scored: 3, final: true });
    expect(leaderboardRank(config, final, 90, 1)).toEqual({ best: 1, worst: 1, estimate: 1 });
    expect(l.results.at(-1)).toEqual(final);
    r.board.refresh("root");
    expect(root.results).toHaveLength(2);
    const altered = summarizeShard(
      config,
      1,
      [
        { seat: 2, score: 99 },
        { seat: 3, score: null },
      ],
      true,
    );
    send(
      "unknown",
      "root",
      "gopher-board-v1:" + JSON.stringify({ kind: "aggregate", summary: altered }),
    );
    expect(root.onConflict).not.toHaveBeenCalled();
    send("R", "root", "gopher-board-v1:" + JSON.stringify({ kind: "aggregate", summary: altered }));
    expect(root.onConflict).toHaveBeenCalledWith("R");
    expect(root.results.at(-1)).toEqual(final);
  } finally {
    root.board.close();
    l.board.close();
    r.board.close();
    vi.useRealTimers();
  }
});

it("rejects placements that exceed the total available RTC peer budget", () => {
  const { install } = network();
  expect(() =>
    install("root", { firstShard: 0, span: 2, left: "L", right: "R" }, [
      "L",
      "R",
      ...Array.from({ length: 9 }, (_, i) => String(i)),
    ]),
  ).toThrow(/peer budget/);
});
