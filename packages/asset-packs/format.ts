/** Shared, runtime-validated format for local Gopher creator packs. */
import { parseGameplaySettings, type PackGameplaySettings } from "./gameplaySettings.ts";
import { parseGeography, validateGeoReferences, type PackGeography } from "./geoContent.ts";

export const manifestName = "gopher-pack.json";
export const maxManifestBytes = 32 * 1024;
export const maxPackBytes = 24 * 1024 * 1024;
const fileLimits = { model: 8 * 1024 * 1024, image: 512 * 1024, audio: 1024 * 1024 };
const formats = { model: /\.glb$/, image: /\.(png|webp)$/, audio: /\.(mp3|ogg)$/ };
export const mounts = ["head", "chest", "left-paw", "right-paw", "ground"] as const;
export const phases = ["lobby", "aim", "flight", "dig", "landing", "standings"] as const;
type Point = [number, number, number];
export type PackMount = (typeof mounts)[number];
type AssetKind = keyof typeof fileLimits;
export interface PackFile {
  path: string;
  kind: AssetKind;
  bytes: number;
  sha256: string;
}
interface Transform {
  mount: PackMount;
  position: Point;
  rotation: Point;
  scale: number;
}
interface BaseEntry {
  id: string;
  name: string;
  model: string;
  icon?: string;
  sound?: string;
}
export type PackEntry = BaseEntry &
  (
    | { kind: "costume" | "character"; rig: "classic-v1" }
    | { kind: "gear"; transform: Transform }
    | {
        kind: "gag" | "gag-o-gram";
        transform: Transform;
        phase: (typeof phases)[number];
        durationMs: number;
      }
  );
export interface PackClip {
  id: string;
  name: string;
  sound: string;
  phase?: (typeof phases)[number];
  gag?: string;
}
export interface PackInclude {
  path: string;
  sha256: string;
}
export interface AssetPack {
  formatVersion: 1;
  id: string;
  version: string;
  name: string;
  license: string;
  files: PackFile[];
  entries: PackEntry[];
  packs?: PackInclude[];
  geography?: PackGeography;
  settings?: PackGameplaySettings;
  clips?: PackClip[];
}
type Dict = Record<string, unknown>;
const idPattern = /^[a-z][a-z0-9-]{0,39}$/u;
const shaPattern = /^[0-9a-f]{64}$/u;
const pathPattern = /^(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]*\.[a-z0-9]{3,4}$/u;

function fail(message: string): never {
  throw Error(message);
}
function record(input: unknown, where: string, keys: readonly string[]): Dict {
  if (!input || typeof input !== "object" || Array.isArray(input))
    fail(where + " must be an object");
  const value = input as Dict;
  for (const name of Object.keys(value))
    if (!keys.includes(name)) fail(where + ": unknown field " + name);
  return value;
}
function str(value: unknown, where: string, pattern?: RegExp): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 120 ||
    (pattern && !pattern.test(value))
  )
    fail(where + " is invalid");
  return value;
}
function int(value: unknown, min: number, max: number, where: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max)
    fail(where + " is out of range");
  return value;
}
function list(input: unknown, max: number, where: string): unknown[] {
  if (!Array.isArray(input) || input.length > max) fail(where + " count is out of range");
  return input;
}
function choice<T extends string>(value: unknown, choices: readonly T[], where: string): T {
  const item = choices.find((entry) => entry === value);
  return item ?? fail(where + " is unsupported");
}
function vector(value: unknown, limit: number, where: string): Point {
  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    !value.every(
      (n: unknown) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= limit,
    )
  )
    fail(where + " must be a bounded [x, y, z]");
  return value as Point;
}
function transform(input: unknown, where: string): Transform {
  const v = record(input, where, ["mount", "position", "rotation", "scale"]);
  if (typeof v.scale !== "number" || !Number.isFinite(v.scale) || v.scale < 0.01 || v.scale > 4)
    fail(where + ".scale is out of range");
  return {
    mount: choice(v.mount, mounts, where + ".mount"),
    position: vector(v.position, 3, where + ".position"),
    rotation: vector(v.rotation, Math.PI * 2, where + ".rotation"),
    scale: v.scale,
  };
}
const assetKinds = ["model", "image", "audio"] as const;
function file(input: unknown): PackFile {
  const v = record(input, "file", ["path", "kind", "bytes", "sha256"]);
  const path = str(v.path, "file path", pathPattern);
  const kind = choice(v.kind, assetKinds, path + " kind");
  if (!formats[kind].test(path)) fail(path + " has an invalid extension for " + kind);
  return {
    path,
    kind,
    bytes: int(v.bytes, 1, fileLimits[kind], path + " size"),
    sha256: str(v.sha256, path + " sha256", shaPattern),
  };
}
function ref(input: unknown, files: Map<string, PackFile>, kind: AssetKind, where: string): string {
  const path = str(input, where, pathPattern);
  if (files.get(path)?.kind !== kind) fail(where + " must reference a declared " + kind + " file");
  return path;
}
function clipTrigger(clip: Dict, entries: PackEntry[]): Pick<PackClip, "phase" | "gag"> {
  if (clip.gag !== undefined && clip.phase !== undefined)
    fail("Audio clip needs at most one trigger");
  if (clip.phase !== undefined) return { phase: choice(clip.phase, phases, "audio clip phase") };
  if (clip.gag === undefined) return {};
  const gag = str(clip.gag, "audio clip gag", idPattern);
  if (
    !entries.some(
      (entry) => entry.id === gag && (entry.kind === "gag" || entry.kind === "gag-o-gram"),
    )
  )
    fail("Audio clip gag must reference a local gag or Gag-o-Gram");
  return { gag };
}
function parseClips(
  input: unknown,
  files: Map<string, PackFile>,
  entries: PackEntry[],
): PackClip[] {
  const clips = list(optionalList(input), 24, "audio clips").map((item) => {
    const clip = record(item, "audio clip", ["id", "name", "sound", "phase", "gag"]);
    const id = str(clip.id, "clip id", idPattern);
    return {
      id,
      name: str(clip.name, id + " name"),
      sound: ref(clip.sound, files, "audio", id + " sound"),
      ...clipTrigger(clip, entries),
    };
  });
  if (new Set(clips.map((clip) => clip.id)).size !== clips.length) fail("Duplicate audio clip id");
  return clips;
}
function entry(input: unknown, files: Map<string, PackFile>): PackEntry {
  const v = record(input, "entry", [
    "id",
    "name",
    "kind",
    "model",
    "icon",
    "sound",
    "rig",
    "transform",
    "phase",
    "durationMs",
  ]);
  const id = str(v.id, "entry id", idPattern);
  const kind = choice(
    v.kind,
    ["costume", "character", "gear", "gag", "gag-o-gram"] as const,
    id + " kind",
  );
  const base = {
    id,
    name: str(v.name, id + " name"),
    model: ref(v.model, files, "model", id + " model"),
    ...(v.icon === undefined ? {} : { icon: ref(v.icon, files, "image", id + " icon") }),
    ...(v.sound === undefined ? {} : { sound: ref(v.sound, files, "audio", id + " sound") }),
  };
  return entryDetails(base, kind, v);
}
function entryDetails(base: BaseEntry, kind: PackEntry["kind"], v: Dict): PackEntry {
  const { id } = base;
  if (kind === "costume" || kind === "character") {
    if (["transform", "phase", "durationMs"].some((key) => v[key] !== undefined))
      fail(id + " is a rig overlay, not a timed prop");
    return { ...base, kind, rig: choice(v.rig, ["classic-v1"] as const, id + " rig") };
  }
  if (v.rig !== undefined) fail(id + " must not define a rig");
  const placement = transform(v.transform, id + " transform");
  if (kind === "gear") {
    if (v.phase !== undefined || v.durationMs !== undefined)
      fail(id + " gear must not define timing");
    return { ...base, kind, transform: placement };
  }
  return {
    ...base,
    kind,
    transform: placement,
    phase: choice(v.phase, phases, id + " phase"),
    durationMs: int(v.durationMs, 100, 15_000, id + " durationMs"),
  };
}

function packInclude(input: unknown): PackInclude {
  const value = record(input, "included pack", ["path", "sha256"]);
  return {
    path: str(
      value.path,
      "included pack path",
      /^packs\/[a-z][a-z0-9-]{0,39}\/gopher-pack\.json$/u,
    ),
    sha256: str(value.sha256, "included manifest sha256", shaPattern),
  };
}

function optionalList(value: unknown): unknown {
  return value === undefined ? [] : value;
}
function packContent(
  v: Dict,
): Pick<AssetPack, "entries" | "files" | "packs" | "geography" | "settings" | "clips"> {
  const packs = list(optionalList(v.packs), 24, "included packs").map(packInclude);
  if (new Set(packs.map((item) => item.path)).size !== packs.length)
    fail("Duplicate included pack path");
  const files = list(optionalList(v.files), 48, "pack files").map(file);
  const paths = new Map(files.map((item) => [item.path, item]));
  if (paths.size !== files.length) fail("Duplicate file path");
  if (files.reduce((sum, item) => sum + item.bytes, 0) > maxPackBytes) fail("Pack exceeds 24 MiB");
  const entries = list(optionalList(v.entries), 24, "pack entries").map((item) =>
    entry(item, paths),
  );
  const geography = parseGeography(v.geography);
  const settings = parseGameplaySettings(v.settings);
  const clips = parseClips(v.clips, paths, entries);
  requireContent(entries.length + packs.length + clips.length, geography, settings);
  if (new Set(entries.map((item) => item.id)).size !== entries.length) fail("Duplicate entry id");
  return {
    files,
    entries,
    ...(packs.length ? { packs } : {}),
    ...(geography && { geography }),
    ...(settings && { settings }),
    ...(clips.length && { clips }),
  };
}

function requireContent(
  count: number,
  geography: PackGeography | undefined,
  settings: PackGameplaySettings | undefined,
): void {
  if (!count && !geography && !settings)
    fail("A pack needs entries, audio clips, geography, settings or included packs");
}

export function parseAssetPack(text: string): AssetPack {
  if (new TextEncoder().encode(text).length > maxManifestBytes) fail("Manifest exceeds 32 KiB");
  const v = record(JSON.parse(text), "manifest", [
    "formatVersion",
    "id",
    "version",
    "name",
    "license",
    "files",
    "entries",
    "packs",
    "geography",
    "settings",
    "clips",
  ]);
  if (v.formatVersion !== 1) fail("Unsupported pack formatVersion");
  const content = packContent(v);
  return {
    formatVersion: 1,
    id: str(v.id, "pack id", idPattern),
    version: str(v.version, "pack version", /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u),
    name: str(v.name, "pack name"),
    license: str(v.license, "license identifier"),
    ...content,
  };
}

/** Preflight the whole tree before a client reads or renders any binary assets. */
export async function inspectPackBundle(
  read: (path: string, maxBytes: number) => Promise<ArrayBuffer>,
): Promise<PackMember[]> {
  const members: PackMember[] = [];
  const ids = new Set<string>();
  const pending: PendingPack[] = [{ path: manifestName, depth: 0 }];
  let bytes = 0;
  let files = 0;
  let entries = 0;
  while (pending.length) {
    const next = pending.pop();
    if (!next) break;
    checkBundleShape(next.depth, members.length);
    const pack = await readManifest(read, next);
    if (ids.has(pack.id)) fail("Duplicate pack ID: " + pack.id);
    ids.add(pack.id);
    bytes += pack.files.reduce((total, item) => total + item.bytes, 0);
    files += pack.files.length;
    entries += pack.entries.length + (pack.clips?.length ?? 0);
    checkBundleSize(bytes, files, entries);
    const prefix = next.path.slice(0, -manifestName.length);
    members.push({ pack, prefix, depth: next.depth });
    for (const child of (pack.packs ?? []).slice().reverse()) {
      pending.push({ path: prefix + child.path, sha256: child.sha256, depth: next.depth + 1 });
    }
  }
  validateGeoReferences(members.map(({ pack }) => pack));
  return members;
}

export interface PackMember {
  pack: AssetPack;
  prefix: string;
  depth: number;
}
interface PendingPack {
  path: string;
  depth: number;
  sha256?: string;
}

export async function assetPackHash(bytes: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("");
}
async function readManifest(
  read: (path: string, maxBytes: number) => Promise<ArrayBuffer>,
  item: PendingPack,
): Promise<AssetPack> {
  const bytes = await read(item.path, maxManifestBytes);
  if (bytes.byteLength > maxManifestBytes) fail("Manifest exceeds 32 KiB: " + item.path);
  if (item.sha256 && (await assetPackHash(bytes)) !== item.sha256)
    fail("SHA-256 mismatch: " + item.path);
  try {
    return parseAssetPack(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch (error) {
    throw Error(item.path + ": " + (error instanceof Error ? error.message : "Invalid manifest"));
  }
}
function checkBundleShape(depth: number, alreadyRead: number): void {
  if (depth > 6) fail("Pack nesting exceeds six levels");
  if (alreadyRead >= 48) fail("Bundle exceeds 48 packs");
}
function checkBundleSize(bytes: number, files: number, entries: number): void {
  if (bytes > 96 * 1024 * 1024) fail("Bundle exceeds 96 MiB");
  if (files > 1024) fail("Bundle exceeds 1,024 asset files");
  if (entries > 512) fail("Bundle exceeds 512 entries");
}
