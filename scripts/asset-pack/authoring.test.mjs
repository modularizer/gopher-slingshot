/** Test the exact commands an agent runs, without installing app dependencies. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../asset-pack.mjs", import.meta.url));
const run = (...args) =>
  execFileSync(process.execPath, ["--experimental-strip-types", cli, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
const rejected = (message) => (error) => Number(error.status) === 1 && message.test(error.stderr);
async function temporary(action) {
  const root = await mkdtemp(join(tmpdir(), "gopher-agent-kit-"));
  try {
    await action(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("all three init templates immediately validate and include instructions", async () => {
  await temporary(async (root) => {
    for (const type of ["prop", "costume", "bundle"]) {
      const folder = join(root, type);
      assert.match(run("init", folder, "my-" + type, type), /Valid/);
      assert.match(run("verify", folder), /Valid/);
      assert.match(await readFile(join(folder, "AGENTS.md"), "utf8"), /do not edit the game/i);
      assert.throws(() => run("init", folder, "my-" + type, type), rejected(/EEXIST/));
    }
  });
});

test("one stamp locks new references bottom-up and never rewrites on invalid input", async () => {
  await temporary(async (root) => {
    const folder = join(root, "bundled");
    run("init", folder, "night-test", "bundle");
    const parent = join(folder, "gopher-pack.json");
    const manifest = JSON.parse(await readFile(parent, "utf8"));
    const child = join(folder, manifest.packs[0].path);
    const wardrobe = JSON.parse(await readFile(child, "utf8"));
    wardrobe.name = "A renamed wardrobe";
    wardrobe.files = wardrobe.files.map(({ path, kind }) => ({ path, kind }));
    await writeFile(child, JSON.stringify(wardrobe));
    delete manifest.packs[0].sha256;
    await writeFile(parent, JSON.stringify(manifest));
    assert.throws(() => run("verify", folder), rejected(/sha256/i));
    assert.match(run("stamp", folder), /3 pack/);
    const first = await readFile(parent, "utf8");
    run("stamp", folder);
    assert.equal(await readFile(parent, "utf8"), first);
    wardrobe.files[0].path = "../bad.glb";
    const bad = JSON.stringify(wardrobe);
    await writeFile(child, bad);
    assert.throws(() => run("stamp", folder), rejected(/path/i));
    assert.equal(await readFile(parent, "utf8"), first);
    assert.equal(await readFile(child, "utf8"), bad);
  });
});
