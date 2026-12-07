/** Locate owner credentials without opening them or staging anything in Git. */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

export function ownerPaths(root, explicit, home = homedir()) {
  const config = join(home, ".config", "gopher-slingshot");
  const local = join(root, ".collector.pem");
  const standard = join(config, "collector.pem");
  const hidden = join(config, ".collector.pem");
  const selected = explicit
    ? resolve(explicit)
    : ([local, hidden, standard].find((path) => existsSync(path)) ?? standard);
  const inRepo = selected === local;
  if (inRepo) {
    const run = (args) => spawnSync("git", ["-C", root, ...args], { stdio: "ignore" }).status;
    // A tracked/staged secret must never be mounted as an ignored private credential.
    if (
      !existsSync(local) ||
      run(["ls-files", "--error-unmatch", "--", ".collector.pem"]) === 0 ||
      run(["check-ignore", "-q", "--", ".collector.pem"]) !== 0
    ) {
      throw new Error(
        "The checkout's .collector.pem must already exist, be ignored, and never be staged or tracked.",
      );
    }
  }
  const keyDirectory = inRepo ? config : dirname(selected);
  return { selected, inRepo, keyDirectory };
}
