/** Node 22.12+: validate an unpacked creator pack without running any of its content. */
import { resolve } from "node:path";
import { validateFolder } from "./asset-pack/files.mjs";

try {
  if (process.argv.length !== 3)
    throw Error(
      "Usage: node --experimental-strip-types scripts/validate-asset-pack.mjs <pack folder>",
    );
  const root = resolve(process.argv[2]);
  const { pack, packs, entries, files } = await validateFolder(root);
  console.log(
    `Valid: ${pack.id}@${pack.version} · ${packs} pack(s) · ${entries} entries · ${files} files`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
