/** Approximate public counts. Only named courses and intentionally PUBLIC lobbies are discoverable. */
import { countries } from "./activityCountry";
import { destinations, originSets, targetSets } from "./games";
import { parsePublicRoom, plainRoomCode } from "./publicLobby";
import { parseDifficulty } from "./roomDifficulty";

export type ActivityPhase = "l" | "g" | "b";
type PhasePulse = { id: string; phase: ActivityPhase; path: string | undefined };
type CountryPulse = { id: string; country: string };
export type MatchPresence = "solo" | "group";
type MatchPulse = { id: string; match: MatchPresence | undefined };
type Pulse = PhasePulse | CountryPulse | MatchPulse;

export const activityLifetime = 120_000;
export const smallCountryCohort = 5;
const maximum = 10_000;

export interface ActivityCounts {
  browsing: number;
  lobbies: number;
  games: number;
  soloMatches: number;
  groupMatches: number;
  rooms: ReadonlyArray<{ path: string; count: number }>;
  countries: ReadonlyArray<{ country: string; count: number }>;
}

const phasePattern = /^v([lgb])([a-f\d]{24})(?:\/(.+))?$/;
const countryPattern = /^c([a-f\d]{24})([A-Z]{2}|--)$/;

function namedCourse(origins: string, targets: string): boolean {
  if (!originSets.some(({ id }) => id === origins)) return false;
  const options = origins === "each" ? destinations : targetSets;
  return options.some(({ id }) => id === targets);
}

/** Generated private codes never contain I, so this marker cannot occur by chance. */
export function discoverableRoomCode(code: string | undefined): boolean {
  if (!code || !/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(code) || !code.includes("PUBLIC")) return false;
  // Expose the stable public lobby address, not a course-hashed internal room code.
  return !parsePublicRoom(code) || plainRoomCode(code) === code;
}

function namedOptions(parts: string[], origin: string): boolean {
  if (parts.length === 4) return origin === "each" && Boolean(parseDifficulty(parts[2]));
  return (
    parts.length === 5 &&
    /^(?:[1-9]|10)$/.test(parts[2] ?? "") &&
    Boolean(parseDifficulty(parts[3]))
  );
}

export function publicDirectoryPath(path: string): string | undefined {
  if (path.length > 110) return;
  const parts = path.split("/");
  const [origins = "", targets = ""] = parts;
  if (!namedCourse(origins, targets) || !discoverableRoomCode(parts.at(-1))) return;
  return namedOptions(parts, origins) ? path : undefined;
}

function countryPulse(text: string): CountryPulse | undefined {
  const match = countryPattern.exec(text);
  if (!match) return;
  const [, id = "", country = ""] = match;
  return country === "--" || countries.has(country) ? { id, country } : undefined;
}

function phasePulse(text: string): PhasePulse | undefined {
  const match = phasePattern.exec(text);
  if (!match) return;
  const [, phase, id = "", path] = match;
  if (phase !== "l" && phase !== "g" && phase !== "b") return;
  if (!path) return { id, phase, path: undefined };
  const publicPath = phase === "l" ? publicDirectoryPath(path) : undefined;
  return publicPath ? { id, phase, path: publicPath } : undefined;
}

export function activeMatchPulse(id: string, match: MatchPresence | undefined): string {
  return "m" + (match === "solo" ? "s" : match === "group" ? "g" : "-") + id;
}

function matchPulse(text: string): MatchPulse | undefined {
  if (!/^m[sg-][a-f\d]{24}$/.test(text)) return;
  return {
    id: text.slice(2),
    match: text[1] === "s" ? "solo" : text[1] === "g" ? "group" : undefined,
  };
}

export function readActivityPulse(text: string): Pulse | undefined {
  if (text.length > 138) return;
  if (text.startsWith("m")) return matchPulse(text);
  return text.startsWith("c") ? countryPulse(text) : phasePulse(text);
}

export function activityPulse(id: string, phase: ActivityPhase, publicRoom?: string): string {
  const path = phase === "l" && publicRoom && publicDirectoryPath(publicRoom);
  return "v" + phase + id + (path ? "/" + path : "");
}

function observe<T>(map: Map<string, { at: number; pulse: T }>, id: string, pulse: T, at: number) {
  map.delete(id);
  if (map.size >= maximum) return;
  map.set(id, { at, pulse });
}

function fresh<T>(map: Map<string, { at: number; pulse: T }>, at: number): T[] {
  const live: T[] = [];
  for (const [id, entry] of map) {
    if (at - entry.at >= activityLifetime) map.delete(id);
    else live.push(entry.pulse);
  }
  return live;
}

function matchCounts(pulses: MatchPulse[]): { soloMatches: number; groupMatches: number } {
  let soloMatches = 0;
  let groupMatches = 0;
  for (const { match } of pulses) {
    if (match === "solo") soloMatches++;
    else if (match === "group") groupMatches++;
  }
  return { soloMatches, groupMatches };
}

export class ActivityPeers {
  private readonly phases = new Map<string, { at: number; pulse: PhasePulse }>();
  private readonly matches = new Map<string, { at: number; pulse: MatchPulse }>();
  private readonly locations = new Map<string, { at: number; pulse: CountryPulse }>();

  receive(text: string, at: number): void {
    const value = readActivityPulse(text);
    if (!value) return;
    if ("country" in value) {
      if (value.country === "--") this.locations.delete(value.id);
      else observe(this.locations, value.id, value, at);
    } else if ("match" in value) {
      if (value.match) observe(this.matches, value.id, value, at);
      else this.matches.delete(value.id);
    } else observe(this.phases, value.id, value, at);
  }

  summary(at: number): ActivityCounts {
    let browsing = 0;
    let lobbies = 0;
    let games = 0;
    const rooms = new Map<string, number>();
    const regions = new Map<string, number>();
    for (const { phase, path } of fresh(this.phases, at)) {
      if (phase === "l") lobbies++;
      else if (phase === "g") games++;
      else browsing++;
      if (path) rooms.set(path, (rooms.get(path) ?? 0) + 1);
    }
    for (const { country } of fresh(this.locations, at))
      regions.set(country, (regions.get(country) ?? 0) + 1);
    return {
      ...matchCounts(fresh(this.matches, at)),
      browsing,
      lobbies,
      games,
      rooms: [...rooms]
        .map(([path, count]) => ({ path, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 40),
      countries: [...regions]
        .filter(([, count]) => count >= smallCountryCohort)
        .map(([country, count]) => ({ country, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 40),
    };
  }
}
