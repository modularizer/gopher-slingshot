/** Bounded, plain-data city, question and course definitions for creator packs. */
import { parseGameplaySettings, type PackGameplaySettings } from "./gameplaySettings.ts";

export interface PackCity {
  id: string;
  name: string;
  country: string;
  latitude: number;
  longitude: number;
}
export interface PackQuestion {
  id: string;
  question: string;
  answer: string;
  fact?: string;
}
export interface PackCourse {
  id: string;
  name: string;
  kind: "cities" | "trivia";
  targets: string[];
  origin?: string;
  rounds?: number;
  settings?: PackGameplaySettings;
}
export interface PackGeography {
  cities: PackCity[];
  trivia: PackQuestion[];
  courses: PackCourse[];
}

const identity = /^[a-z][a-z0-9-]{0,39}$/u;
const reference = /^[a-z][a-z0-9-]{0,39}(?:\/[a-z][a-z0-9-]{0,39})?$/u;
const unsafeText = /[\p{Cc}\p{Cf}]/u;

function fields(raw: unknown, keys: string[]): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw Error("Geography entry must be an object");
  const item = raw as Record<string, unknown>;
  if (Object.keys(item).some((key) => !keys.includes(key))) throw Error("Unknown geography field");
  return item;
}
function words(value: unknown, label: string, cap: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > cap || unsafeText.test(value))
    throw Error("Invalid geography " + label);
  return value.trim();
}
function id(value: unknown): string {
  const result = words(value, "id", 40);
  if (!identity.test(result)) throw Error("Invalid geography id");
  return result;
}
function ref(value: unknown): string {
  const result = words(value, "reference", 81);
  if (!reference.test(result)) throw Error("Invalid city or trivia reference");
  return result;
}
function coordinate(value: unknown, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > max)
    throw Error("Geography coordinates are out of range");
  return Number(value.toFixed(5));
}
function whole(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max)
    throw Error("Geography count is out of range");
  return value;
}
function collection(input: unknown, max: number, label: string): unknown[] {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > max)
    throw Error(label + " list is too large or malformed");
  return input;
}
function unique<T extends { id: string }>(items: T[]): T[] {
  if (items.length !== new Set(items.map((item) => item.id)).size)
    throw Error("Duplicate geography id");
  return items;
}
function city(raw: unknown): PackCity {
  const item = fields(raw, ["id", "name", "country", "latitude", "longitude"]);
  return {
    id: id(item.id),
    name: words(item.name, "city name", 60),
    country: words(item.country, "country", 40),
    latitude: coordinate(item.latitude, 90),
    longitude: coordinate(item.longitude, 180),
  };
}
function question(raw: unknown): PackQuestion {
  const item = fields(raw, ["id", "question", "answer", "fact"]);
  return {
    id: id(item.id),
    question: words(item.question, "question", 160),
    answer: ref(item.answer),
    ...(item.fact === undefined ? {} : { fact: words(item.fact, "fact", 120) }),
  };
}
function course(raw: unknown): PackCourse {
  const item = fields(raw, ["id", "name", "kind", "targets", "origin", "rounds", "settings"]);
  if (item.kind !== "cities" && item.kind !== "trivia")
    throw Error("Unsupported geography course kind");
  const targets = collection(item.targets, 10, "Course targets").map(ref);
  if (!targets.length || new Set(targets).size !== targets.length)
    throw Error("Courses need unique targets");
  const settings = parseGameplaySettings(item.settings);
  return {
    id: id(item.id),
    name: words(item.name, "course name", 60),
    kind: item.kind,
    targets,
    ...(item.rounds !== undefined && { rounds: whole(item.rounds, 1, 10) }),
    ...(settings && { settings }),
    ...(item.origin === undefined ? {} : { origin: ref(item.origin) }),
  };
}
export function parseGeography(raw: unknown): PackGeography | undefined {
  if (raw === undefined) return undefined;
  const item = fields(raw, ["cities", "trivia", "courses"]);
  const cities = unique(collection(item.cities, 128, "Cities").map(city));
  const trivia = unique(collection(item.trivia, 128, "Trivia").map(question));
  const courses = unique(collection(item.courses, 24, "Courses").map(course));
  if (!cities.length && !trivia.length && !courses.length)
    throw Error("Geography needs a city, question or course");
  return { cities, trivia, courses };
}

interface GeographicPack {
  id: string;
  geography?: PackGeography;
}
export function qualifiedGeoRef(pack: string, target: string): string {
  return target.includes("/") ? target : pack + "/" + target;
}

export function resolveGeography(packs: GeographicPack[]) {
  const cities = new Map(
    packs.flatMap((pack) =>
      (pack.geography?.cities ?? []).map(
        (item) => [qualifiedGeoRef(pack.id, item.id), item] as const,
      ),
    ),
  );
  const trivia = new Map(
    packs.flatMap((pack) =>
      (pack.geography?.trivia ?? []).map(
        (item) => [qualifiedGeoRef(pack.id, item.id), { packId: pack.id, item }] as const,
      ),
    ),
  );
  return { cities, trivia };
}

export function validateGeoReferences(packs: GeographicPack[]): void {
  const resolved = resolveGeography(packs);
  const { cities, trivia } = resolved;
  for (const { packId, item } of trivia.values()) {
    const answer = qualifiedGeoRef(packId, item.answer);
    if (!cities.has(answer)) throw Error("Unknown trivia answer city: " + answer);
  }
  for (const pack of packs)
    for (const entry of pack.geography?.courses ?? []) validateCourse(resolved, pack.id, entry);
}

function validateCourse(
  geography: ReturnType<typeof resolveGeography>,
  packId: string,
  entry: PackCourse,
): void {
  const table = entry.kind === "cities" ? geography.cities : geography.trivia;
  const refs = entry.targets.map((target) => qualifiedGeoRef(packId, target));
  if (new Set(refs).size !== refs.length) throw Error("Courses need unique targets");
  for (const refId of refs) if (!table.has(refId)) throw Error("Unknown course target: " + refId);
  if (entry.origin && !geography.cities.has(qualifiedGeoRef(packId, entry.origin)))
    throw Error("Unknown course launch city: " + entry.origin);
  const { targets } = materializeCourse(geography, packId, entry);
  if (new TextEncoder().encode(JSON.stringify(targets)).byteLength > 3000)
    throw Error("Course link is too long; shorten its city labels, clues or facts");
}

export interface CoursePlace {
  name: string;
  country: string;
  lat: number;
  lng: number;
  clue?: string;
  fact?: string;
}
function placeFromCity(city: PackCity): CoursePlace {
  return { name: city.name, country: city.country, lat: city.latitude, lng: city.longitude };
}

export function materializeCourse(
  geography: ReturnType<typeof resolveGeography>,
  packId: string,
  course: PackCourse,
): { targets: CoursePlace[]; origin?: CoursePlace } {
  const origin = course.origin
    ? geography.cities.get(qualifiedGeoRef(packId, course.origin))
    : undefined;
  const targets = course.targets.map((target) => {
    const key = qualifiedGeoRef(packId, target);
    const clue = course.kind === "trivia" ? geography.trivia.get(key) : undefined;
    const city = geography.cities.get(clue ? qualifiedGeoRef(clue.packId, clue.item.answer) : key);
    if (!city) throw Error("Unresolved destination: " + key);
    return {
      ...placeFromCity(city),
      ...(clue && { clue: clue.item.question, ...(clue.item.fact && { fact: clue.item.fact }) }),
    };
  });
  return { targets, ...(origin && { origin: placeFromCity(origin) }) };
}
