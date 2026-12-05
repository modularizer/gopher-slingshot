/** Preserve the authored flight while mapping it into one uniformly scaled tiny world. */
import { Curve, Vector3 } from "three";
import { cinematicContactSeconds, type CinematicRoute } from "../gopher/cinematicFlight";

const chapterStyles = {
  launch: ["Launch", "#a4edb4"],
  cloud: ["Cloud deck", "#c4e8fe"],
  storm: ["Storm", "#c3bbff"],
  high: ["Upper atmosphere", "#8df3fb"],
  apex: ["Apex orbit", "#fff2ae"],
  descent: ["Descent", "#a9cbfc"],
  plane: ["Past the plane", "#ffd5a7"],
  birds: ["Birds and treetops", "#c7e7b1"],
  impact: ["Impact", "#ff987e"],
} as const;
export type OverviewChapterId = keyof typeof chapterStyles;
export interface OverviewChapter {
  id: OverviewChapterId;
  label: string;
  tone: string;
  time: number;
}

export function overviewChapters(route: CinematicRoute): OverviewChapter[] {
  const beats: readonly (readonly [OverviewChapterId, number | undefined])[] = [
    ["launch", 0],
    ["cloud", route.crossing("cloud")],
    ["storm", route.crossing("storm")],
    ["high", route.crossing("atmosphere")],
    ["apex", route.apex],
    ["descent", route.crossing("cloud", true)],
    ["plane", route.passes.plane],
    ["birds", route.passes.birds],
    ["impact", cinematicContactSeconds],
  ];
  return beats
    .flatMap(([id, time]) => {
      if (time === undefined) return [];
      const [label, tone] = chapterStyles[id];
      return [{ id, label, tone, time }];
    })
    .sort((a, b) => a.time - b.time);
}

type ReplayRoute = CinematicRoute & { launchArc?: readonly Vector3[] };

export interface FlightOverviewLayout {
  scale: number;
  span: number;
  start: Vector3;
  impact: Vector3;
  height: number;
  launchArc: Vector3[];
  path: Curve<Vector3>;
  markers: readonly (OverviewChapter & { position: Vector3 })[];
  transform(point: Vector3, out?: Vector3): Vector3;
}

class OverviewPath extends Curve<Vector3> {
  private readonly raw = new Vector3();
  private readonly heading = new Vector3();

  constructor(
    private readonly route: ReplayRoute,
    private readonly transform: FlightOverviewLayout["transform"],
  ) {
    super();
    this.arcLengthDivisions = 420;
  }

  override getPoint(fraction: number, out = new Vector3()): Vector3 {
    this.route.sample(fraction * cinematicContactSeconds, this.raw, this.heading);
    return this.transform(this.raw, out);
  }
}

/** Rotate the flight toward the map's positive X, with no vertical exaggeration. */
export function createFlightOverviewLayout(route: ReplayRoute): FlightOverviewLayout {
  const handoff = new Vector3();
  route.sample(0, handoff, new Vector3());
  const origin = route.launchArc?.[0] ?? handoff;
  const last = route.touchdown;
  const distance = Math.max(1, origin.z - last.z);
  const span = 15.6;
  const scale = Math.min(span / distance, 8.0 / Math.max(1, route.apexHeight));
  const centerX = (origin.x + last.x) / 2;
  function transform(point: Vector3, out = new Vector3()): Vector3 {
    return out.set(
      (origin.z - point.z - distance / 2) * scale,
      point.y * scale,
      (point.x - centerX) * scale,
    );
  }
  const path = new OverviewPath(route, transform);
  const start = transform(origin);
  const impact = path.getPoint(1);
  const markers = overviewChapters(route).map((chapter) => ({
    ...chapter,
    position:
      chapter.id === "launch"
        ? start.clone()
        : path.getPoint(chapter.time / cinematicContactSeconds),
  }));
  const height = Math.max(0, ...path.getPoints(180).map((point) => point.y));
  return {
    scale,
    span,
    start,
    impact,
    height,
    launchArc: route.launchArc?.map((point) => transform(point)) ?? [],
    path,
    markers,
    transform,
  };
}
