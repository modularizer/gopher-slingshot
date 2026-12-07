/** A harmless little award-show scramble, driven entirely by changes in placement. */
export interface PodiumEntrant {
  id: string;
  name: string;
  costumeId?: string | undefined;
  place: number;
  score: number;
  /** Optional multiplayer text color, independent of the rank medal. */
  color?: string | undefined;
}

type Point = readonly [number, number, number];
type Clip = "Idle" | "Dig" | "PopOut" | "Cheer" | "Tumble" | "Land" | "Wave";
export interface Mark {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  clip: Clip;
  pose: number;
  sulk: number;
  visible: boolean;
}
export const marks: readonly Point[] = [
  [0, 1.09, -0.14],
  [-1.28, 0.73, 0.04],
  [1.28, 0.53, 0.12],
];
const floor = 0.08;
const ease = (t: number): number => t * t * (3 - 2 * t);
const cap = (t: number): number => Math.max(0, Math.min(1, t));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const pulse = (t: number): number => Math.sin(cap(t) * Math.PI);
function between(a: Point, b: Point, t: number): Point {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}
function mark(pos: Point, detail: Partial<Mark> = {}): Mark {
  return {
    x: pos[0],
    y: pos[1],
    z: pos[2],
    yaw: 0,
    pitch: 0,
    roll: 0,
    clip: "Idle",
    pose: 0.17,
    sulk: 0,
    visible: true,
    ...detail,
  };
}
export interface Actor {
  person: PodiumEntrant;
  from: Point | undefined;
  to: Point | undefined;
  fromSlot: number;
  toSlot: number;
  start: number;
  bumped: boolean;
  climbsFromFront: boolean;
  celebration: boolean;
}
const startAt = (slot: number): number => 0.29 + Math.max(0, slot) * 0.16;
function shoveTime(prior: number, next: number): number {
  return startAt(next) + (prior < 0 ? 0 : 0.38) + 0.4 + 0.64;
}
function displaced(
  person: PodiumEntrant,
  original: number,
  next: number,
  before: readonly PodiumEntrant[],
  after: readonly PodiumEntrant[],
): number | undefined {
  if (original < 0 || (next >= 0 && next <= original)) return;
  const challenger = after[original];
  if (
    !challenger ||
    challenger.place >= (after[next]?.place ?? Infinity) ||
    challenger.id === person.id
  )
    return;
  const challengerPrior = before.findIndex(({ id }) => id === challenger.id);
  return shoveTime(challengerPrior, original);
}
export function podiumCast(
  beforeAll: readonly PodiumEntrant[],
  afterAll: readonly PodiumEntrant[],
): Actor[] {
  const before = beforeAll.slice(0, marks.length);
  const after = afterAll.slice(0, marks.length);
  const entrants = new Map(before.map((person) => [person.id, person]));
  for (const person of after) entrants.set(person.id, person);
  return [...entrants.values()].map((person) => {
    const fromSlot = before.findIndex(({ id }) => id === person.id);
    const toSlot = after.findIndex(({ id }) => id === person.id);
    const from = marks[fromSlot];
    const to = marks[toSlot];
    const original = before[fromSlot];
    const bumpedAt = original && displaced(original, fromSlot, toSlot, before, after);
    const start = bumpedAt ?? startAt(toSlot);
    return {
      person,
      from,
      to,
      fromSlot,
      toSlot,
      start,
      bumped: bumpedAt !== undefined,
      climbsFromFront: bumpedAt === undefined && toSlot >= 0,
      celebration: toSlot >= 0 && toSlot !== fromSlot,
    };
  });
}
function floorMark(actor: Actor, pos: Point): Point {
  const side = Math.sign(pos[0]) || Math.sign(actor.to?.[0] ?? 0) || 1;
  return actor.bumped ? [pos[0] + 0.83 * side, floor, -1.24] : [pos[0], floor, pos[2] + 1.13];
}
function descend(actor: Actor, from: Point, landing: Point, t: number): Mark {
  const p = cap(t);
  const pos = between(from, landing, ease(p));
  const side = Math.sign(landing[0] - from[0]) || 1;
  return mark(pos, {
    y: mix(from[1], landing[1], ease(cap((p - 0.43) / 0.57))) + 0.2 * pulse(p),
    yaw: actor.bumped ? -0.28 * side * pulse(p) : Math.PI * ease(p),
    roll: actor.bumped ? -side * 0.8 * pulse(p) : 0,
    pitch: actor.bumped ? 0.29 * pulse(p) : 0.18 * pulse(p),
    clip: actor.bumped ? "Tumble" : "PopOut",
    pose: actor.bumped ? 0.1 + p * 0.64 : 0.38 + p * 0.52,
  });
}
function climb(to: Point, approach: Point, t: number, front: boolean): Mark {
  const p = cap(t);
  // Hands reach the edge first, then the feet clear the lip; pivot to the audience on top.
  // Clear the vertical face before moving the feet horizontally onto the block.
  const overLip = ease(cap((p - 0.58) / 0.42));
  const rise = ease(cap(p / 0.64));
  const pos = between(approach, to, overLip);
  return mark(pos, {
    y: mix(approach[1], to[1] + 0.09, rise) - 0.09 * overLip,
    yaw: (front ? Math.PI : 0) * (1 - ease(cap((p - 0.68) / 0.32))),
    pitch: 0.3 * pulse(p),
    clip: "Dig",
    pose: 0.08 + p * 0.7,
  });
}
function arrive(actor: Actor, from: Point, to: Point, elapsed: number): Mark {
  const walkTime = actor.bumped ? 0.68 : 0.4;
  const approach: Point = [to[0], floor, to[2] + (actor.climbsFromFront ? 1.04 : -1.04)];
  if (elapsed < walkTime) {
    const p = cap(elapsed / walkTime);
    const pos = between(from, approach, ease(p));
    return mark(pos, {
      yaw: Math.atan2(approach[0] - from[0], approach[2] - from[2]),
      y: pos[1] + 0.06 * Math.abs(Math.sin(p * 3 * Math.PI)),
      roll: 0.1 * Math.sin(p * 3 * Math.PI),
      clip: actor.bumped ? "Land" : "Dig",
      pose: p,
    });
  }
  const climbTime = 0.86;
  if (elapsed < walkTime + climbTime)
    return climb(to, approach, (elapsed - walkTime) / climbTime, actor.climbsFromFront);
  const cheer = cap((elapsed - walkTime - climbTime) / 0.97);
  if (cheer >= 1 || !actor.celebration) return mark(to);
  if (actor.bumped) return mark(to, { sulk: pulse(cheer), roll: 0.14 * pulse(cheer) });
  return mark(to, {
    clip: actor.toSlot === 0 ? "Cheer" : "Wave",
    pose: cheer,
    y: to[1] + 0.13 * pulse(cheer) ** 2,
  });
}
function actorOrigin(actor: Actor): Point {
  return actor.from ?? [(actor.to?.[0] ?? 0) * 1.25, floor, 1.34];
}
function dropSeconds(actor: Actor): number {
  if (!actor.from) return 0;
  return actor.bumped ? 0.62 : 0.38;
}
function exitStage(from: Point, elapsed: number): Mark {
  const p = cap(elapsed / 0.64);
  const side = Math.sign(from[0]) || 1;
  return mark(between(from, [side * 2.82, floor, -1.5], ease(p)), {
    visible: p < 1,
    clip: "Land",
    pose: p,
    sulk: 0.7,
  });
}
function atRest(actor: Actor): Mark {
  return actor.to ? mark(actor.to) : mark([0, floor, 0], { visible: false });
}
export function podiumFrame(actor: Actor, time: number, reduced = false): Mark {
  if (reduced || time >= podiumSeconds) return atRest(actor);
  const origin = actorOrigin(actor);
  if (time < actor.start || actor.fromSlot === actor.toSlot) return mark(origin);
  const elapsed = time - actor.start;
  const landing = floorMark(actor, origin);
  const lower = dropSeconds(actor);
  if (elapsed < lower) return descend(actor, origin, landing, elapsed / lower);
  const from = actor.from ? landing : origin;
  return actor.to
    ? arrive(actor, from, actor.to, elapsed - lower)
    : exitStage(from, elapsed - lower);
}
/** Seconds from podium reveal to the associated physical beats. */
export function podiumBeats(actor: Actor) {
  const drop = dropSeconds(actor);
  const climb = actor.start + drop + (actor.bumped ? 0.68 : 0.4);
  return { land: actor.start + drop, climb, settle: climb + 0.86 };
}
export const podiumSeconds = 5.0;
