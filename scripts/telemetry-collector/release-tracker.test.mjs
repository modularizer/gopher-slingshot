/** The collector, not an event payload or GitHub HEAD, verifies what is currently served. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { releaseStatus, verifiedRelease } from "./release-tracker.mjs";

const latest = "a".repeat(40);
const prior = "b".repeat(40);
const base = "https://example.test/game/";
const html = (revision) =>
  new Response(`<html><meta name="gopher-build-revision" content="${revision}" /></html>`, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
test("compares the loaded revision against only the verified deployed build", async () => {
  const result = await verifiedRelease(base, {
    fetcher: async (url, options) => {
      assert.equal(url.href, base + "street-view-lab/play-online.html");
      assert.equal(options.cache, "no-store");
      assert.equal(options.redirect, "error");
      return html(latest);
    },
  });
  assert.equal(releaseStatus(latest, result), "Current");
  assert.equal(releaseStatus(prior, result), "Update available");
  assert.equal(releaseStatus(undefined, result), "Not checked");
});
test("does not present stale or failed checks as current", async () => {
  const incorrect = await verifiedRelease(base, { fetcher: async () => html("not a commit") });
  assert.equal(releaseStatus(latest, incorrect), "Not checked · last check failed");
  const missing = await verifiedRelease(base, {
    fetcher: async () => new Response(null, { status: 404 }),
  });
  assert.equal(releaseStatus(latest, missing), "Not checked · last check failed");
  const oversized = await verifiedRelease(base, {
    fetcher: async () =>
      new Response("a".repeat(130 * 1024), { headers: { "Content-Type": "text/html" } }),
  });
  assert.equal(releaseStatus(latest, oversized), "Not checked · last check failed");
});
