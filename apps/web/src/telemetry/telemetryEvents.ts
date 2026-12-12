/** Fixed public-counter vocabulary. No session metadata or payload fields are accepted. */
import { maxRounds } from "../games";
import { standardCostumes as costumes } from "../gopher/costumes";

const screens = [
  { name: "home", label: "Home" },
  { name: "setup", label: "Phone and location setup" },
  { name: "lobby", label: "Room lobby" },
  { name: "aim", label: "Aiming" },
  { name: "replay", label: "Personal replay" },
  { name: "standings", label: "Round standings" },
  { name: "results", label: "Final results" },
  { name: "guide", label: "How to play" },
  { name: "settings", label: "Settings" },
  { name: "diagnostics", label: "Diagnostics" },
  { name: "controller", label: "Phone controller" },
  { name: "calibration", label: "Compass calibration" },
  { name: "aim-globe", label: "Aiming globe" },
  { name: "faq", label: "Guide FAQ" },
] as const;

const play = [
  { key: "room.joined", label: "Room joins" },
  { key: "round.fired", label: "Shots fired" },
  { key: "round.completed", label: "Rounds completed" },
  { key: "match.completed", label: "Matches completed" },
  { key: "match.restarted", label: "Play again" },
] as const;

const features = [
  { key: "feature.video-started", label: "Tutorial videos started" },
  { key: "feature.video-finished", label: "Tutorial videos finished" },
  { key: "feature.guide-started", label: "Illustrated guides started" },
  { key: "feature.guide-finished", label: "Illustrated guides finished" },
  { key: "feature.update-check", label: "Manual update checks" },
  { key: "feature.recovery-diagnostics", label: "Recovery diagnostics run" },
  { key: "feature.diagnostics-refresh", label: "Diagnostics refreshed" },
  { key: "feature.network-sample", label: "Network samples run" },
  { key: "feature.compass-calibrated", label: "Compass calibrations applied" },
] as const;

type RoundAction = "reached" | "fired" | "completed" | "exit";
export type RoundCounter = `round.${number}.${RoundAction}`;
export type CostumeCounter = `costume.${string}`;

export const roundNumbers = Array.from({ length: maxRounds }, (_, index) => index + 1);

function roundKey(round: number, action: RoundAction): RoundCounter {
  return `round.${round.toString()}.${action}` as RoundCounter;
}

export function roundCounter(round: number, action: RoundAction): RoundCounter | undefined {
  return roundNumbers.includes(round) ? roundKey(round, action) : undefined;
}

const rounds = roundNumbers.flatMap((round) =>
  (["reached", "fired", "completed", "exit"] as const).map((action) => ({
    key: roundKey(round, action),
    label: `Round ${round.toString()}: ${action}`,
  })),
);

export const costumeCounters = costumes.map(({ id, name, label }) => ({
  key: `costume.${id}` as const,
  label: `${name} · ${label}`,
}));

const errors = [
  { key: "error.startup", label: "Startup" },
  { key: "error.network", label: "Network" },
  { key: "error.graphics", label: "Graphics" },
  { key: "error.runtime", label: "Runtime" },
  { key: "error.other", label: "Other" },
] as const;

export type TelemetryScreen = (typeof screens)[number]["name"];
export type TelemetryKey =
  | `screen.${TelemetryScreen}`
  | `exit.${TelemetryScreen}`
  | (typeof play)[number]["key"]
  | (typeof errors)[number]["key"]
  | (typeof features)[number]["key"]
  | RoundCounter
  | CostumeCounter;

type Entry = { readonly key: TelemetryKey; readonly label: string };
export const telemetryGroups: readonly {
  readonly title: string;
  readonly entries: readonly Entry[];
}[] = [
  {
    title: "Screen entries",
    entries: screens.map(({ name, label }) => ({ key: `screen.${name}`, label })),
  },
  {
    title: "Screen exits",
    entries: screens.map(({ name, label }) => ({ key: `exit.${name}`, label })),
  },
  { title: "Play", entries: play },
  { title: "Feature use", entries: features },
  { title: "Round progress", entries: rounds },
  { title: "Character choices", entries: costumeCounters },
  { title: "Errors", entries: errors },
];

export const telemetryKeys: readonly TelemetryKey[] = telemetryGroups.flatMap(({ entries }) =>
  entries.map(({ key }) => key),
);

const knownKeys = new Set<string>(telemetryKeys);
const maxLength = Math.max(...telemetryKeys.map((key) => key.length));

export function isTelemetryKey(value: unknown): value is TelemetryKey {
  return typeof value === "string" && knownKeys.has(value);
}

/** Read only a single allowlisted ASCII name; reject arrays, objects, suffixes and invalid bytes. */
export function readTelemetryPacket(packet: Uint8Array): TelemetryKey | undefined {
  if (packet.length < 1 || packet.length > maxLength) return undefined;
  const value = String.fromCharCode(...packet);
  return isTelemetryKey(value) ? value : undefined;
}
