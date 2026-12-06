/** Exercise the two-word entry point without a running Docker daemon. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";

const fake = `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
fs.appendFileSync(process.env.CALLS, JSON.stringify(args) + "\\n");
if (args[0] === "image") console.log("sha256:new");
if (args[0] === "container" && args[1] === "inspect") {
  if (process.env.MODE === "new") {
    console.error("Error: No such container");
    process.exitCode = 1;
  } else {
    const name = process.env.MODE === "foreign" ? "foreign" : "gopher-telemetry";
    console.log(JSON.stringify([{
      Config:{Image:name,Env:["GAME_URL=https://example.test/gopher/"]},
      Mounts:[{Name:"gopher-telemetry",Destination:"/data"}],
      Image: process.env.MODE === "current" ? "sha256:new" : "sha256:old",
      State: {Running:true}
    }]));
  }
}
`;

test("handles fresh setup, repeat calls and updates while retaining the volume", async () => {
  const temp = await mkdtemp(join(tmpdir(), "gopher-control-"));
  const log = join(temp, "calls.jsonl");
  try {
    await writeFile(join(temp, "docker"), fake, { mode: 0o700 });
    for (const scenario of ["new", "current", "upgrade", "foreign"]) {
      await writeFile(log, "");
      const env = { ...process.env, MODE: scenario, CALLS: log };
      delete env.GAME_URL;
      env.PATH = temp + delimiter + env.PATH;
      const result = spawnSync(process.execPath, ["control.mjs"], { env, encoding: "utf8" });
      const lines = (await readFile(log, "utf8")).trim().split("\n").map(JSON.parse);
      assert.equal(result.status, scenario === "foreign" ? 1 : 0, result.stderr);
      const launch = lines.find((args) => args[0] === "run");
      assert.equal(Boolean(launch), ["new", "upgrade"].includes(scenario));
      if (launch) assert(launch.includes("gopher-telemetry:/data"));
      if (scenario === "upgrade") {
        assert(launch.includes("GAME_URL=https://example.test/gopher/"));
        const remove = lines.find((args) => args[1] === "rm");
        assert.deepEqual(remove, ["container", "rm", "gopher-telemetry"]);
      }
      if (scenario === "foreign") assert.equal(lines.length, 1);
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("explicit feedback opt-in adds a second container on host loopback only", async () => {
  const temp = await mkdtemp(join(tmpdir(), "gopher-feedback-control-"));
  const log = join(temp, "calls.jsonl");
  try {
    await writeFile(join(temp, "docker"), fake, { mode: 0o700 });
    const env = {
      ...process.env,
      MODE: "new",
      CALLS: log,
      PATH: temp + delimiter + process.env.PATH,
      FEEDBACK_ENABLED: "1",
      FEEDBACK_ORIGINS: "https://example.test",
    };
    const result = spawnSync(process.execPath, ["control.mjs"], { env, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const calls = (await readFile(log, "utf8")).trim().split("\n").map(JSON.parse);
    const starts = calls.filter(([command]) => command === "run");
    assert.equal(starts.length, 2);
    assert.equal(starts[0].includes("-p"), false);
    assert.ok(starts[1].includes("127.0.0.1:7861:7861"));
    assert.ok(starts[1].includes("FEEDBACK_ORIGINS=https://example.test"));
    assert.ok(starts[1].includes("gopher-telemetry:/data"));
    assert.deepEqual(starts[1].slice(-2), ["node", "feedback.mjs"]);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
