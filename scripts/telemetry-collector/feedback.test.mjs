/** Synthetic private feedback wire tests; no network outside localhost and no user reports. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { feedbackOrigins, feedbackServer } from "./feedback.mjs";
import { openFeedbackStore } from "./feedback-store.mjs";
import { maxImageBytes, maxRequestBytes, sanitizeFeedback } from "./feedback-wire.mjs";

const origin = "https://test.example";
const image = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAGAAoDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAT/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCXAEj/2Q==",
  "base64",
);
const withMetadata = Buffer.concat([
  image.subarray(0, 2),
  Buffer.from("ffe10008455849460000", "hex"),
  image.subarray(2),
]);
const report = () => ({
  id: randomUUID(),
  category: "bug",
  summary: "Synthetic report",
  description: "Test.",
});
const headers = { Origin: origin, "Content-Type": "application/json" };

async function usingServer(options, callback) {
  const server = feedbackServer({ origins: new Set([origin]), ...options });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await callback("http://127.0.0.1:" + server.address().port);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

const post = (url, body) =>
  fetch(url + "/feedback/reports", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

test("server is off unless enabled; only explicit safe origins are allowed", () => {
  const { FEEDBACK_ENABLED: _, ...env } = process.env;
  const script = fileURLToPath(new URL("./feedback.mjs", import.meta.url));
  const off = spawnSync(process.execPath, [script], { env, encoding: "utf8", timeout: 2000 });
  assert.equal(off.status, 1);
  for (const value of [
    "*",
    "null",
    "https://test.example/path",
    "http://test.example",
    "https://test.example/",
  ]) {
    assert.throws(() => feedbackOrigins(value));
  }
  assert.deepEqual(
    feedbackOrigins("https://test.example, http://127.0.0.1:5173"),
    new Set([origin, "http://127.0.0.1:5173"]),
  );
});

test("validation rejects extra metadata and strips JPEG EXIF without breaking framing", () => {
  const sanitized = sanitizeFeedback({
    ...report(),
    screenshot: { mime: "image/jpeg", data: withMetadata.toString("base64") },
  });
  assert.ok(sanitized?.screenshot);
  assert.equal(sanitized.screenshot.includes(Buffer.from("EXIF")), false);
  assert.equal(sanitized.screenshot.readUInt16BE(0), 0xffd8);
  assert.equal(sanitized.screenshot.readUInt16BE(sanitized.screenshot.length - 2), 0xffd9);
  assert.equal(
    sanitizeFeedback({
      ...report(),
      description: "41.12345, -101.45678 127.0.0.1 https://local.test/ROOM room id=ABC123",
    }).description,
    "[removed] [removed] [removed] [removed]",
  );
  assert.ok(
    sanitizeFeedback({
      ...report(),
      diagnostics: {
        browser: "Chromium",
        platform: "iOS / iPadOS",
        screen: "Compact viewport",
        graphics: "3D scene ready",
        permissions:
          "Location: not granted yet; Camera: denied; Accelerometer: unknown; Gyroscope: allowed",
        build: "1f2a3b4",
      },
    }),
  );

  for (const invalid of [
    { ...report(), ip: "127.0.0.1" },
    { ...report(), diagnostics: { room: "PRIVATE-ROOM" } },
    { ...report(), diagnostics: { screen: "https://test.example/PRIVATE-ROOM" } },
    { ...report(), diagnostics: { browser: "10.12345, -96.54321" } },
    { ...report(), category: "unknown" },
    { ...report(), summary: "a".repeat(121) },
    { ...report(), description: "a".repeat(4001) },
    { ...report(), screenshot: { mime: "image/png", data: image.toString("base64") } },
    {
      ...report(),
      screenshot: { mime: "image/jpeg", data: image.subarray(0, -2).toString("base64") },
    },
    {
      ...report(),
      screenshot: {
        mime: "image/jpeg",
        data: Buffer.concat([image, Buffer.from("trailing")]).toString("base64"),
      },
    },
    {
      ...report(),
      screenshot: { mime: "image/jpeg", data: Buffer.alloc(maxImageBytes + 1).toString("base64") },
    },
  ])
    assert.equal(sanitizeFeedback(invalid), undefined);
});

test("only return a private receipt after durable save; retries do not create duplicate rows", async () => {
  const directory = await mkdtemp(join(tmpdir(), "gopher-private-feedback-"));
  const path = join(directory, "feedback.sqlite");
  const synthetic = {
    ...report(),
    diagnostics: { browser: "Chromium" },
    screenshot: { mime: "image/jpeg", data: withMetadata.toString("base64") },
  };
  let sink = openFeedbackStore(path);
  try {
    await usingServer({ store: () => sink }, async (url) => {
      const health = await fetch(url + "/feedback/capabilities", { headers: { Origin: origin } });
      assert.equal(health.status, 200);
      assert.equal(health.headers.get("cache-control"), "no-store");
      assert.equal(health.headers.get("access-control-allow-origin"), origin);
      assert.deepEqual(await health.json(), { feedback: true, version: 1, maxImageBytes });
      for (let attempt = 0; attempt < 2; attempt++) {
        const saved = await post(url, synthetic);
        assert.equal(saved.status, 200);
        assert.deepEqual(await saved.json(), { saved: true, id: synthetic.id });
        if (!attempt) {
          sink.close();
          sink = openFeedbackStore(path);
        }
      }
      assert.equal((await post(url, { ...synthetic, description: "Changed." })).status, 409);
      assert.equal((await fetch(url + "/feedback/reports", { headers })).status, 405);
      assert.equal(
        (await fetch(url + "/feedback/reports/" + synthetic.id, { headers })).status,
        404,
      );
      const local = new DatabaseSync(path, { readOnly: true });
      try {
        const rows = local
          .prepare("SELECT id, diagnostics, screenshot_jpeg FROM feedback_reports")
          .all();
        assert.equal(rows.length, 1);
        assert.equal(rows[0].id, synthetic.id);
        assert.equal(rows[0].diagnostics, '{"browser":"Chromium"}');
        assert.equal(Buffer.from(rows[0].screenshot_jpeg).includes(Buffer.from("EXIF")), false);
      } finally {
        local.close();
      }
    });
  } finally {
    sink.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("require exact CORS, bound request sizes and rates, and withhold receipt when storage fails", async () => {
  const badStore = () => {
    throw new Error("Simulated full disk");
  };
  await usingServer({ store: badStore, postLimit: 2 }, async (url) => {
    for (const headers of [{ Origin: "https://else.example" }, {}]) {
      const denied = await fetch(url + "/feedback/capabilities", { headers });
      assert.equal(denied.status, 403);
      assert.equal(denied.headers.get("access-control-allow-origin"), null);
    }
    assert.equal((await fetch(url + "/feedback/capabilities", { headers })).status, 503);
    const preflight = await fetch(url + "/feedback/reports", {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
    const large = await new Promise((resolve, reject) => {
      const client = request(
        url + "/feedback/reports",
        {
          method: "POST",
          headers: { ...headers, "Content-Length": maxRequestBytes + 1 },
        },
        resolve,
      );
      client.on("error", reject);
      client.end();
    });
    assert.equal(large.statusCode, 413);
    large.resume();
    const failed = await post(url, report());
    assert.equal(failed.status, 503);
    assert.deepEqual(await failed.json(), { error: "Feedback storage is unavailable." });
    assert.equal((await post(url, report())).status, 503);
    assert.equal((await post(url, report())).status, 429);
  });
});
