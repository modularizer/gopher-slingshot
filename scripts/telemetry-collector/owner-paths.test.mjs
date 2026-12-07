/** Recognize an ignored moved PEM without admitting a tracked, staged, or unignored file. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ownerPaths } from "./owner-paths.mjs";

test("recognizes an existing ignored .collector.pem but keeps .env outside the checkout", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "owner-paths-"));
  const root = join(scratch, "repo");
  const home = join(scratch, "home");
  const local = join(root, ".collector.pem");
  const standard = join(home, ".config", "gopher-slingshot", "collector.pem");
  const env = join(home, ".config", "gopher-slingshot");
  try {
    execFileSync("git", ["init", "-q", root]);
    assert.equal(ownerPaths(root, undefined, home).selected, standard);
    await writeFile(local, "fixture only, not a key", { mode: 0o600 });
    assert.throws(() => ownerPaths(root, undefined, home), /ignored/);
    await writeFile(join(root, ".gitignore"), ".collector.pem\n");
    assert.deepEqual(ownerPaths(root, undefined, home), {
      selected: local,
      inRepo: true,
      enrollmentDir: env,
    });
    execFileSync("git", ["-C", root, "add", "-f", "--", ".collector.pem"]);
    assert.throws(() => ownerPaths(root, undefined, home), /never be staged or tracked/);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});
