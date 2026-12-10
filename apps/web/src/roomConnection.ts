/**
 * Room sync with no host. Every browser keeps the same ordered log of events, shares it with the
 * others, and rebuilds the room from it, so any player can start, configure or leave at any time.
 */
import { aimScoringRule } from "@gopher/engine";
import { lobbyAutomation } from "./roomLobbyAutomation";
import { randomizedCourseSeed } from "./roomCourseVariety";
import { newCode, PeerRoom, senderMatches, type RoomMessage } from "./peer";
import { maxEventsPerMessage } from "./roomEventWire";
import { dailySeed } from "./lobbyCourse";
import { canSkipPodium } from "./roomReview";
import { foldRoom, mergeEvents, nextEvent, type RoomEvent, type RoomEventBody } from "./roomLog";
import { loadRoomLog, saveRoomLog } from "./roomLogStore";
import { settingsEvents } from "./roomSettingsEvents";
import type { MatchLaunch } from "./matchLaunch";
import { publicRoom, validSubmission, type RoomState, type RoundScore } from "./room";

import { projectRoomAimClock } from "./roomTriviaReplay";
import { readingBlocksLocalShot } from "./triviaIntroState";

type RoomStatus = (message: string, retry?: boolean) => void;
const pulseMs = 650;
/** Share what we hold every few pulses, so a missed message is repaired within seconds. */
const digestEveryPulses = 3;
const retryMs = 15000;
/** A due timer event is re-sent this often until the room has moved on. */
const dueRetryMs = 2000;
/** Spacing between players who might each report the same expired timer. */
const staggerMs = 400;

export interface RoomConnectOptions {
  code: string;
  id: string;
  /** Set on the first load of a room a public lobby handed this player to. */
  launch?: MatchLaunch | undefined;
  watchOnly: boolean;
  /** Never open MQTT signalling or WebRTC: the room is this browser alone. */
  solo?: boolean | undefined;
  name: string;
  mayJoin?: (known: RoomState | undefined) => boolean;
  tutorialOpen?: () => boolean;
  onState: (state: RoomState) => void;
  onStatus: RoomStatus;
}

const randomSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
const eventId = (event: RoomEvent): string => `${event.peer}:${event.seq.toString()}`;

function sameShotRound(live: RoomState, expected: RoomState): boolean {
  return (
    live.code === expected.code &&
    live.hostId === expected.hostId &&
    live.matchSerial === expected.matchSerial &&
    live.matchSeed === expected.matchSeed &&
    live.triviaPlayback?.replay === expected.triviaPlayback?.replay
  );
}

export class RoomConnection {
  private transport?: PeerRoom;
  private log: RoomEvent[];
  private room: RoomState | undefined;
  private closed = false;
  private online = false;
  private failed = false;
  private pulses = 0;
  private helloSent = false;
  /** Per player: smallest (arrival time - their clock) seen, i.e. how far behind their clock runs. */
  private readonly skew = new Map<string, number>();
  private readonly sentAt = new Map<string, number>();
  private readonly startedAt = Date.now();
  private readonly pulse = window.setInterval(() => {
    this.tick();
  }, pulseMs);
  private name: string;

  constructor(private readonly options: RoomConnectOptions) {
    this.name = options.name;
    this.log = loadRoomLog(options.code, options.id);
    this.refresh();
    this.tick();
    if (!options.solo) void this.connect();
  }

  private async connect(): Promise<void> {
    try {
      const peer = await PeerRoom.connect(
        this.options.code,
        this.options.id,
        (message, sender) => {
          this.receive(message, sender);
        },
        (event) => {
          this.presence(event);
        },
      );
      if (this.closed) peer.close();
      else {
        this.transport = peer;
        this.sendDigest();
      }
    } catch {
      if (this.closed) return;
      this.failed = true;
      this.options.onStatus("Couldn’t connect to room discovery.", true);
    }
  }

  private presence(kind: "online" | "peer" | "lost"): void {
    if (this.closed) return;
    if (kind === "online") {
      this.online = true;
      if (!this.room) this.options.onStatus("Finding this room…");
    }
    if (kind !== "lost") this.sendDigest();
  }

  /** Rebuild the room from the log and tell the screen. */
  private refresh(): void {
    this.room = foldRoom(this.options.code, this.log);
    saveRoomLog(this.options.code, this.options.id, this.log);
    if (!this.room) {
      if (this.options.watchOnly) {
        this.options.onStatus(
          "Waiting for a player to open this room. Spectators cannot start one.",
        );
      }
      return;
    }
    if (!this.failed) this.options.onStatus("");
    this.options.onState(this.display(this.room));
  }

  /** Hide blind scores, and express deadlines on this device's clock. */
  private display(room: RoomState): RoomState {
    const shown = publicRoom(room);
    if (shown.phase === "aim")
      return projectRoomAimClock(shown, this.deadlineSkew(["start", "advance"]));
    if (shown.phase === "reveal" && shown.revealAdvanceAt) {
      return { ...shown, revealAdvanceAt: shown.revealAdvanceAt + this.deadlineSkew(["review"]) };
    }
    return shown;
  }

  /** How far this device's clock runs ahead of the clock of whoever set the latest deadline. */
  private deadlineSkew(kinds: readonly RoomEventBody["kind"][]): number {
    for (let i = this.log.length - 1; i >= 0; i--) {
      const event = this.log[i];
      if (event && kinds.includes(event.body.kind)) return this.skew.get(event.peer) ?? 0;
    }
    return 0;
  }

  /** The time as the deadline's author's clock reads it, which is what the room rules compare. */
  private authorClock(kinds: readonly RoomEventBody["kind"][]): number {
    return Date.now() - this.deadlineSkew(kinds);
  }

  private say(body: RoomEventBody, at = Date.now()): void {
    const event = nextEvent(this.log, this.options.id, body, at);
    this.log = mergeEvents(this.log, [event]);
    this.refresh();
    this.transport?.send({ kind: "events", events: [event] });
  }

  private receive(message: RoomMessage, sender: string): void {
    if (this.closed) return;
    if (message.kind === "digest") {
      this.sendMissing(message.have);
      return;
    }
    const known = new Set(this.log.map(eventId));
    const fresh = message.events.filter((event) => !known.has(eventId(event)));
    if (!fresh.length) return;
    const now = Date.now();
    for (const event of fresh) {
      // A replay is stamped in the round author's clock, not its sender's.
      if (event.body.kind === "trivia-replay" || !senderMatches(sender, event.peer)) continue;
      const seen = this.skew.get(event.peer);
      if (seen === undefined || now - event.at < seen) this.skew.set(event.peer, now - event.at);
    }
    this.log = mergeEvents(this.log, fresh);
    this.refresh();
  }

  /** The highest unbroken run of events we hold from each player. */
  private digest(): Record<string, number> {
    const have: Record<string, number> = {};
    for (const event of this.log) {
      if (event.seq === (have[event.peer] ?? 0) + 1) have[event.peer] = event.seq;
    }
    return have;
  }

  private sendDigest(): void {
    this.transport?.send({ kind: "digest", have: this.digest() });
  }

  private sendMissing(have: Record<string, number>): void {
    const missing = this.log.filter((event) => event.seq > (have[event.peer] ?? 0));
    for (let i = 0; i < missing.length; i += maxEventsPerMessage) {
      this.transport?.send({ kind: "events", events: missing.slice(i, i + maxEventsPerMessage) });
    }
  }

  /** True at most once per `ms` for a key, so repeated checks do not flood the room. */
  private due(key: string, ms: number): boolean {
    const now = Date.now();
    if (now - (this.sentAt.get(key) ?? 0) < ms) return false;
    this.sentAt.set(key, now);
    return true;
  }

  private tick(): void {
    if (this.closed) return;
    this.pulses += 1;
    this.ensureJoined();
    if (this.pulses % digestEveryPulses === 0) this.sendDigest();
    this.automate();
    if (
      !this.options.solo &&
      !this.online &&
      !this.failed &&
      Date.now() - this.startedAt > retryMs
    ) {
      this.options.onStatus("Room discovery is offline. Retry the connection.", true);
    }
  }

  /** A resumed older lobby can adopt the new rule between matches. */
  private refreshScoringCapability(): void {
    if (this.room?.phase === "lobby" && this.due("hello", 5000)) this.sayHello();
  }

  private ensureJoined(): void {
    const me = this.room?.players.find((player) => player.id === this.options.id);
    if (me) {
      this.helloSent = true;
      if (!me.supportsLongRouteScoring) this.refreshScoringCapability();
      return;
    }
    if (this.options.mayJoin?.(this.room) === false) return;
    // Spectators cannot open a room, so they say hello again once somebody has.
    if ((this.room || !this.helloSent) && this.due("hello", 5000)) {
      this.helloSent = true;
      this.sayHello();
    }
  }

  private sayHello(): void {
    const tutorial = this.room?.phase === "lobby" && this.options.tutorialOpen?.() === true;
    this.say({
      kind: "hello",
      name: this.name,
      spectator: this.options.watchOnly,
      aimScoring: true,
      routeScoring: true,
      landingScoring: true,
      longRouteScoring: true,
      ...(tutorial && { tutorial: true }),
    });
  }

  /** Players take turns being first to report an expired timer, so it is rarely sent twice. */
  private stagger(room: RoomState): number {
    const ids = room.players.filter((player) => !player.spectator).map((player) => player.id);
    const rank = ids.sort().indexOf(this.options.id);
    return (rank < 0 ? ids.length : Math.min(rank, 6)) * staggerMs;
  }

  /** Anyone may report that a deadline has passed; the rules ignore every report after the first. */
  private automate(): void {
    const room = this.room;
    if (!room?.players.some((player) => player.id === this.options.id)) return;
    if (room.phase === "aim")
      this.reportDeadline(room, room.turnEndsAt, ["start", "advance"], "expire");
    else if (room.phase === "reveal") {
      if (canSkipPodium(room)) this.say({ kind: "advance", round: room.round });
      else this.reportDeadline(room, room.revealAdvanceAt, ["review"], "advance");
    } else if (room.phase === "lobby") this.lobbyRules(room);
  }

  private reportDeadline(
    room: RoomState,
    deadline: number | null | undefined,
    setBy: readonly RoomEventBody["kind"][],
    kind: "expire" | "advance",
  ): void {
    if (deadline == null) return;
    const now = this.authorClock(setBy);
    if (now < deadline + this.stagger(room)) return;
    if (this.due(`${kind}:${room.round.toString()}`, dueRetryMs)) {
      this.say({ kind, round: room.round }, now);
    }
  }

  /** Full public lobbies hand off to a private room; a handed-off match starts when all arrive. */
  private lobbyRules(room: RoomState): void {
    const seed = randomSeed();
    const next = lobbyAutomation(
      room,
      this.options.launch,
      Date.now() - this.startedAt,
      newCode,
      seed,
      Math.random,
    );
    if (next === room || !this.due("lobby", 3000)) return;
    if (next.handoff && !room.handoff) this.say({ kind: "handoff", code: next.handoff.code });
    else if (next.phase !== room.phase)
      this.say({
        kind: "start",
        seed: next.matchSeed ?? seed,
        scoringRule: aimScoringRule,
        routeScoring: true,
        landingScoring: true,
        longRouteScoring: true,
      });
  }

  /** Send an event for this player: ready, costume, shot and so on. */
  send(body: RoomEventBody): void {
    this.say(body);
  }

  /** Reject a finished planner request if the live room has moved on while it ran. */
  submitLocalShot(shot: RoundScore, expected: RoomState): number | undefined {
    const room = this.room;
    if (this.closed || !room || !sameShotRound(room, expected)) return;
    if (readingBlocksLocalShot(this.display(room), Date.now())) return;
    if (!validSubmission(room, this.options.id, shot.launch, expected.round)) return;
    const at = Date.now();
    this.say({ kind: "shot", round: expected.round, scored: shot }, at);
    return this.room?.results.some((result) => result === shot) ? at : undefined;
  }

  /** Apply lobby settings as the settings screen now wants them. */
  settings(next: RoomState): void {
    if (!this.room) return;
    for (const body of settingsEvents(this.room, next)) this.say(body);
  }

  /** Start the match; in a public lobby, move everyone to a private room instead. */
  start(publicLobby: boolean, seed?: number, soloOriginId?: string): void {
    this.say(
      publicLobby
        ? { kind: "handoff", code: newCode() }
        : {
            kind: "start",
            seed:
              dailySeed(this.room?.dailyCourse) ??
              seed ??
              randomizedCourseSeed(
                this.room,
                randomSeed(),
                Math.random,
                this.options.solo ? soloOriginId : undefined,
              ),
            scoringRule: aimScoringRule,
            routeScoring: true,
            landingScoring: true,
            longRouteScoring: true,
          },
    );
  }

  review(round: number, ready = true): void {
    this.say({ kind: "review", round, ready });
  }

  replayTrivia(round: number, replay: number): void {
    this.say({ kind: "trivia-replay", round, replay }, this.authorClock(["start", "advance"]));
  }

  nextRound(round: number): void {
    this.say({ kind: "review", round, ready: true, skip: true });
    this.automate();
  }

  rename(next: string): void {
    this.name = next;
    this.say({ kind: "rename", name: next });
  }

  pageHidden(): void {
    if (this.room?.phase === "lobby") this.say({ kind: "depart" });
  }

  close(): void {
    this.closed = true;
    window.clearInterval(this.pulse);
    this.transport?.close();
  }
}
