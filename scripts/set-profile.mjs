import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { makePacket } from "../apps/web/public/street-view-lab/credentials.mjs";

const target = new URL("../apps/web/public/street-view-lab/deployment.mjs", import.meta.url);
const temp = new URL(".deployment-" + process.pid + ".tmp", target);
const slot = /^export const checksum = "[A-Za-z0-9_.-]*";$/m;

async function main() {
  if (!process.stdin.isTTY || process.argv.length !== 2)
    throw new Error("Run this command in an interactive terminal, without arguments.");
  const original = await readFile(target, "utf8");
  if (!slot.test(original)) throw new Error("The expected config slot was not found.");
  const muted = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const reader = createInterface({
    input: process.stdin,
    output: muted,
    terminal: true,
  });
  const cancel = new AbortController();
  reader.on("SIGINT", () => cancel.abort());
  async function ask(prompt) {
    process.stderr.write(prompt);
    try {
      return await reader.question("", { signal: cancel.signal });
    } finally {
      process.stderr.write("\n");
    }
  }
  let packed;
  try {
    const input = await ask("Google test key (hidden): ");
    const first = await ask("Random passphrase, 14+ characters (hidden): ");
    const again = await ask("Repeat passphrase (hidden): ");
    if (first !== again) throw new Error("Passphrases did not match. Nothing changed.");
    packed = await makePacket(input, first);
  } finally {
    reader.close();
  }
  try {
    await writeFile(
      temp,
      original.replace(slot, "export const checksum = " + JSON.stringify(packed) + ";"),
      { flag: "wx", mode: 0o600 },
    );
    await rename(temp, target);
  } finally {
    await rm(temp, { force: true });
  }
  process.stderr.write("Updated the local profile. Nothing was committed.\n");
}
main().catch((error) => {
  const message =
    error?.name === "AbortError"
      ? "Canceled. Nothing changed."
      : error instanceof Error
        ? error.message
        : "Setup failed.";
  process.stderr.write(message + "\n");
  process.exitCode = 1;
});
