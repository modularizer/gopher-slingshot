/** Bootstrap and lock creator packs with Node 22.12+; no package install required. */
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { manifestName } from "../packages/asset-packs/format.ts";
import { stampFolder } from "./asset-pack/drafts.mjs";
import { validateFolder } from "./asset-pack/files.mjs";

const examples = fileURLToPath(
  new URL("../apps/web/public/asset-packs/starter-bundle/", import.meta.url),
);
const agentGuide = fileURLToPath(new URL("../docs/pack-starter/AGENTS.md", import.meta.url));
const usage = `Usage (Node 22.12+):
  node --experimental-strip-types scripts/asset-pack.mjs init <new-folder> <pack-id> <prop|costume|bundle>
  node --experimental-strip-types scripts/asset-pack.mjs stamp <pack-folder>
  node --experimental-strip-types scripts/asset-pack.mjs verify <pack-folder>`;

async function init(destination, id, type) {
  const idPattern = /^[a-z][a-z0-9-]{0,32}$/u;
  if (!idPattern.test(id ?? "")) throw Error("Choose a lowercase pack ID, 1–33 characters.");
  if (!["prop", "costume", "bundle"].includes(type)) throw Error(usage);
  // Refuse even an empty existing directory: never overwrite someone's draft.
  await mkdir(destination);
  const source =
    type === "bundle"
      ? examples
      : join(examples, "packs", type === "prop" ? "starter-mischief" : "starter-wardrobe");
  for (const child of await readdir(source)) {
    await cp(join(source, child), join(destination, child), {
      recursive: true,
      errorOnExist: true,
      force: false,
    });
  }
  const manifest = join(destination, manifestName);
  const value = JSON.parse(await readFile(manifest, "utf8"));
  value.id = id;
  value.name = id
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
  value.version = "0.1.0";
  if (type === "bundle") {
    for (const [index, child] of value.packs.entries()) {
      const file = join(destination, child.path);
      const draft = JSON.parse(await readFile(file, "utf8"));
      draft.id = `${id}-${index + 1}`;
      await writeFile(file, JSON.stringify(draft, null, 2) + "\n");
    }
  }
  await writeFile(manifest, JSON.stringify(value, null, 2) + "\n");
  await cp(agentGuide, join(destination, "AGENTS.md"), { errorOnExist: true, force: false });
  await stampFolder(destination);
}

try {
  const args = process.argv.slice(2);
  const [command, path, id, type] = args;
  if (
    !path ||
    !["init", "stamp", "verify"].includes(command) ||
    args.length !== (command === "init" ? 4 : 2)
  )
    throw Error(usage);
  const folder = resolve(path);
  if (command === "init") await init(folder, id, type);
  if (command === "stamp") await stampFolder(folder);
  const { pack, packs, files, entries } = await validateFolder(folder);
  console.log(
    `Valid: ${pack.id}@${pack.version} · ${packs} pack(s) · ${entries} entries · ${files} files`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
