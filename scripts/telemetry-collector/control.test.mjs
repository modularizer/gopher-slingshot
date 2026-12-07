/** Exercise the two-word entry point without a running Docker daemon. */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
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
      HostConfig: { PortBindings: {"7860/tcp": [{HostIp:"127.0.0.1", HostPort:"7860"}]} },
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
      const result = spawnSync(process.execPath, ["control.mjs", "--no-open"], {
        env,
        encoding: "utf8",
      });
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
      LEGACY_DEV_FEEDBACK: "1",
      FEEDBACK_ORIGINS: "https://example.test",
    };
    const result = spawnSync(process.execPath, ["control.mjs", "--no-open"], {
      env,
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    const calls = (await readFile(log, "utf8")).trim().split("\n").map(JSON.parse);
    const starts = calls.filter(([command]) => command === "run");
    assert.equal(starts.length, 2);
    assert.ok(starts[0].includes("127.0.0.1:7860:7860"));
    assert.equal(starts[0].includes("127.0.0.1:7861:7861"), false);
    assert.ok(starts[1].includes("127.0.0.1:7861:7861"));
    assert.ok(starts[1].includes("FEEDBACK_ORIGINS=https://example.test"));
    assert.ok(starts[1].includes("gopher-telemetry:/data"));
    assert.deepEqual(starts[1].slice(-2), ["node", "feedback.mjs"]);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test(
  "pnpm telemetry opens the dashboard after the readiness check",
  { skip: process.platform !== "linux", timeout: 25_000 },
  async () => {
    const temp = await mkdtemp(join(tmpdir(), "gopher-open-dashboard-"));
    const server = createServer((req, res) => {
      assert.equal(req.url, "/health");
      res.end("gopher-telemetry-dashboard");
    });
    try {
      await writeFile(join(temp, "docker"), fake, { mode: 0o700 });
      const log = join(temp, "calls.jsonl");
      const opened = join(temp, "opened");
      await writeFile(join(temp, "xdg-open"), '#!/bin/sh\nprintf "%s" "$1" > "$OPENED"\n', {
        mode: 0o700,
      });
      server.listen(7860, "127.0.0.1");
      await once(server, "listening");
      // No active handles on the first probe: the old top-level await exited with code 13.
      const stall = join(temp, "stall-first-health.mjs");
      await writeFile(
        stall,
        `
        const realFetch = globalThis.fetch;
        let requests = 0;
        globalThis.fetch = (...args) => ++requests === 1 ? new Promise(() => {}) : realFetch(...args);
      `,
      );
      const child = spawn(process.execPath, ["--import", stall, "control.mjs"], {
        env: {
          ...process.env,
          MODE: "new",
          CALLS: log,
          OPENED: opened,
          DISPLAY: ":test",
          PATH: temp + delimiter + process.env.PATH,
        },
        stdio: "ignore",
      });
      const [code] = await once(child, "exit");
      assert.equal(code, 0);
      let url;
      for (let attempt = 0; attempt < 20 && !url; attempt++) {
        url = await readFile(opened, "utf8").catch(() => undefined);
        if (!url) await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.equal(url, "http://127.0.0.1:7860/");
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await rm(temp, { recursive: true, force: true });
    }
  },
);

test("mounts the local invitation read-only without passing its contents to Docker", async () => {
  const temp = await mkdtemp(join(tmpdir(), "gopher-owner-control-"));
  const log = join(temp, "calls.jsonl");
  const keyPath = join(temp, "collector.pem");
  const invitePath = join(temp, ".env");
  const invite = "x".repeat(43);
  try {
    await writeFile(join(temp, "docker"), fake, { mode: 0o700 });
    await writeFile(keyPath, "fixture key", { mode: 0o600 });
    await writeFile(invitePath, "HISTORY_ENROLLMENT_KEY=" + invite + "\n", { mode: 0o600 });
    const env = {
      ...process.env,
      MODE: "new",
      CALLS: log,
      PATH: temp + delimiter + process.env.PATH,
      COLLECTOR_PRIVATE_KEY_FILE: keyPath,
    };
    for (const key of ["HISTORY_ENROLLMENT_KEY", "FEEDBACK_ENABLED", "LEGACY_DEV_FEEDBACK"])
      delete env[key];
    const result = spawnSync(process.execPath, ["control.mjs", "--no-open"], {
      env,
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    const output = await readFile(log, "utf8");
    assert(!output.includes(invite));
    assert(!output.includes("7861:7861"));
    const command = output
      .trim()
      .split("\n")
      .map(JSON.parse)
      .find(([cmd]) => cmd === "run");
    assert(
      command.includes(`type=bind,src=${keyPath},dst=/run/secrets/gopher-collector.pem,readonly`),
    );
    assert(
      command.includes(`type=bind,src=${invitePath},dst=/run/secrets/gopher-enrollment,readonly`),
    );
    assert(!command.includes("HISTORY_ENROLLMENT_KEY"));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
