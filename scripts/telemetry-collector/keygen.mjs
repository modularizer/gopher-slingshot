/** Generate the owner key on its host; publish only the derived public PEM to the current main. */
import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, lstat, mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { keyFingerprint } from "./owner-envelope.mjs";

import { historyEnrollmentFile } from "./feedback-wire.mjs";
import { ownerPaths } from "./owner-paths.mjs";

const publicFile = "apps/web/src/feedback/collector-public.pem";
function inCheckout(directory) {
  for (let here = directory; ; here = dirname(here)) {
    if (existsSync(join(here, ".git"))) return true;
    if (dirname(here) === here) return false;
  }
}
function git(args, cwd) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr?.trim() || `git ${args[0]} failed.`);
  return result.stdout.trim();
}
async function localKey(privatePath) {
  try {
    const attributes = await lstat(privatePath);
    if (!attributes.isFile() || (attributes.mode & 0o077) !== 0)
      throw new Error("Existing private key must have mode 0600 or stricter; it was left alone.");
    return await readFile(privatePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    const { privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 3072,
      publicExponent: 0x10001,
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    await writeFile(privatePath, privateKey, { mode: 0o600, flag: "wx" });
    return privateKey;
  }
}

async function localEnrollment(path) {
  try {
    await writeFile(
      path,
      "HISTORY_ENROLLMENT_KEY=" + randomBytes(32).toString("base64url") + "\n",
      {
        flag: "wx",
        mode: 0o600,
      },
    );
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  const attrs = await lstat(path);
  if (!attrs.isFile() || (attrs.mode & 0o077) !== 0)
    throw new Error("Existing enrollment file must be a regular file with mode 0600 or stricter.");
  const enrollment = historyEnrollmentFile(await readFile(path, "utf8"));
  if (!enrollment) throw new Error("The existing enrollment file is invalid; it was left alone.");
  return enrollment;
}

try {
  process.umask(0o077);
  const root = git(["rev-parse", "--show-toplevel"], process.cwd());
  if (git(["symbolic-ref", "--short", "HEAD"], root) !== "main")
    throw new Error("Switch to the existing main branch first.");
  if (
    !/^git@github\.com:modularizer\/gopher-slingshot(?:\.git)?$|^https:\/\/github\.com\/modularizer\/gopher-slingshot(?:\.git)?$/i.test(
      git(["remote", "get-url", "origin"], root),
    )
  )
    throw new Error("Origin is not modularizer/gopher-slingshot.");
  if (git(["status", "--porcelain", "--", publicFile], root))
    throw new Error("The public PEM already has local edits. Review them before publishing a key.");
  git(["fetch", "origin", "main"], root);
  const pendingPublicOnly =
    git(["rev-list", "--count", "origin/main..HEAD"], root) === "1" &&
    git(["rev-parse", "HEAD^"], root) === git(["rev-parse", "origin/main"], root) &&
    git(["log", "-1", "--format=%s"], root) === "chore: pin private collector public key" &&
    git(["diff", "--name-only", "origin/main", "HEAD"], root) === publicFile;
  if (
    git(["rev-parse", "HEAD"], root) !== git(["rev-parse", "origin/main"], root) &&
    !pendingPublicOnly
  )
    throw new Error(
      "Local main is not at origin/main. Sync it yourself; no key or Git changes made.",
    );
  const paths = ownerPaths(root, process.argv[2] || process.env.COLLECTOR_PRIVATE_KEY_FILE);
  const path = paths.selected;
  if (!paths.inRepo && inCheckout(dirname(path)))
    throw new Error("Choose a private path outside Git.");
  await mkdir(paths.enrollmentDir, { recursive: true, mode: 0o700 });
  const directory = await realpath(paths.enrollmentDir);
  if (inCheckout(directory)) throw new Error("The private .env directory must be outside Git.");
  if (((await stat(directory)).mode & 0o077) !== 0)
    throw new Error(
      "The private .env directory must have mode 0700 or stricter; choose a dedicated directory.",
    );
  const privatePath = paths.inRepo ? path : join(directory, basename(path));
  if (basename(privatePath) === ".env") throw new Error("The private PEM cannot be named .env.");
  const publishedPath = join(root, publicFile);
  const previous = await readFile(publishedPath, "utf8");
  if (previous.includes("-----BEGIN PUBLIC KEY-----") && !existsSync(privatePath))
    throw new Error(
      "A collector key is already published, but its private key is missing here. Restore it; no replacement was created.",
    );
  const privateKey = createPrivateKey(await localKey(privatePath));
  const key = createPublicKey(privateKey);
  const pem = key.export({ type: "spki", format: "pem" });
  if (previous.includes("-----BEGIN PUBLIC KEY-----") && previous !== pem)
    throw new Error(
      "The existing published key does not match this private key; automatic rotation is disabled.",
    );
  const fingerprint = keyFingerprint(key.export({ type: "spki", format: "der" }));
  const enrollment = await localEnrollment(join(directory, ".env"));
  if (previous !== pem) {
    await writeFile(publishedPath, pem);
    await chmod(publishedPath, 0o644);
    git(["add", "--", publicFile], root);
    git(
      ["commit", "--only", "-m", "chore: pin private collector public key", "--", publicFile],
      root,
    );
    git(["push", "origin", "HEAD:refs/heads/main"], root);
    console.log("Pushed only the public PEM to main. GitHub Pages will build the updated game.");
  } else if (pendingPublicOnly) {
    git(["push", "origin", "HEAD:refs/heads/main"], root);
    console.log("Published the previously committed public PEM.");
  } else console.log("The same public key is already published on main.");
  console.log("Private key file (keep local; never publish): " + privatePath);
  console.log("Public key fingerprint (SHA-256, base64url): " + fingerprint);
  console.log("Run pnpm telemetry, then share this beta invite privately:");
  console.log("https://modularizer.github.io/gopher-slingshot/#playtest=" + enrollment);
} catch (error) {
  console.error("Collector key setup stopped:", error.message);
  process.exitCode = 1;
}
