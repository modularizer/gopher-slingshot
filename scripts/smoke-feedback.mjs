/** Two local Chromium profiles exercise the real private receiver and SQLite receipt. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openFeedbackStore } from "./telemetry-collector/feedback-store.mjs";
import { feedbackServer } from "./telemetry-collector/feedback.mjs";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : "playwright");
const origin = "http://127.0.0.1:" + (process.env.FEEDBACK_SMOKE_PORT || "4186");
const port = Number(new URL(origin).port);
const temp = await mkdtemp(join(tmpdir(), "gopher-feedback-"));
const dbPath = join(temp, "feedback.sqlite");
const store = openFeedbackStore(dbPath);
const server = feedbackServer({ origins: new Set([origin]), store: () => store });
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const receiver = "http://127.0.0.1:" + server.address().port + "/feedback";
const web = fileURLToPath(new URL("../apps/web/", import.meta.url));
const vite = spawn(
  join(web, "node_modules", ".bin", "vite"),
  ["--host", "127.0.0.1", "--port", String(port), "--strictPort"],
  {
    cwd: web,
    env: { ...process.env, VITE_TEST_LEGACY_FEEDBACK: "1", VITE_FEEDBACK_URL: receiver },
    stdio: "ignore",
  },
);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: ["--no-sandbox"],
});

async function settings(disconnect = false) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 700 },
    reducedMotion: "reduce",
  });
  await ctx.route("**/*", (route) => {
    const address = route.request().url();
    return address.startsWith(origin + "/") || (!disconnect && address.startsWith(receiver + "/"))
      ? route.continue()
      : route.abort();
  });
  await ctx.routeWebSocket("**/*", (route) => route.close());
  await ctx.addInitScript(() => localStorage.setItem("gopher-guide-completed-v2", "yes"));
  const page = await ctx.newPage();
  await page.goto(origin + "/cities/world/5/easy/QA-FEEDBACK?solo=1");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Feedback", exact: true }).click();
  return { ctx, page };
}

try {
  let started = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    const response = await fetch(origin + "/").catch(() => undefined);
    if (response?.ok) {
      started = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert(started, "Vite did not start");
  const offline = await settings(true);
  await offline.page.getByRole("link", { name: "Report an issue on GitHub" }).waitFor();
  assert.equal(
    await offline.page.getByRole("button", { name: "Give feedback", exact: true }).count(),
    0,
  );
  await offline.ctx.close();

  const { ctx, page } = await settings();
  await page.getByRole("button", { name: "Give feedback", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Private feedback" });
  const recorded = [];
  page.on("request", (request) => {
    if (request.url() === receiver + "/reports" && request.method() === "POST")
      recorded.push(request.postDataJSON());
  });
  const send = form.getByRole("button", { name: "Send private feedback" });
  assert.equal(await send.isDisabled(), true);
  await form.getByRole("radio", { name: "Artwork: 4 out of 5" }).check();
  await form.getByRole("radio", { name: "Voice chat: 3 out of 5" }).check();
  await form.getByRole("radio", { name: "Skip Voice chat" }).check();
  await form.getByRole("radio", { name: "App performance: 2 out of 5" }).check();
  await form.getByRole("radio", { name: "Bugginess: 5 out of 5" }).check();
  await form.getByLabel("Comments (optional)").fill("Quick to join; globe worked well.");
  assert.deepEqual(recorded, []);
  if (process.env.SCREENSHOTS) {
    await page.screenshot({ path: join(process.env.SCREENSHOTS, "settings-feedback-survey.png") });
  }
  await send.click();
  await form.getByText("Saved.", { exact: true }).waitFor();
  const surveyId = await form.locator("code").textContent();
  const surveyStore = new DatabaseSync(dbPath, { readOnly: true });
  try {
    assert.deepEqual(
      {
        ...surveyStore
          .prepare(
            "SELECT category, summary, description, diagnostics, screenshot_jpeg FROM feedback_reports WHERE id = ?",
          )
          .get(surveyId),
      },
      {
        category: "other",
        summary: "Game feedback",
        description:
          "Artwork: 4/5\nApp performance: 2/5\nBugginess: 5/5\n\nQuick to join; globe worked well.",
        diagnostics: "{}",
        screenshot_jpeg: null,
      },
    );
  } finally {
    surveyStore.close();
  }
  await form.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Give feedback", exact: true }).click();
  await form.getByRole("button", { name: "Report an issue" }).click();
  await form.getByLabel("Category").selectOption("idea");
  await form.getByLabel("Summary").fill("Synthetic feedback test");
  await form.getByLabel("Details (optional)").fill("A test report, never opened publicly.");
  await form.getByLabel("Include basic diagnostics").check();
  await form.getByText("Display size", { exact: true }).waitFor();
  await form.getByLabel("Screenshot (optional)").setInputFiles({
    name: "test-screenshot.png",
    mimeType: "image/png",
    buffer: await page.screenshot(),
  });
  await form.getByRole("img", { name: "Screenshot attached to this report" }).waitFor();

  const failed = receiver + "/reports";
  let original;
  await page.route(failed, async (route) => {
    original = route.request().postData();
    await route.abort();
  });
  await form.getByRole("button", { name: "Send private feedback" }).click();
  await form.getByText(/No save receipt came back/).waitFor();
  assert.equal(await form.getByText("Saved.", { exact: true }).count(), 0);
  assert.equal(await form.getByLabel("Summary").inputValue(), "Synthetic feedback test");
  assert(original, "Expected a first submit attempt");
  await page.unroute(failed);
  const [sent] = await Promise.all([
    page.waitForRequest((request) => request.url() === failed && request.method() === "POST"),
    form.getByRole("button", { name: "Retry same report" }).click(),
  ]);
  assert.equal(sent.postData(), original, "Retry must not change bytes or receipt ID");
  await form.getByText("Saved.", { exact: true }).waitFor();
  const id = JSON.parse(original).id;
  assert.equal(await form.locator("code").textContent(), id);
  const stored = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const row = stored
      .prepare(
        "SELECT id, category, summary, diagnostics, length(screenshot_jpeg) AS screenshot_bytes FROM feedback_reports WHERE id = ?",
      )
      .get(id);
    assert.equal(row?.category, "idea");
    assert.equal(row?.summary, "Synthetic feedback test");
    assert(JSON.parse(row?.diagnostics ?? "{}").screen);
    assert(row?.screenshot_bytes > 0);
    assert.equal(stored.prepare("SELECT count(*) AS n FROM feedback_reports").get().n, 2);
  } finally {
    stored.close();
  }
  await ctx.close();
  console.log(
    "PASS: optional Settings survey saved only on submit, skipped areas omitted; legacy issue report with screenshot, redacted diagnostics, and byte-identical retry.",
  );
} finally {
  await browser.close();
  vite.kill();
  await new Promise((resolve) => server.close(resolve));
  store.close();
  await rm(temp, { recursive: true, force: true });
}
