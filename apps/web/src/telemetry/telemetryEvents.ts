/** Fixed public-counter vocabulary. No session metadata or payload fields are accepted. */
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
] as const;

const play = [
  { key: "room.joined", label: "Room joins" },
  { key: "round.fired", label: "Shots fired" },
  { key: "round.completed", label: "Rounds completed" },
  { key: "match.completed", label: "Matches completed" },
] as const;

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
  | (typeof errors)[number]["key"];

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
