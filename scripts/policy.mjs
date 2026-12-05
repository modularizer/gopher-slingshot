/** Reject missing source headers, oversized modules and common guard bypasses. */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const violations = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (["node_modules", "dist", "coverage"].includes(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (/\.(ts|tsx)$/.test(path)) {
      const source = await readFile(path, "utf8");
      if (!source.startsWith("/**")) violations.push(path + ": missing purpose header");
      if (source.split("\n").length > 401) violations.push(path + ": exceeds 400 lines");
      if (/(?:@ts-ignore|@ts-nocheck|eslint-disable)/.test(source))
        violations.push(path + ": guard bypass");
    }
  }
}
await walk("apps");
await walk("packages");
if (violations.length) {
  console.error(violations.join("\n"));
  process.exitCode = 1;
}
