/** Local match summaries, separate from private shot measurements and the peer rating grid. */
import type { ArchivedShot } from "../matchHistory";
import { readShotRows } from "./historyDb";
import { isRecord } from "../sessionSnapshot";
import type { RoomState } from "../room";
import { gameOf, gameName } from "../games";
import { keepSavedReveal, sameFinalMatchScores } from "../finalMatchScores";

type MatchPhase = "reveal" | "complete";

export interface SavedMatch {
  key: string;
  at: number;
  localId: string;
  state: RoomState & { phase: MatchPhase };
  shots: ArchivedShot[];
  /** IDs with a recorded shot, including shots withheld from storage for privacy. */
  participantIds?: string[];
}

export interface JournalRound {
  round: number;
  at: number;
  from: string;
  to: string;
  score: number;
}

export interface JournalMatch {
  key: string;
  at: number;
  mode: string;
  rounds: JournalRound[];
}

export type MatchEntry = { saved: SavedMatch } | { journal: JournalMatch };

const dbName = "gopher-local-matches";
const store = "matches";
let db: Promise<IDBDatabase | undefined> | undefined;
const session = new Map<string, SavedMatch>();
let completedRevision = 0;
export const completedMatchRevision = () => completedRevision;

function open(): Promise<IDBDatabase | undefined> {
  if (typeof indexedDB === "undefined") return Promise.resolve(undefined);
  db ??= new Promise((resolve) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(store, { keyPath: "key" });
    };
    request.onerror = request.onblocked = () => {
      resolve(undefined);
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        db = undefined;
      };
      resolve(request.result);
    };
  });
  return db;
}

export function savedMatchKey(state: RoomState): string {
  return (
    state.matchId ??
    [state.code, state.hostId, String(state.matchSerial ?? ""), state.targetIds.join(",")].join(":")
  );
}

/** Keep known scores, names, and public trajectories; don't persist another player's GPS trail. */
function safeShot(shot: ArchivedShot, localId: string): ArchivedShot | undefined {
  if (shot.playerId !== undefined && shot.playerId !== localId && shot.originId.startsWith("geo:"))
    return undefined;
  const { launch } = shot;
  if (!launch) return shot;
  const { launcherId, azimuthDeg, elevationDeg, power } = launch;
  return { ...shot, launch: { launcherId, azimuthDeg, elevationDeg, power } };
}

function keepPrior(prior: SavedMatch | undefined, state: RoomState, phase: MatchPhase): boolean {
  if (!prior) return false;
  if (prior.state.phase === "complete")
    return phase === "reveal" || sameFinalMatchScores(prior.state, state);
  return phase === "reveal" && keepSavedReveal(prior.state, state);
}

function firstFinishTime(prior: SavedMatch | undefined, now: number): number {
  return prior?.state.phase === "complete" ? prior.at : now;
}

export function rememberMatch(
  state: RoomState,
  localId: string,
  allShots: readonly ArchivedShot[],
  now = Date.now(),
): void {
  const phase = state.phase;
  if (phase !== "reveal" && phase !== "complete") return;
  const key = savedMatchKey(state);
  const cached = session.get(key);
  if (keepPrior(cached, state, phase)) return;
  if (!allShots.some((shot) => (shot.playerId ?? localId) === localId && shot.launch)) return;
  const summary: SavedMatch = {
    key,
    at: firstFinishTime(cached, now),
    localId,
    state: {
      ...state,
      ...(state.roundOriginIds?.some((id) => id.startsWith("geo:")) && { roundOriginIds: [] }),
      phase,
      results: [],
      scoreAppealCases: undefined,
      courtRulings: undefined,
      courtOffer: undefined,
      players: state.players.map(
        ({ id, name, costumeId, ready, spectator, watchOnly, submitted, total }) => ({
          id,
          name,
          ...(costumeId && { costumeId }),
          ready,
          spectator,
          watchOnly,
          submitted,
          total,
        }),
      ),
    },
    shots: allShots.flatMap((shot) => safeShot(shot, localId) ?? []),
    participantIds: [
      ...new Set(
        allShots.filter(({ launch }) => launch).map(({ playerId }) => playerId ?? localId),
      ),
    ],
  };
  session.set(key, summary);
  if (summary.state.phase === "complete") completedRevision++;
  persistMatch(summary);
}

function persistMatch(summary: SavedMatch): void {
  const { key, state } = summary;
  void open()
    .then((connection) => {
      if (!connection) return;
      const target = connection.transaction(store, "readwrite").objectStore(store);
      const prior = target.get(key);
      prior.onsuccess = () => {
        const existing: unknown = prior.result;
        if (validSaved(existing) && keepPrior(existing, state, state.phase)) {
          if (session.get(key) === summary) session.set(key, existing);
          return;
        }
        const record =
          validSaved(existing) && existing.state.phase === "complete"
            ? { ...summary, at: existing.at }
            : summary;
        if (session.get(key) === summary) session.set(key, record);
        target.put(record);
      };
    })
    .catch(() => undefined);
}

function positiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function validTime(value: unknown): value is number {
  return positiveNumber(value) && value <= 8.64e15;
}
function validState(state: Record<string, unknown>): boolean {
  return (
    typeof state.modeId === "string" &&
    typeof state.originId === "string" &&
    (state.phase === "reveal" || state.phase === "complete") &&
    Array.isArray(state.players) &&
    Array.isArray(state.targetIds)
  );
}

function validSaved(value: unknown): value is SavedMatch {
  if (!isRecord(value) || !isRecord(value.state)) return false;
  return (
    typeof value.key === "string" &&
    validTime(value.at) &&
    typeof value.localId === "string" &&
    Array.isArray(value.shots) &&
    validState(value.state)
  );
}

async function savedMatches(): Promise<Map<string, SavedMatch>> {
  const connection = await open();
  const rows = new Map<string, SavedMatch>();
  if (connection)
    await new Promise<void>((resolve) => {
      const request = connection.transaction(store).objectStore(store).openCursor();
      request.onerror = () => {
        resolve();
      };
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        const value: unknown = cursor.value;
        if (validSaved(value)) rows.set(value.key, value);
        cursor.continue();
      };
    });
  for (const [key, value] of session) rows.set(key, value);
  return rows;
}

export async function loadSavedMatches(): Promise<SavedMatch[]> {
  return [...(await savedMatches()).values()];
}

export async function loadSavedMatch(key: string): Promise<SavedMatch | undefined> {
  const cached = session.get(key);
  if (cached) return cached;
  const connection = await open();
  if (!connection) return;
  return new Promise((resolve) => {
    const request = connection.transaction(store).objectStore(store).get(key);
    request.onerror = () => {
      resolve(undefined);
    };
    request.onsuccess = () => {
      const value: unknown = request.result;
      resolve(validSaved(value) ? value : undefined);
    };
  });
}

function placeLabel(value: unknown, fallback: string): string {
  return isRecord(value) && typeof value.name === "string" ? value.name : fallback;
}

function journalIdentity(game: Record<string, unknown>) {
  const room = typeof game.room === "string" ? game.room : "";
  const serial = positiveNumber(game.match) ? game.match : undefined;
  const key =
    typeof game.id === "string" && game.id
      ? game.id
      : room && serial !== undefined
        ? room + ":" + String(serial)
        : undefined;
  return { key, room, serial };
}

function journalEntry(
  value: unknown,
): { key: string; mode: string; shot: JournalRound; room: string; serial?: number } | undefined {
  if (!isRecord(value) || !isRecord(value.game) || !isRecord(value.scored)) return;
  const { game, at, scored } = value;
  if (!validTime(at) || !positiveNumber(scored.score) || !positiveNumber(game.round)) return;
  const { key, room, serial } = journalIdentity(game);
  if (!key) return;
  const mode = typeof game.modeId === "string" ? game.modeId : "Recorded match";
  return {
    key,
    mode,
    room,
    ...(serial !== undefined && { serial }),
    shot: {
      round: game.round,
      at,
      score: scored.score,
      from: placeLabel(value.origin, "Launch point"),
      to: placeLabel(value.target, "Target"),
    },
  };
}

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function mergeJournalRound(
  previous: Map<string, JournalMatch>,
  entry: NonNullable<ReturnType<typeof journalEntry>>,
) {
  const match = previous.get(entry.key) ?? { key: entry.key, mode: entry.mode, at: 0, rounds: [] };
  const seen = match.rounds.findIndex(({ round }) => round === entry.shot.round);
  if (seen < 0) match.rounds.push(entry.shot);
  else if ((match.rounds[seen]?.at ?? 0) < entry.shot.at) match.rounds[seen] = entry.shot;
  match.at = Math.max(match.at, entry.shot.at);
  previous.set(entry.key, match);
}

export function historyMatches(
  saved: ReadonlyMap<string, SavedMatch>,
  journal: ReadonlyMap<string, string>,
): MatchEntry[] {
  const legacyKeys = new Set(
    [...saved.values()].map(({ state }) => state.code + ":" + String(state.matchSerial)),
  );
  const previous = new Map<string, JournalMatch>();
  for (const raw of journal.values()) {
    const entry = journalEntry(parse(raw));
    if (
      !entry ||
      saved.has(entry.key) ||
      (entry.serial !== undefined && legacyKeys.has(entry.room + ":" + String(entry.serial)))
    )
      continue;
    mergeJournalRound(previous, entry);
  }
  return [
    ...Array.from(saved.values(), (value): MatchEntry => ({ saved: value })),
    ...Array.from(previous.values(), (value): MatchEntry => ({
      journal: { ...value, rounds: [...value.rounds].sort((a, b) => a.round - b.round) },
    })),
  ].sort((a, b) => entryTime(b) - entryTime(a));
}

export const entryTime = (entry: MatchEntry): number =>
  "saved" in entry ? entry.saved.at : entry.journal.at;
export const entryKey = (entry: MatchEntry): string =>
  "saved" in entry ? entry.saved.key : entry.journal.key;

export async function loadMatchHistory(): Promise<MatchEntry[]> {
  const [saved, journal] = await Promise.all([savedMatches(), readShotRows()]);
  return historyMatches(saved, journal);
}

export function historyGameName(state: RoomState): string {
  return state.dailyCourse
    ? "Daily Challenge"
    : (gameName(gameOf(state)).split(" → ")[1] ?? "Match");
}

export interface SharedMatchScore {
  key: string;
  at: number;
  course: string;
  ownScore: number;
  peerScore: number;
}

export function recordedMatchParticipants(
  localId: string,
  shots: readonly ArchivedShot[],
  participantIds?: string[],
): Set<string> {
  return new Set(
    Array.isArray(participantIds)
      ? participantIds
      : shots.filter(({ launch }) => launch).map(({ playerId }) => playerId ?? localId),
  );
}

/** Only use locally recorded final totals for people with evidence of taking a shot. */
export function sharedMatchScores(
  matches: Iterable<SavedMatch>,
  peerId: string,
): SharedMatchScore[] {
  if (!peerId) return [];
  const scores: SharedMatchScore[] = [];
  for (const { key, at, localId, state, shots, participantIds } of matches) {
    if (localId === peerId || state.phase !== "complete") continue;
    const ownScore = state.players.find(({ id }) => id === localId)?.total;
    const peerScore = state.players.find(({ id }) => id === peerId)?.total;
    if (!positiveNumber(ownScore) || !positiveNumber(peerScore)) continue;
    const played = recordedMatchParticipants(localId, shots, participantIds);
    if (![peerId, localId].every((id) => played.has(id))) continue;
    scores.push({ key, at, course: historyGameName(state), ownScore, peerScore });
  }
  return scores.sort((a, b) => b.at - a.at);
}

export async function loadSharedMatchScores(peerId: string): Promise<SharedMatchScore[]> {
  return sharedMatchScores((await savedMatches()).values(), peerId);
}

/** Competition place among recorded shooters, never an estimate of an unrecorded field. */
export function savedMatchFinish(match: SavedMatch): { place: number; total: number } | undefined {
  const { state, localId, shots, participantIds } = match;
  if (state.phase !== "complete") return;
  const participants = recordedMatchParticipants(localId, shots, participantIds);
  if (!participants.has(localId)) return;
  const scores = new Map(
    state.players.flatMap(({ id, total, spectator }) =>
      !spectator && participants.has(id) && positiveNumber(total) ? [[id, total] as const] : [],
    ),
  );
  const score = scores.get(localId);
  if (score === undefined || scores.size !== participants.size) return;
  const place = 1 + [...scores.values()].filter((other) => other > score).length;
  return { place, total: scores.size };
}
