/** Compact, distinct course artwork for saved game rows. */
import { currentCityTargets, currentWorldTargets } from "../games";
import "./courseHistoryIcon.css";

const stamp = (color: string, path: string) => ({ color, path });
const globe = stamp(
  "#86dbde",
  "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18Z M3 12h18M12 3c-5 3-5 15 0 18 5-3 5-15 0-18Z",
);
const city = stamp("#f4c890", "M3 20h18M5 20V10h4V5h6v7h4v8M11.5 9h1m-1 4h1m-1 4h1");
const stadium = stamp("#9cdec3", "M12 3l9 9-9 9-9-9 9-9Zm0 5 4 4-4 4-4-4 4-4Zm0 8v5");
const mountain = stamp("#b5d6ff", "M2 20l7-11 4 6 4-10 5 15H2Zm12-8 3 2 2-3");
const monument = stamp("#ffd68c", "M3 20h18M6 20v-7m4 7v-7m4 7v-7m4 7v-7M3 10l9-6 9 6H3Z");
const water = stamp(
  "#92e2ed",
  "M3 9c2.5 2.5 3.5 2.5 6 0s3.5-2.5 6 0 3.5 2.5 6 0M3 15c2.5 2.5 3.5 2.5 6 0s3.5-2.5 6 0 3.5 2.5 6 0",
);
const pin = stamp(
  "#b6da91",
  "M12 22S5 15.7 5 10a7 7 0 1 1 14 0c0 5.7-7 12-7 12Zm0-9a3 3 0 1 0 0-6 3 3 0 1 0 0 6Z",
);
const quiz = stamp(
  "#f5b9ec",
  "M4 5h16v12h-8l-4 3v-3H4V5Zm6 4a2 2 0 1 1 3 2c-1 .6-1 1-1 1.5m0 2h.01",
);
const icons: Readonly<Record<string, ReturnType<typeof stamp>>> = {
  world: globe,
  [currentWorldTargets]: globe,
  cities: city,
  [currentCityTargets]: city,
  castles: monument,
  wonders: monument,
  ancient: monument,
  capitals: city,
  capitols: monument,
  parliaments: monument,
  towers: city,
  stadiums: stadium,
  soccer: stadium,
  football: stadium,
  mountains: mountain,
  parks: mountain,
  lakes: water,
  beaches: water,
  vacations: water,
  bridges: stamp("#efaf93", "M2 17h20M5 17V7m14 10V7M5 8c3 6 11 6 14 0M9 14v3m6-3v3"),
  libraries: stamp("#d8b8f2", "M4 5h6l2 2 2-2h6v14h-6l-2 2-2-2H4V5Zm8 2v14"),
  daily: stamp(
    "#ffe695",
    "M4 6h16v15H4V6Zm0 5h16M8 3v5m8-5v5m-4 6 1 2 2 .2-1.5 1.5.3 2.1L12 19l-1.8.8.3-2.1L9 16.2l2-.2 1-2Z",
  ),
};

export function CourseHistoryIcon({ course }: { course: string }) {
  const themed = Object.hasOwn(icons, course) ? icons[course] : undefined;
  const icon = themed ?? (course.startsWith("trivia") ? quiz : pin);
  return (
    <span className="match-history-course-icon" style={{ color: icon.color }} aria-hidden="true">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={icon.path} />
      </svg>
    </span>
  );
}
