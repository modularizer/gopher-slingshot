/**
 * Room sync with no host. Every browser keeps the same ordered log of events, shares it with the
 * others, and rebuilds the room from it, so any player can start, configure or leave at any time.
 */
import { maskPublicMatchCode, publicRoomCourseOrigin } from "./publicLaunchPrivacy";
import { aimScoringRule } from "@gopher/engine";
import type { SabotageCommand } from "./roomSabotage";
import { lobbyAutomation, lobbyStartDeadline } from "./roomLobbyAutomation";
import { roomGameSeed } from "./roomGameSeed";
import { newCode, PeerRoom, senderMatches, type DiscoverySignal, type RoomMessage } from "./peer";
import { maxEventsPerMessage } from "./roomEventWire";
import { courtHoldExpired } from "./roomAppeals";
import { canSkipPodium } from "./roomReview";
import { foldRoom, mergeEvents, nextEvent, type RoomEvent, type RoomEventBody } from "./roomLog";
import { loadRoomLog, saveRoomLog } from "./roomLogStore";
import { settingsEvents } from "./roomSettingsEvents";
import { publicRoom, validSubmission, type RoomState, type RoundScore } from "./room";
import type { ScoreMeshRoom } from "./scoreMeshRoom";
import { isScoreMeshRoom } from "./scoreMeshTopology";
import { RoomDiscovery } from "./roomDiscovery";
import { RoomClockSync } from "./roomClockSync";
import { RoomMigrationChannel } from "./roomMigrationChannel";
import { projectRoomAimClock } from "./roomTriviaReplay";
import { readingBlocksLocalShot } from "./triviaIntroState";
import {
  helloBody,
  needsCapabilityRefresh,
  sameShotRound,
  type RoomConnectOptions,
} from "./roomConnectOptions";
const pulseMs = 650;
/** Share what we hold every few pulses, so a missed message is repaired within seconds. */
const digestEveryPulses = 3;
/** A due timer event is re-sent this often until the room has moved on. */
const dueRetryMs = 2000;
/** Spacing between players who might each report the same expired timer. */
const staggerMs = 400;
const eventId = (event: RoomEvent): string => `${event.peer}:${event.seq.toString()}`;
export type { RoomConnectOptions } from "./roomConnectOptions";
export class RoomConnection {
  private transport: PeerRoom | ScoreMeshRoom | undefined;
  private log: RoomEvent[];
  private room: RoomState | undefined;
  private closed = false;
  private parked = false;
  readonly migration: RoomMigrationChannel;
  private readonly discovery: RoomDiscovery;
  private transportAttempt = 0;
  private pulses = 0;
  private helloSent = false;
  private initializingRoom = false;
  private readonly historyFrontier = new Map<string, number>();
  private readonly clocks = new RoomClockSync();
  private readonly sentAt = new Map<string, number>();
  private readonly startedAt = Date.now();
  private readonly pulse = window.setInterval(this.tick.bind(this), pulseMs);
  private name: string;
  constructor(private readonly options: RoomConnectOptions) {
    this.migration = new RoomMigrationChannel(
      options.id,
      () => this.room,
      (frame) => {
        this.transport?.send({ kind: "migration", frame });
      },
    );
    this.discovery = new RoomDiscovery(options.onStatus);
    this.name = options.name;
    this.log = loadRoomLog(options.code, options.id);
    this.refresh();
    this.tick();
    if (!options.solo) void this.connect();
  }
  private async connect(): Promise<void> {
    const attempt = ++this.transportAttempt;
    const current = () => !this.closed && attempt === this.transportAttempt;
    try {
      const transport = isScoreMeshRoom(this.options.code)
        ? (await import("./scoreMeshRoom")).ScoreMeshRoom
        : PeerRoom;
      const peer = await transport.connect(
        this.options.code,
        this.options.id,
        (message, sender) => {
          if (current()) this.receive(message, sender);
        },
        (event, sender) => {
          if (current()) this.presence(event, sender);
        },
        () => this.room,
        this.options.packBus,
      );
      if (!current()) peer.close();
      else {
        this.transport = peer;
        this.sendDigest();
      }
    } catch {
      if (current()) this.discovery.fail("broker");
    }
  }
  private presence(kind: DiscoverySignal, sender?: string): void {
    this.discovery.presence(kind, sender);
    if (kind === "online" && !this.room && !this.discovery.warning)
      this.options.onStatus("Finding this room…");
    if (kind === "online" || kind === "peer") this.sendDigest();
  }
  retryDiscovery(manual = true): void {
    if (this.options.solo || this.closed) return;
    if (manual) {
      this.discovery.resetBudget();
      this.discovery.begin();
    }
    this.options.onStatus("Trying the room connection again…", true);
    this.transportAttempt += 1;
    this.transport?.close();
    this.transport = undefined;
    void this.connect();
  }
  private refresh(): void {
    this.room = foldRoom(this.options.code, this.log);
    saveRoomLog(this.options.code, this.options.id, this.log);
    if (this.parked) return;
    if (!this.room) {
      if (this.options.watchOnly && !this.discovery.warning) {
        this.options.onStatus(
          "Waiting for a player to open this room. Spectators cannot start one.",
        );
      }
      return;
    }
    if (!this.joinHistoryReady()) return;
    if (!this.discovery.warning) this.options.onStatus("");
    if (!this.initializingRoom) this.options.onState(this.display(this.room));
  }
  private display(room: RoomState): RoomState {
    const shown = publicRoom(room);
    if (shown.phase === "aim")
      return projectRoomAimClock(shown, this.clocks.round(shown, this.log));
    return {
      ...shown,
      ...(shown.phase === "reveal" &&
        shown.revealAdvanceAt && {
          revealAdvanceAt: shown.revealAdvanceAt + this.clocks.review(this.log),
        }),
      ...this.clocks.court(shown),
    };
  }
  private say(body: RoomEventBody, at = Date.now()): void {
    if (
      body.kind !== "hello" &&
      !this.room?.players.some((player) => player.id === this.options.id)
    )
      return;
    const event = nextEvent(this.log, this.options.id, body, at);
    this.log = mergeEvents(this.log, [event]);
    this.refresh();
    this.transport?.send({ kind: "events", events: [event] });
  }
  private receive(message: RoomMessage, sender: string): void {
    if (this.closed) return;
    if (message.kind === "migration") {
      this.migration.receive(message.frame, sender);
      return;
    }
    if (message.kind === "digest") {
      this.receiveDigest(message.have, sender);
      return;
    }
    const known = new Set(this.log.map(eventId));
    const fresh = message.events.filter((event) => !known.has(eventId(event)));
    if (!fresh.length) return;
    const now = Date.now();
    for (const event of fresh)
      if (senderMatches(sender, event.peer)) this.clocks.observed(event, now);
    this.log = mergeEvents(this.log, fresh);
    this.refresh();
    if (this.transport && "sendTo" in this.transport)
      this.transport.send({ kind: "events", events: fresh }, sender);
  }
  private receiveDigest(have: Record<string, number>, sender: string): void {
    const wasReady = this.joinHistoryReady();
    for (const [peer, seq] of Object.entries(have))
      this.historyFrontier.set(peer, Math.max(this.historyFrontier.get(peer) ?? 0, seq));
    this.sendMissing(have, sender);
    if (!wasReady && this.joinHistoryReady()) this.refresh();
  }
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
  private sendMissing(have: Record<string, number>, sender: string): void {
    const missing = this.log.filter((event) => event.seq > (have[event.peer] ?? 0));
    for (let i = 0; i < missing.length; i += maxEventsPerMessage) {
      const message = {
        kind: "events",
        events: missing.slice(i, i + maxEventsPerMessage),
      } as const;
      if (this.transport && "sendTo" in this.transport) this.transport.sendTo(message, sender);
      else this.transport?.send(message);
    }
  }
  private due(key: string, ms: number): boolean {
    const now = Date.now();
    if (now - (this.sentAt.get(key) ?? 0) < ms) return false;
    this.sentAt.set(key, now);
    return true;
  }
  private tick(): void {
    if (this.closed || this.parked) return;
    this.pulses += 1;
    this.ensureJoined();
    if (this.pulses % digestEveryPulses === 0) this.sendDigest();
    this.automate();
    if (!this.options.solo && this.discovery.tick(!this.room || this.room.phase === "lobby"))
      this.retryDiscovery(false);
  }
  private refreshScoringCapability(): void {
    if (this.room?.phase === "lobby" && this.due("hello", 5000)) this.sayHello();
  }
  private joinHistoryReady(): boolean {
    if (!this.options.joinExisting || this.options.solo) return true;
    if (this.room?.players.some((player) => player.id === this.options.id)) return true;
    if (!this.room || ![...this.historyFrontier.values()].some((seq) => seq > 0)) return false;
    const local = this.digest();
    return [...this.historyFrontier].every(([peer, seq]) => (local[peer] ?? 0) >= seq);
  }
  private ensureJoined(): void {
    if (!this.joinHistoryReady()) return;
    const me = this.room?.players.find((player) => player.id === this.options.id);
    if (me) {
      this.helloSent = true;
      if (needsCapabilityRefresh(me)) this.refreshScoringCapability();
      return;
    }
    if (this.options.mayJoin?.(this.room) === false) return;
    if ((this.room || !this.helloSent) && this.due("hello", 5000)) {
      this.helloSent = true;
      this.sayHello();
    }
  }
  private sayHello(): void {
    const initialize = !this.room && Boolean(this.options.initialRoom);
    this.initializingRoom = initialize;
    this.say(helloBody(this.options, this.name, this.room));
    if (initialize) this.finishInitialRoom();
  }
  private finishInitialRoom(): void {
    const created = this.room;
    if (created && this.options.initialRoom) this.settings(this.options.initialRoom(created));
    this.initializingRoom = false;
    if (this.room) this.options.onState(this.display(this.room));
  }
  private stagger(room: RoomState): number {
    const ids = room.players.filter((player) => !player.spectator).map((player) => player.id);
    const rank = ids.sort().indexOf(this.options.id);
    return (rank < 0 ? ids.length : Math.min(rank, 6)) * staggerMs;
  }
  private automate(): void {
    const room = this.room;
    if (!room?.players.some((player) => player.id === this.options.id)) return;
    if (courtHoldExpired(room, Date.now()) && this.due("court-expiry", dueRetryMs)) {
      this.review(room.round, room.replayGate?.ready.includes(this.options.id) ?? false);
      return;
    }
    if (room.phase === "aim") this.reportDeadline(room, room.turnEndsAt, "expire");
    else if (room.phase === "reveal") this.automateReveal(room);
    else if (room.phase === "lobby") this.lobbyRules(room);
  }
  private automateReveal(room: RoomState): void {
    if (canSkipPodium(room)) this.advance(room.round, Date.now());
    else this.reportDeadline(room, room.revealAdvanceAt, "advance");
  }
  private reportDeadline(
    room: RoomState,
    deadline: number | null | undefined,
    kind: "expire" | "advance",
  ): void {
    if (deadline == null) return;
    const offset =
      kind === "expire" ? this.clocks.round(room, this.log) : this.clocks.review(this.log);
    const now = Date.now() - offset;
    if (now < deadline + this.stagger(room)) return;
    if (this.due(`${kind}:${room.round.toString()}`, dueRetryMs)) {
      if (kind === "advance") this.advance(room.round, now);
      else this.say({ kind, round: room.round }, now);
    }
  }
  private advance(round: number, reviewsNow: number): void {
    this.say({ kind: "advance", round, sharedAim: true, aimAt: Date.now() }, reviewsNow);
  }
  lobbyStartDeadline(state: RoomState): number | undefined {
    return lobbyStartDeadline(state, this.options.launch, this.startedAt);
  }
  private lobbyRules(room: RoomState): void {
    const next = lobbyAutomation(room, this.options.launch, Date.now() - this.startedAt, () =>
      maskPublicMatchCode(newCode()),
    );
    if (next === room || !this.due("lobby", 3000)) return;
    if (next.handoff && !room.handoff) this.say({ kind: "handoff", code: next.handoff.code });
    else if (next.phase !== room.phase && next.matchSeed !== undefined)
      this.say({
        kind: "start",
        seed: next.matchSeed,
        scoringRule: aimScoringRule,
        routeScoring: true,
        landingScoring: true,
        longRouteScoring: true,
        sharedAim: true,
      });
  }
  send(body: RoomEventBody): void {
    const room = this.room;
    if (body.kind === "early" && room?.aimClock)
      this.say({ ...body, roundAt: Date.now() - this.clocks.round(room, this.log) });
    else this.say(body);
  }
  sendSabotage(command: SabotageCommand): void {
    this.send({ kind: "ready", ready: false, gagInvite: command });
  }
  submitLocalShot(shot: RoundScore, expected: RoomState): number | undefined {
    const room = this.room;
    if (this.closed || !room || !sameShotRound(room, expected)) return;
    if (readingBlocksLocalShot(this.display(room), Date.now())) return;
    if (!validSubmission(room, this.options.id, shot.launch, expected.round)) return;
    const at = Date.now();
    const timing = room.aimClock ? { roundAt: at - this.clocks.round(room, this.log) } : {};
    this.say({ kind: "shot", round: expected.round, scored: shot, ...timing }, at);
    return this.room?.results.some((result) => result === shot) ? at : undefined;
  }
  /** Apply lobby settings as the settings screen now wants them. */
  settings(next: RoomState): void {
    if (!this.room) return;
    const originId = publicRoomCourseOrigin(this.room.code, next.originId);
    for (const body of settingsEvents(this.room, { ...next, originId })) this.say(body);
  }
  currentState(): RoomState | undefined {
    return this.room;
  }
  /** Start the match; in a public lobby, move everyone to a private room instead. */
  start(publicLobby: boolean, seed?: number): void {
    const room = this.room;
    if (room?.phase !== "lobby") return;
    this.say(
      publicLobby
        ? { kind: "handoff", code: maskPublicMatchCode(newCode()) }
        : {
            kind: "start",
            seed: roomGameSeed(room, seed),
            scoringRule: aimScoringRule,
            routeScoring: true,
            landingScoring: true,
            longRouteScoring: true,
            sharedAim: true,
          },
    );
  }
  review(round: number, ready = true): void {
    this.say({ kind: "review", round, ready });
  }
  replayTrivia(round: number, replay: number): void {
    if (this.room) {
      this.say(
        { kind: "trivia-replay", round, replay },
        Date.now() - this.clocks.round(this.room, this.log),
      );
    }
  }
  nextRound(round: number): void {
    const room = this.room;
    if (
      room?.phase !== "reveal" ||
      room.round !== round ||
      !room.players.some((p) => p.id === this.options.id && !p.spectator)
    )
      return;
    this.say({ kind: "review", round, ready: true, skip: true });
    this.automate();
  }
  rename(next: string): void {
    this.name = next;
    this.say({ kind: "rename", name: next });
  }
  parkForMigration(): void {
    this.parked = true;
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
