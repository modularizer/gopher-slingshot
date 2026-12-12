/** Export review candidates to stdout without changing the game's standard content. */
import { resolve } from "node:path";
import { inspectPackBundle } from "../packages/asset-packs/format.ts";
import { materializeCourse, resolveGeography } from "../packages/asset-packs/geoContent.ts";
import { readInside } from "./asset-pack/files.mjs";

try {
  if (process.argv.length !== 3)
    throw new Error(
      "Usage: node --experimental-strip-types scripts/review-geography-pack.mjs <pack folder>",
    );
  const root = resolve(process.argv[2]);
  const members = await inspectPackBundle(
    async (path, limit) => new Uint8Array(await readInside(root, path, limit, false)).buffer,
  );
  const rows = resolveGeography(members.map(({ pack }) => pack));
  const candidates = members
    .filter(({ pack }) => pack.geography)
    .map(({ pack }) => ({
      id: pack.id,
      version: pack.version,
      license: pack.license,
      ...pack.geography,
      courses: pack.geography.courses.map((course) => ({
        ...course,
        resolved: materializeCourse(rows, pack.id, course),
      })),
    }));
  console.log(JSON.stringify({ reviewStatus: "unreviewed", candidates }, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
