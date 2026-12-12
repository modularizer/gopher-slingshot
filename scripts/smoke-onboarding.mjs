/** Optional cross-browser stress checks for fresh sessions, permissions, and the lobby. */
import { mkdir } from "node:fs/promises";
import { join as pathJoin } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { useOnboardingRelay } from "./onboarding-transport-fixture.mjs";
import { sharedAimCases } from "./smoke-shared-aim.mjs";
import qrCode from "../apps/web/src/vendor/qrcode-generator.min.mjs";

const playwright = process.env.PLAYWRIGHT_MODULE;
const { chromium, firefox, webkit } = await import(
  playwright ? pathToFileURL(playwright).href : "playwright"
);
const screenshotDir = process.env.SCREENSHOTS;
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });

const root = process.env.GAME_URL ?? "http://127.0.0.1:4173/";
const url = (suffix = "") => root + suffix;
const personal = "me/world/5/easy/QAPERM?solo=1";
const preset = "cities/world/5/easy/QALAYOUT?solo=1";
const uaAndroid =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36";
const uaApple =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1";
const cases = [];
const record = (name, test) => cases.push({ name, test });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const shown = async (loc, timeout = 9000) => await loc.waitFor({ state: "visible", timeout });
const errors = [];
const rows = [];
const viewport = (width, height) => ({ width, height });
const context = async (browser, cfg = {}, size = viewport(390, 844), mobile = true) => {
  const ctx = await browser.newContext({
    viewport: size,
    hasTouch: mobile,
    ...(mobile && {
      userAgent:
        (cfg.apple ? uaApple + (cfg.google ? " GSA/353.0.744 Mobile" : "") : uaAndroid) +
        (cfg.embedded ?? ""),
    }),
    isMobile: mobile && browser.browserType().name() !== "firefox",
    reducedMotion: "reduce",
    ...(cfg.noWorker && { serviceWorkers: "block" }),
    deviceScaleFactor: 1,
  });
  // Rooms use local solo profiles with synthetic device readings and no real permissions prompt.
  await ctx.addInitScript(
    (cfg) => {
      Object.defineProperty(navigator, "maxTouchPoints", {
        configurable: true,
        value: cfg.mobile ? 5 : 0,
      });
      const test = (window.__qa = {
        geo: 0,
        watches: 0,
        cleared: 0,
        camera: 0,
        motion: 0,
        location: cfg.location ?? "ok",
        positionPermission: cfg.location === "denied" ? "denied" : "prompt",
        cameraPermission: "denied",
        motionAllowed: cfg.motionAllowed ?? true,
        pulse: cfg.pulse ?? true,
      });
      if (cfg.overrideGeo !== false) {
        let pending = false;
        const locate = (success, failure, options) => {
          test.geo++;
          test.highAccuracy = options?.enableHighAccuracy;
          if (cfg.stickyLocation && pending) return;
          pending = true;
          if (test.location === "never") return;
          setTimeout(() => {
            pending = false;
            if (test.location === "denied") failure({ code: 1, message: "Denied by QA" });
            else if (test.location === "timeout") failure({ code: 3, message: "No fix" });
            else
              success({
                coords: cfg.coords ?? { latitude: 44.06, longitude: -121.31, accuracy: 6 },
              });
          }, 80);
        };
        const fakeGeo = {
          getCurrentPosition: locate,
          watchPosition(...args) {
            test.watches++;
            locate(...args);
            return test.watches;
          },
          clearWatch() {
            test.cleared++;
            pending = false;
          },
        };
        Object.defineProperty(navigator, "geolocation", { configurable: true, value: fakeGeo });
        Object.defineProperty(navigator, "permissions", {
          configurable: true,
          value: {
            query: async ({ name }) => ({
              state: name === "geolocation" ? test.positionPermission : test.cameraPermission,
              addEventListener() {},
              removeEventListener() {},
            }),
          },
        });
      }
      const devices = {
        addEventListener() {},
        removeEventListener() {},
        enumerateDevices: async () => [],
        getUserMedia: async () => {
          test.camera++;
          if (cfg.liveCamera) {
            await new Promise((resolve) => setTimeout(resolve, 120));
            const track = Object.assign(new EventTarget(), {
              readyState: "live",
              enabled: true,
              stop() {},
            });
            return { getTracks: () => [track], getVideoTracks: () => [track] };
          }
          throw new DOMException("Denied by QA", "NotAllowedError");
        },
      };
      Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: devices });
      if (cfg.motion === "absent" || !cfg.motion)
        Object.defineProperty(window, "DeviceOrientationEvent", {
          configurable: true,
          value: undefined,
        });
      else {
        class QAMotion extends Event {}
        if (cfg.apple)
          QAMotion.requestPermission = async () => {
            test.motion++;
            if (cfg.liveCamera && test.motionAllowed) {
              // Safari can deliver all three events as a system prompt closes.
              test.cameraPermission = "granted";
              document.dispatchEvent(new Event("visibilitychange"));
              window.dispatchEvent(new Event("pageshow"));
              window.dispatchEvent(new Event("focus"));
            }
            return test.motionAllowed ? "granted" : "denied";
          };
        Object.defineProperty(window, "DeviceOrientationEvent", {
          configurable: true,
          value: QAMotion,
        });
        setInterval(() => {
          if (!test.pulse || (cfg.apple && (test.motion === 0 || !test.motionAllowed))) return;
          const event = new Event("deviceorientation");
          for (const [key, value] of Object.entries({
            alpha: 33,
            beta: 30,
            gamma: 0,
            absolute: true,
            webkitCompassHeading: 327,
          }))
            Object.defineProperty(event, key, { value });
          window.dispatchEvent(event);
        }, 125);
      }
    },
    { ...cfg, mobile },
  );
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.setDefaultTimeout(12000);
  return { ctx, page };
};
const read = (page) => page.evaluate(() => ({ ...window.__qa }));
const guide = (page) => page.locator(".guide-dialog[open]");
const skipGuide = async (page) => {
  await shown(guide(page));
  await guide(page).getByRole("button", { name: "I’ve got it" }).click();
  await guide(page).waitFor({ state: "hidden" });
};
const start = (page) => page.getByRole("button", { name: "Start game", exact: true });
const assertLayout = async (page, loc) => {
  for (let attempt = 0; ; attempt++) {
    try {
      await loc.scrollIntoViewIfNeeded({ timeout: 2400 });
      break;
    } catch (e) {
      if (attempt === 2) throw Error(`${loc.toString()}: ${e.message}`);
    }
  }
  const dims = await loc.evaluate((el) => {
    const b = el.getBoundingClientRect();
    const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return {
      x: b.x,
      right: b.right,
      y: b.y,
      bottom: b.bottom,
      height: b.height,
      w: innerWidth,
      h: innerHeight,
      doc: document.documentElement.scrollWidth,
      hit: el.contains(hit),
    };
  });
  assert(
    dims.doc <= dims.w + 1 && dims.x >= 0 && dims.right <= dims.w + 1 && dims.hit,
    JSON.stringify(dims),
  );
  return dims;
};
sharedAimCases({ record, context, url, shown, start });
const only = process.env.CASE ? new RegExp(process.env.CASE) : /.*/;
for (const [name, w, h] of [
  ["compact", 320, 568],
  ["android", 360, 640],
  ["iphone", 390, 844],
  ["large", 430, 932],
  ["landscape", 844, 390],
  ["tablet", 768, 1024],
  ["desktop", 1280, 800],
]) {
  record("layout " + name + " " + w + "×" + h, async (browser) => {
    const { ctx, page } = await context(
      browser,
      { apple: name === "iphone" },
      viewport(w, h),
      name !== "desktop",
    );
    try {
      await page.goto(url());
      await shown(guide(page));
      await assertLayout(page, guide(page).getByRole("button", { name: "I’ve got it" }));
      assert.equal((await read(page)).geo, 0);
      await skipGuide(page);
      const join = page.getByRole("button", { name: "Join room", exact: true });
      assert(await join.isDisabled());
      await page.getByLabel("Room code").fill("TEST");
      assert(await join.isEnabled());
      await assertLayout(page, join);
      const qr = page.getByRole("button", { name: "Game homepage QR code" });
      await assertLayout(page, qr);
      await page.reload();
      await shown(page.getByRole("heading", { name: "Gopher Slingshot", exact: true }));
      assert.equal(await guide(page).count(), 0, "Guide came back after dismissal and reload");
      await page.goto(url(preset));
      await shown(start(page), 14000);
      await assertLayout(page, start(page));
      const course = page.locator(".course-trigger");
      await assertLayout(page, course);
      assert.equal(
        await course.locator(".course-trigger-current").evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects().length;
        }),
        1,
        "The default course name wraps inside the picker",
      );
      await course.click();
      const modal = page.locator(".course-sheet[open]");
      await shown(modal);
      const card = modal.getByRole("button").filter({ hasText: "Standard" }).first();
      await assertLayout(page, card);
      await card.click();
      assert.equal((await read(page)).geo, 0);
      assert.equal((await read(page)).camera, 0);
      if (screenshotDir) {
        const filename = `${browser.browserType().name()}-${name}.png`;
        try {
          await page.screenshot({ path: pathJoin(screenshotDir, filename), fullPage: true });
        } catch {
          console.warn(`Could not capture ${filename}`);
        }
      }
      return "guide, join, lobby, course chooser; zero GPS or camera requests";
    } finally {
      await ctx.close();
    }
  });
}
record("Objective first in five skimmable guide steps at 320px", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(320, 568));
  try {
    await page.goto(url());
    const modal = guide(page);
    await shown(modal);
    for (const [index, title] of [
      "Meet Jerry",
      "Land close to the target",
      "East and west loop",
      "Tokyo is south. Aim northwest.",
      "Aim your shot",
      "Pull. Lock. Launch.",
    ].entries()) {
      await shown(modal.getByRole("heading", { name: title, exact: true }));
      const bullets = modal.locator(".guide-copy");
      if (index === 0) {
        await shown(modal.getByText(/Welcome to Gopher Slingshot/));
        assert.equal(await modal.locator('.guide-lesson[data-kind="welcome"] details').count(), 0);
        await shown(modal.getByRole("button", { name: "Watch the video" }));
      } else {
        assert.equal(
          await bullets.getByRole("listitem").count(),
          index === 1 || index >= 4 ? 3 : 2,
        );
        assert(
          await bullets.evaluate(
            (element) => parseFloat(getComputedStyle(element).fontSize) >= 16.9,
          ),
        );
      }
      if (index === 1) {
        await shown(modal.getByText("Step 1 of 5"));
        await shown(bullets.getByText(/Paris or Tokyo/));
        const art = modal.getByRole("img", { name: /shot traced across the globe/ });
        await shown(art);
        await art.evaluate((image) => image.decode());
        assert(
          await modal.getByRole("button", { name: "Next", exact: true }).evaluate((button) => {
            const dialog = button.closest("dialog");
            const bottom = dialog.getBoundingClientRect().bottom;
            return button.getBoundingClientRect().bottom <= bottom;
          }),
          "the objective's Next button fits without scrolling at 320 × 568",
        );
      }
      if (index === 3) {
        await shown(
          bullets.getByText(/Quick tip: In the Northern Hemisphere, long shots.*more north/),
        );
        const compare = modal.getByRole("button", { name: "Compare due west" });
        await compare.click();
        assert.equal(await compare.getAttribute("aria-pressed"), "true");
        await shown(modal.getByRole("img", { name: /due-west route misses Tokyo/i }));
      }
      if (index >= 4) {
        await page.waitForFunction(() => {
          const images = Array.from(
            document.querySelectorAll(".guide-dialog[open] .guide-play-photo img"),
          );
          return (
            images.length === 2 && images.every((image) => image.complete && image.naturalWidth > 0)
          );
        });
      }
      if (screenshotDir)
        await page.screenshot({ path: pathJoin(screenshotDir, `guide-step-${index + 1}.png`) });
      const next = modal.locator(".guide-lesson:not([hidden]) .guide-actions button").last();
      await assertLayout(page, next);
      await next.click();
    }
    await shown(modal.getByRole("heading", { name: "Ready to play?" }));
    await shown(modal.getByRole("button", { name: "FAQ", exact: true }));
    await shown(modal.getByRole("button", { name: "Watch the video" }));
    const play = modal.getByRole("button", { name: "Continue to game" });
    const centered = await play.evaluate((element) => {
      const button = element.getBoundingClientRect();
      const dialog = element.closest("dialog").getBoundingClientRect();
      return Math.abs(button.x + button.width / 2 - dialog.x - dialog.width / 2) < 2;
    });
    assert.equal(centered, true);
    await play.click();
    assert.equal(await modal.count(), 0);
    return "globe examples fit at 320px, and a separate centered step offers FAQ, video and play";
  } finally {
    await ctx.close();
  }
});

record("Guide mirrors the polar lesson for a known Southern Hemisphere", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(320, 568));
  try {
    await ctx.addInitScript(() => sessionStorage.setItem("gopher-guide-hemisphere-v1", "south"));
    await page.goto(url());
    const modal = guide(page);
    const next = modal.getByRole("button", { name: "Next", exact: true });
    await modal.getByRole("button", { name: "Read the guide" }).click();
    await next.click();
    const south = modal.getByRole("button", { name: "Southern Hemisphere", exact: true });
    assert.equal(await south.getAttribute("aria-pressed"), "true");
    await shown(modal.getByRole("img", { name: /latitude ring circles the South Pole/ }));
    await modal.getByRole("button", { name: "Northern Hemisphere", exact: true }).click();
    await shown(modal.getByRole("img", { name: /latitude ring circles the North Pole/ }));
    await south.click();
    await next.click();
    await shown(modal.getByRole("heading", { name: "Sydney is north. Aim southeast." }));
    assert.equal(await modal.getByText(/Cape Town → Sydney/).count(), 1);
    await shown(modal.getByText(/Since you’re in the Southern Hemisphere, long shots.*more south/));
    await modal.getByRole("button", { name: "Compare due east" }).click();
    await shown(modal.getByRole("img", { name: /due-east route misses Sydney/i }));
    assert.equal((await read(page)).geo, 0);
    if (screenshotDir) await page.screenshot({ path: pathJoin(screenshotDir, "guide-south.png") });
    return "reads the coarse saved side, mirrors the illustrations, and never requests GPS";
  } finally {
    await ctx.close();
  }
});

for (const { name, saved, tip } of [
  {
    name: "equator",
    saved: "equator-south",
    tip: /Since you’re near the equator, aiming due east or west/,
  },
  {
    name: "north",
    saved: "north",
    tip: /Since you’re in the Northern Hemisphere, long shots.*more north/,
  },
]) {
  record(`Guide shows the ${name} tip for a known location`, async (browser) => {
    const { ctx, page } = await context(browser, {}, viewport(320, 568));
    try {
      await ctx.addInitScript(
        (value) => sessionStorage.setItem("gopher-guide-hemisphere-v1", value),
        saved,
      );
      await page.goto(url());
      const modal = guide(page);
      const next = modal.getByRole("button", { name: "Next", exact: true });
      await modal.getByRole("button", { name: "Read the guide" }).click();
      await next.click();
      await next.click();
      await shown(modal.getByText(tip));
      await assertLayout(page, next);
      assert.equal((await read(page)).geo, 0);
      return "personalizes the tip without requesting GPS";
    } finally {
      await ctx.close();
    }
  });
}

record("Guide greets and offers an optional narrated video", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(320, 568));
  try {
    const media = [];
    page.on("request", (request) => {
      if (/guide-tour|guide_greeting/.test(request.url())) media.push(request.url());
    });
    await page.goto(url());
    const modal = guide(page);
    await shown(modal.getByText(/Welcome to Gopher Slingshot/));
    const video = modal.locator("video");
    await video.waitFor({ state: "attached" });
    await page.waitForFunction(() => {
      const player = document.querySelector(".guide-dialog video");
      return player?.paused && player.buffered.length > 0;
    });
    assert(media.some((request) => /guide-tour\.mp4/.test(request)));
    assert.equal(await video.isVisible(), false);
    const preloaded = await video.elementHandle();
    await Promise.all([
      page.waitForRequest((request) => request.url().endsWith("/guide_greeting.mp3")),
      modal.getByRole("button", { name: "Enable game audio" }).click(),
    ]);
    await modal.getByRole("button", { name: "Watch the video" }).click();
    await shown(video);
    assert(await video.evaluate((element, before) => element === before, preloaded));
    await shown(modal.getByRole("heading", { name: "Watch a round" }));
    assert.match(await video.getAttribute("src"), /guide-tour\.mp4(?:\?.*)?$/);
    assert.equal(await video.locator("track[default]").getAttribute("srclang"), "en");
    await page.waitForFunction(() => {
      const track = document.querySelector(".guide-walkthrough track[default]")?.track;
      return track?.cues?.length > 0;
    });
    const opening = await video
      .locator("track[default]")
      .evaluate((element) => [...element.track.cues].slice(0, 7).map((cue) => cue.text));
    assert.match(opening[0], /Frank/);
    assert.match(opening[1], /Launch a gopher.*real.*Paris or Tokyo/s);
    assert.match(opening[2], /more points/);
    assert.match(opening[3], /East and west follow circles/);
    assert.match(opening[4], /gopher flies straight/);
    const duration = await video.evaluate((element) => element.duration);
    assert(duration >= 23 && duration <= 25, "expects the approved 24-second intro");
    assert.equal(
      await video.evaluate((element) => element.getBoundingClientRect().right <= innerWidth),
      true,
    );
    await modal.getByRole("button", { name: "Read the guide" }).click();
    await shown(modal.getByRole("heading", { name: "Land close to the target" }));
    assert.equal(await modal.locator("video").count(), 0);
    return "the hidden player buffers before the tap and keeps its buffer when revealed";
  } finally {
    await ctx.close();
  }
});

record("Idle guide announces and autoplays muted when required", async (browser) => {
  const { ctx, page } = await context(browser);
  try {
    await ctx.addInitScript(() => {
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        if (this instanceof HTMLVideoElement && !this.muted)
          return Promise.reject(new DOMException("Gesture required", "NotAllowedError"));
        return play.call(this);
      };
    });
    await page.goto(url());
    const modal = guide(page);
    await shown(modal.getByRole("button", { name: "Watch the video" }));
    await shown(modal.getByText("Okay, here goes!", { exact: true }), 10_000);
    const movie = modal.getByLabel("Captioned Gopher Slingshot walkthrough");
    await shown(movie, 5_000);
    await page.waitForFunction(() => {
      const video = document.querySelector(".guide-walkthrough");
      return video?.muted && !video.paused && video.currentTime > 0;
    });
    assert.equal(await movie.locator('track[kind="captions"][default]').count(), 1);
    assert.equal(await modal.getByRole("button", { name: "I’ve got it" }).count(), 1);
    return "waits on Jerry, uses captions and muted fallback, leaves Skip available";
  } finally {
    await ctx.close();
  }
});

record("Guide autoplay continues after an audio-control tap", async (browser) => {
  const { ctx, page } = await context(browser, { apple: false });
  try {
    await page.goto(url());
    const modal = guide(page);
    await shown(modal.getByRole("heading", { name: "Meet Jerry" }));
    await modal.locator("[data-scene-audio-toggle]").click();
    await shown(modal.getByText("Okay, here goes!", { exact: true }), 10_500);
    await page.waitForFunction(() => {
      const video = document.querySelector(".guide-walkthrough");
      return video && !video.paused && video.currentTime > 0.1;
    });
    return "turning the sound on or off does not cancel the automatic handoff";
  } finally {
    await ctx.close();
  }
});

record("Choosing the written guide cancels welcome autoplay", async (browser) => {
  const { ctx, page } = await context(browser);
  try {
    await page.goto(url());
    const modal = guide(page);
    await modal.getByRole("button", { name: "Read the guide" }).click();
    await modal.getByRole("button", { name: "Back", exact: true }).click();
    await shown(modal.getByRole("button", { name: "Watch the video" }));
    await pause(8_600);
    assert.equal(await modal.getByRole("region", { name: "Video tutorial" }).count(), 0);
    await shown(modal.getByRole("button", { name: "Read the guide" }));
    return "does not autoplay on return from an explicit selection";
  } finally {
    await ctx.close();
  }
});

record("Guide selects a smaller video before downloading on a slow link", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(320, 568));
  try {
    await ctx.addInitScript(() => {
      Object.defineProperty(navigator, "connection", {
        configurable: true,
        value: { saveData: true, effectiveType: "3g", downlink: 0.4 },
      });
    });
    const videos = [];
    page.on("request", (request) => {
      if (/guide-tour.*\.mp4/.test(request.url())) videos.push(request.url());
    });
    await page.goto(url());
    const modal = guide(page);
    await shown(modal.getByRole("button", { name: "Watch the video" }));
    await page.waitForFunction(
      () => document.querySelector(".guide-dialog video")?.buffered.length > 0,
    );
    assert(videos.some((url) => /guide-tour-lite\.mp4/.test(url)));
    await modal.getByRole("button", { name: "Watch the video" }).click();
    const video = modal.locator("video");
    await shown(video);
    assert.match(await video.getAttribute("src"), /guide-tour-lite\.mp4/);
    assert.match(await video.locator("track[default]").getAttribute("src"), /guide-tour\.vtt/);
    assert(!videos.some((url) => /guide-tour\.mp4/.test(url)));
    return "prebuffers only the smaller source and uses the same captions";
  } finally {
    await ctx.close();
  }
});

record(
  "First-time invited guest appears as in tutorial and stays in the invited room",
  async (browser) => {
    const host = await context(browser, {}, viewport(390, 760));
    const guest = await context(browser, {}, viewport(320, 568));
    try {
      await useOnboardingRelay([host.ctx, guest.ctx]);
      await host.ctx.addInitScript(() => {
        localStorage.setItem("gopher-guide-completed-v2", "yes");
        localStorage.setItem("gopher-room-name", "Test Host");
      });
      await guest.ctx.addInitScript(() => localStorage.setItem("gopher-room-name", "First Timer"));
      const address = url("cities/world/5/easy/QAHELP");
      await host.page.goto(address);
      await shown(start(host.page));
      await host.page
        .getByText("Test Host", { exact: false })
        .first()
        .waitFor({ state: "visible" });
      await guest.page.goto(address);
      const modal = guide(guest.page);
      await shown(modal.getByRole("heading", { name: "Meet Jerry", exact: true }));
      const watch = modal.getByRole("button", { name: "Watch the video" });
      assert.equal(await watch.getAttribute("class"), null);
      assert.equal(
        await modal.getByRole("button", { name: "Read the guide" }).getAttribute("class"),
        "secondary",
      );
      await watch.click();
      const video = modal.locator("video");
      await shown(video);
      const guestRow = host.page
        .getByRole("list", { name: "Players in the room" })
        .getByRole("listitem")
        .filter({ hasText: "First Timer" });
      await shown(guestRow.getByText("In tutorial", { exact: true }));
      assert.equal(await guestRow.locator(".room-lobby-role").getAttribute("data-ready"), "false");
      assert.equal((await read(guest.page)).geo, 0);
      assert.equal((await read(guest.page)).camera, 0);
      await video.dispatchEvent("ended");
      await shown(modal.getByRole("heading", { name: "Ready to play?" }));
      await shown(modal.getByRole("button", { name: "FAQ", exact: true }));
      await shown(guestRow.getByText("In tutorial", { exact: true }));
      await modal.getByRole("button", { name: "Continue to game" }).click();
      await modal.waitFor({ state: "hidden" });
      await shown(guestRow.getByText("Ready", { exact: true }));
      assert.match(new URL(guest.page.url()).pathname, /\/QAHELP\/?$/);
      const players = guest.page.getByRole("list", { name: "Players in the room" });
      await shown(players.getByText(/Test Host/));
      assert.equal(await players.getByRole("listitem").count(), 2);
      return "both profiles agree on the room; the guest is visibly not ready during the video";
    } finally {
      await Promise.all([host.ctx.close(), guest.ctx.close()]);
    }
  },
);

record("Guide FAQ opens from the last step and supports direct topic links", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(320, 568));
  try {
    await page.goto(url());
    const modal = guide(page);
    const next = modal.getByRole("button", { name: "Next", exact: true });
    await modal.getByRole("button", { name: "Read the guide" }).click();
    for (let i = 0; i < 5; i++) await next.click();
    await shown(modal.getByRole("heading", { name: "Ready to play?" }));
    await modal.getByRole("button", { name: "FAQ", exact: true }).click();
    await shown(modal.getByRole("heading", { name: "More help", exact: true }));
    const makingOf = modal.getByRole("link", { name: /How this was made/ });
    assert.match(await makingOf.getAttribute("href"), /guide.html\?help=making-of$/);
    await makingOf.click();
    await shown(modal.getByRole("heading", { name: "How this was made", exact: true }));
    await shown(modal.getByText(/haven’t read, written, or edited a single line/));
    assert.equal(await modal.locator(".settings-build-date").isVisible(), false);
    await modal.getByRole("link", { name: /All help topics/ }).click();
    await modal.getByRole("button", { name: /Quick guide/ }).click();
    await shown(modal.getByRole("heading", { name: "Ready to play?", exact: true }));
    await page.goto(url("street-view-lab/guide.html?help=connection"));
    await shown(page.getByRole("heading", { name: "How multiplayer connects", exact: true }));
    await shown(page.getByRole("img", { name: /MQTT broker.*WebRTC/ }));
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    return "optional FAQ, founder note, and RTCChat diagram fit at 320px";
  } finally {
    await ctx.close();
  }
});

record("Volume button enables blocked audio before it can mute", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(390, 680));
  try {
    await ctx.addInitScript(() => {
      localStorage.setItem("gopher-guide-completed-v2", "yes");
    });
    await page.goto(url());
    const enable = page.getByRole("button", { name: "Enable game audio", exact: true });
    await shown(enable.locator(".scene-audio-wave"));
    assert.equal(
      await enable
        .locator(".scene-audio-wave")
        .evaluate((wave) => getComputedStyle(wave).animationName),
      "none",
    );
    await enable.click();
    const mute = page.getByRole("button", { name: "Mute game audio", exact: true });
    await shown(mute);
    assert.equal(await mute.getAttribute("aria-pressed"), "false");
    await mute.click();
    assert.equal(await mute.getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator(".scene-audio-wave").count(), 0);
    await page.reload();
    await shown(mute);
    assert.equal(await mute.getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator(".scene-audio-wave").count(), 0);
    return "first click unlocks instead of muting; muted and reduced-motion states respected";
  } finally {
    await ctx.close();
  }
});

record("Lobby role confirmation at 320px", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(320, 640));
  try {
    await page.goto(url(preset));
    await skipGuide(page);
    const glasses = page.getByRole("button", { name: "Observer mode" });
    await shown(glasses);
    assert.equal(await glasses.getAttribute("aria-pressed"), "false");
    assert.equal(await glasses.evaluate((element) => element.getBoundingClientRect().width), 44);
    await glasses.click();
    const observe = page.getByRole("dialog", { name: "Watch as an observer?" });
    await shown(observe);
    await observe.getByRole("button", { name: "Keep playing" }).click();
    await shown(glasses);
    assert.equal(await glasses.getAttribute("aria-pressed"), "false");
    await glasses.click();
    await observe.getByRole("button", { name: "Observe", exact: true }).click();
    await shown(page.getByRole("region", { name: "Observer seat" }));
    await shown(glasses);
    assert.equal(await glasses.getAttribute("aria-pressed"), "true");
    await glasses.click();
    const player = page.getByRole("dialog", { name: "Switch to player?" });
    await shown(player);
    await player.getByRole("button", { name: "Keep watching" }).click();
    assert.equal(await glasses.getAttribute("aria-pressed"), "true");
    await glasses.click();
    await player.getByRole("button", { name: "Switch to player", exact: true }).click();
    await shown(glasses);
    assert.equal(await glasses.getAttribute("aria-pressed"), "false");
    return "44px toggle; both confirmations cancel safely and switch the real lobby role";
  } finally {
    await ctx.close();
  }
});

async function checkSetupHelp(page) {
  await shown(page.locator(".room-setup-help"));
  assert.equal(await page.locator(".room-setup details").count(), 0);
}

record("Android: GPS denied then granted; camera denied", async (browser) => {
  const { ctx, page } = await context(
    browser,
    { location: "denied", motion: "ready" },
    viewport(320, 568),
  );
  try {
    await page.goto(url(personal));
    await shown(guide(page));
    assert.equal((await read(page)).geo, 0);
    await skipGuide(page);
    assert.equal((await read(page)).geo, 0);
    assert.equal((await read(page)).camera, 0);
    const handoff = page.locator(".room-setup");
    await shown(handoff.locator("picture"));
    await shown(handoff.getByRole("heading", { name: "Device setup" }));
    await shown(handoff.getByText(/Sets your launch spot/));
    assert.equal(await handoff.locator("details").count(), 0);
    assert.equal(
      await handoff.locator(".room-setup-row button").count(),
      1,
      "Only the next required permission",
    );
    assert.equal(await page.getByRole("button", { name: "Enable camera", exact: true }).count(), 0);
    await page.getByRole("button", { name: "Allow location", exact: true }).click();
    await shown(page.getByRole("button", { name: "Try location again" }));
    assert.equal(await start(page).count(), 0, "Enrollment while GPS blocked");
    await shown(page.getByText(/The browser denied location access/));
    await checkSetupHelp(page);
    await shown(page.getByText(/In Chrome: menu/));
    await assertLayout(page, handoff.getByRole("button", { name: "Try location again" }));
    if (screenshotDir)
      await page.screenshot({ path: pathJoin(screenshotDir, "device-setup-320.png") });
    await page.evaluate(() => {
      window.__qa.location = "ok";
      window.__qa.positionPermission = "granted";
    });
    await page.getByRole("button", { name: "Try location again" }).click();
    await shown(start(page), 14000);
    await page.waitForFunction(() => !document.querySelector(".room-connecting"));
    await page.getByRole("button", { name: "Enable camera", exact: true }).click();
    await shown(page.getByRole("button", { name: "Retry camera" }));
    assert.equal((await read(page)).camera, 1);
    await start(page).click();
    await shown(page.locator(".aim-scene"));
    return "blocked with retry and Chrome help; GPS retry entered lobby and aim without camera";
  } finally {
    await ctx.close();
  }
});
record("iOS: no parked 3D lobby while the phone asks for permissions", async (browser) => {
  const { ctx, page } = await context(browser, { apple: true, location: "ok", motion: "ready" });
  try {
    const calls = [];
    const turntable = /turntableScene(?:-|\.ts)/;
    page.on("request", (request) => {
      if (turntable.test(request.url())) calls.push(request.url());
    });
    await page.goto(url(personal));
    await skipGuide(page);
    await page.getByRole("button", { name: "Allow location", exact: true }).click();
    const motion = page.getByRole("button", { name: "Set up phone aiming" });
    await shown(motion);
    await pause(700);
    assert.equal(calls.length, 0, "3D lobby was created before setup finished");
    const stage = page.waitForRequest((request) => turntable.test(request.url()));
    await motion.click();
    await shown(start(page), 14_000);
    await stage;
    return "permissions complete without a hidden GPU scene; the real lobby still opens";
  } finally {
    await ctx.close();
  }
});
record(
  "iOS: Motion prompt return opens at most one already-authorized camera stream",
  async (browser) => {
    const { ctx, page } = await context(browser, {
      apple: true,
      location: "ok",
      motion: "ready",
      liveCamera: true,
    });
    try {
      await page.goto(url(personal));
      await skipGuide(page);
      await page.getByRole("button", { name: "Allow location", exact: true }).click();
      const motion = page.getByRole("button", { name: "Set up phone aiming" });
      await shown(motion);
      assert.equal((await read(page)).camera, 0);
      await page.evaluate(() => {
        // Safari can emit all of these signals as the native prompt returns.
        window.__qa.cameraPermission = "granted";
        document.dispatchEvent(new Event("visibilitychange"));
        window.dispatchEvent(new Event("pageshow"));
        window.dispatchEvent(new Event("focus"));
      });
      await motion.click();
      await shown(start(page), 14_000);
      await pause(200);
      assert.equal(
        (await read(page)).camera,
        1,
        "one authorized camera may open, never parallel streams",
      );
      return "visibility, focus and pageshow share one native camera request";
    } finally {
      await ctx.close();
    }
  },
);
record("iOS: deny GPS, retry, then separately grant motion", async (browser) => {
  const { ctx, page } = await context(browser, {
    apple: true,
    location: "denied",
    motion: "ready",
  });
  try {
    await page.goto(url(personal));
    await shown(guide(page));
    assert.equal((await read(page)).geo, 0);
    await skipGuide(page);
    await shown(page.getByRole("button", { name: "Allow location", exact: true }));
    assert.equal(await page.getByRole("button", { name: "Set up phone aiming" }).count(), 0);
    assert.equal((await read(page)).geo, 0, "iOS requested GPS before gesture");
    await page.getByRole("button", { name: "Allow location", exact: true }).click();
    await shown(page.getByRole("button", { name: "Try location again" }));
    await checkSetupHelp(page);
    await shown(page.getByText(/In Safari, tap Page Menu/));
    await page.evaluate(() => {
      window.__qa.location = "ok";
    });
    await page.getByRole("button", { name: "Try location again" }).click();
    const motion = page.getByRole("button", { name: "Set up phone aiming" });
    await shown(motion);
    assert.equal((await read(page)).motion, 0);
    assert.equal((await read(page)).camera, 0);
    await motion.click();
    await shown(start(page), 14000);
    assert.equal((await read(page)).motion, 1);
    return "separate gestures; Safari-specific help; retry reached lobby";
  } finally {
    await ctx.close();
  }
});
record("Landing Suno loop continues and restarts after mute", async (browser) => {
  const { ctx, page } = await context(browser, { apple: true, motion: "ready" });
  try {
    const tracks = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (/\/audio\/v1\/music_/.test(path)) tracks.push(path.split("/").at(-1));
    });
    await page.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start;
      window.__landingLoopStarts = 0;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop && this.buffer?.duration > 7 && this.buffer.duration < 8)
          window.__landingLoopStarts++;
        return start.apply(this, args);
      };
    });
    await page.goto(url());
    await skipGuide(page);
    const credit = page.getByText("Music by Suno", { exact: true });
    const mute = page.locator(".home-gopher-stage .scene-audio-toggle");
    await shown(mute);
    if ((await mute.getAttribute("aria-label")) === "Enable game audio") await mute.click();
    await shown(credit);
    assert.equal(tracks[0], "music_loading_suno.mp3");
    await page.waitForTimeout(8200);
    assert.equal(await credit.count(), 1);
    assert.equal(await page.evaluate(() => window.__landingLoopStarts), 1);
    assert.deepEqual(tracks, ["music_loading_suno.mp3"]);
    await mute.click();
    await credit.waitFor({ state: "detached" });
    await mute.click();
    await shown(credit);
    assert.equal(await page.evaluate(() => window.__landingLoopStarts), 2);
    return "Suno loops past its first pass and resumes on unmute without layering";
  } finally {
    await ctx.close();
  }
});

record("Ordinary Play tap starts sound without the speaker button", async (browser) => {
  const { ctx, page } = await context(browser, { apple: true, location: "never", motion: "ready" });
  try {
    await page.addInitScript(() => localStorage.setItem("gopher-guide-completed-v2", "yes"));
    await page.goto(url());
    const play = page.getByRole("link", { name: /Swipe to play/ });
    await shown(play);
    await play.tap();
    const setup = page.getByRole("region", { name: "Getting ready to play" });
    await shown(setup);
    await shown(page.getByText("Music by Suno", { exact: true }));
    assert.equal(await setup.getByRole("button", { name: "Enable game audio" }).count(), 0);
    return "regular Play tap unlocked the cartwheel soundtrack without a second tap";
  } finally {
    await ctx.close();
  }
});

record("Cartwheel intro waits five seconds before setup controls", async (browser) => {
  const { ctx, page } = await context(browser, { apple: true, location: "never", motion: "ready" });
  try {
    await page.addInitScript(() => {
      const times = (window.__introTiming = { first: null, controls: null });
      const note = () => {
        const screen = document.querySelector(".room-setup");
        if (!screen) return;
        if (screen.getAttribute("data-intro") === "true") times.first ??= performance.now();
        if (screen.querySelector("button")) times.controls ??= performance.now();
      };
      new MutationObserver(note).observe(document, {
        childList: true,
        subtree: true,
        attributes: true,
      });
    });
    await page.goto(url(personal));
    await skipGuide(page);
    const setup = page.getByRole("region", { name: "Getting ready to play" });
    await shown(setup.locator(".room-setup-art"));
    assert.equal(await setup.getAttribute("data-intro"), "true");
    assert.equal(await setup.getByRole("button").count(), 0);
    assert.equal(await setup.getByRole("status").count(), 0);
    assert.equal(await page.getByText("Music by Suno", { exact: true }).isVisible(), false);
    await shown(setup.locator(".scene-audio-toggle"));
    await shown(setup.locator(".room-setup-card"));
    const times = await page.evaluate(() => window.__introTiming);
    assert.ok(times.controls - times.first >= 4990, JSON.stringify(times));
    return "art only for five seconds; audio and setup controls then appear";
  } finally {
    await ctx.close();
  }
});

record("Suno loops on the cartwheel screen and stays out of the lobby", async (browser) => {
  const { ctx, page } = await context(
    browser,
    { apple: true, location: "never", motion: "ready" },
    viewport(320, 700),
  );
  try {
    const requested = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/music_loading_suno.mp3")) requested.push(request.url());
    });
    await page.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start;
      window.__setupSunoLoops = 0;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop && this.buffer?.duration > 7 && this.buffer.duration < 8)
          window.__setupSunoLoops++;
        return start.apply(this, args);
      };
    });
    await page.goto(url(personal));
    const credit = page.getByText("Music by Suno", { exact: true });
    await shown(guide(page));
    await skipGuide(page);
    const setup = page.getByRole("region", { name: "Getting ready to play" });
    await shown(setup);
    assert.equal(await setup.locator("picture source[srcset*='jerry-cartwheel']").count(), 1);
    const audio = setup.locator(".scene-audio-toggle");
    await shown(credit);
    assert.equal(requested.length, 1);
    assert.equal(await page.evaluate(() => window.__setupSunoLoops), 1);
    await audio.click();
    await credit.waitFor({ state: "detached" });
    await audio.click();
    await shown(credit);
    await page.evaluate(() => localStorage.setItem("gopher-aim-controls", "drag"));
    await page.goto(url(preset));
    if (await guide(page).isVisible()) await skipGuide(page);
    await shown(start(page), 14_000);
    assert.equal(await credit.count(), 0);
    assert.equal(requested.length, 1);
    await start(page).click();
    await shown(page.getByRole("region", { name: "Aim the shot" }));
    await shown(credit);
    assert.equal(await page.evaluate(() => window.__setupSunoLoops), 0);
    const afterRound = requested.length;
    await credit.waitFor({ state: "detached", timeout: 8500 });
    await page.reload();
    await shown(page.getByRole("region", { name: "Aim the shot" }));
    assert.equal(await credit.count(), 0);
    assert.equal(requested.length, afterRound);
    return "setup loops and respects mute; lobby stays on its own music; round one plays once";
  } finally {
    await ctx.close();
  }
});

record("iOS Google app: unreturned GPS prompt times out and retries", async (browser) => {
  const { ctx, page } = await context(browser, { apple: true, google: true, location: "never" });
  try {
    await page.goto(url(personal));
    await skipGuide(page);
    await page.getByRole("button", { name: "Allow location", exact: true }).click();
    await shown(page.getByText("Finding your location…"));
    const retry = page.getByRole("button", { name: "Try location again" });
    await shown(retry, 19500);
    await checkSetupHelp(page);
    await shown(page.getByText(/opened inside the Google app/));
    assert.equal((await read(page)).cleared, 1);
    await page.evaluate(() => {
      window.__qa.location = "ok";
    });
    await retry.click();
    await shown(start(page), 14000);
    assert.equal((await read(page)).watches, 2);
    return "15-second watchdog cleared the outstanding request; retry entered lobby";
  } finally {
    await ctx.close();
  }
});
record(
  "Android: stalled GPS clears the old native request and retries with standard accuracy",
  async (browser) => {
    const { ctx, page } = await context(browser, { location: "never", stickyLocation: true });
    try {
      await page.goto(url(personal));
      await skipGuide(page);
      await page.getByRole("button", { name: "Allow location", exact: true }).click();
      await shown(page.getByText("Finding your location…"));
      const retry = page.getByRole("button", { name: "Try location again" });
      await shown(retry, 19500);
      assert.equal((await read(page)).cleared, 1, "the stalled native request must be released");
      assert.equal((await read(page)).highAccuracy, true);
      await page.evaluate(() => {
        window.__qa.location = "ok";
      });
      await retry.click();
      await shown(start(page), 14000);
      assert.equal((await read(page)).watches, 2);
      assert.equal((await read(page)).highAccuracy, false);
    } finally {
      await ctx.close();
    }
  },
);
record(
  "Messenger invite: blocked location identifies the in-app browser and copies the same link",
  async (browser) => {
    const { ctx, page } = await context(
      browser,
      {
        location: "denied",
        embedded: " [FB_IAB/MESSENGER;FBAV/490.0]",
      },
      viewport(320, 650),
    );
    try {
      await ctx.addInitScript(() =>
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: (value) => {
              window.__recoveryLink = value;
              return Promise.resolve();
            },
          },
        }),
      );
      await page.goto(url(personal));
      await skipGuide(page);
      await page.getByRole("button", { name: "Allow location", exact: true }).click();
      await shown(page.getByText("The browser denied location access.", { exact: true }));
      await shown(page.getByText(/opened inside Messenger/));
      await page.getByRole("button", { name: "Copy link", exact: true }).click();
      await shown(page.getByText(/Link copied. Paste it into your browser/));
      assert.equal(await page.evaluate(() => window.__recoveryLink), page.url());
      assert.equal(await start(page).count(), 0, "location requirement stays in force");
    } finally {
      await ctx.close();
    }
  },
);
for (const [brand, token, apple, help] of [
  ["DuckDuckGo on iPhone", " DuckDuckGo/7.0", true, /Location Services → DuckDuckGo/],
  ["DuckDuckGo on Android", " DuckDuckGo/5.0", false, /In DuckDuckGo, open the controls/],
  ["Google app on Android", " GSA/16.0", false, /opened inside the Google app/],
  ["Samsung Internet", " SamsungBrowser/28.0", false, /In Samsung Internet, open Menu/],
  ["Edge on iPhone", " EdgiOS/140.0", true, /Location Services → Edge/],
  ["Messenger on iPhone", " [FBAN/MessengerForiOS;FBAV/490.0]", true, /opened inside Messenger/],
]) {
  record(`Location help: ${brand}`, async (browser) => {
    const { ctx, page } = await context(
      browser,
      { apple, embedded: token, location: "denied" },
      viewport(360, 740),
    );
    try {
      await page.goto(url(personal));
      await skipGuide(page);
      await page.getByRole("button", { name: "Allow location", exact: true }).click();
      await shown(page.getByText(help));
      const recovery = page.locator(".permission-recovery");
      assert.equal(await recovery.count(), 1, "only the blocked permission is explained");
      assert.equal(await recovery.getAttribute("aria-label"), "location recovery");
      assert.ok((await recovery.locator("ol > li").count()) >= 2);
      await shown(page.getByRole("button", { name: "Try location again", exact: true }));
      assert.equal(await start(page).count(), 0);
      await page.evaluate(() => {
        window.__qa.location = "ok";
      });
      await page.getByRole("button", { name: "Try location again", exact: true }).click();
      await shown(start(page), 14000);
    } finally {
      await ctx.close();
    }
  });
}

record("iPhone standalone: location denied then recovered after Settings", async (browser) => {
  const { ctx, page } = await context(
    browser,
    { apple: true, location: "denied" },
    viewport(320, 568),
  );
  try {
    await ctx.addInitScript(() =>
      Object.defineProperty(navigator, "standalone", { configurable: true, value: true }),
    );
    await page.goto(url(personal));
    await skipGuide(page);
    const allow = page.getByRole("button", { name: "Allow location", exact: true });
    await shown(allow);
    await assertLayout(page, allow);
    await allow.click();
    await shown(page.getByText(/Location Services → Gopher Slingshot/));
    await shown(page.getByRole("button", { name: "Try location again", exact: true }));
    await page.evaluate(() => {
      window.__qa.positionPermission = "granted";
      window.__qa.location = "ok";
      window.dispatchEvent(new Event("pageshow"));
    });
    await shown(start(page), 14000);
  } finally {
    await ctx.close();
  }
});

record("Already allowed GPS is reused after the guide", async (browser) => {
  const { ctx, page } = await context(browser);
  try {
    await page.addInitScript(() => {
      window.__flashedSetupChecklist = false;
      new MutationObserver(() => {
        if (document.querySelector(".room-setup .room-setup-card"))
          window.__flashedSetupChecklist = true;
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto(url(personal));
    await shown(guide(page));
    await page.evaluate(() => {
      window.__qa.positionPermission = "granted";
    });
    assert.equal((await read(page)).geo, 0);
    await skipGuide(page);
    await shown(start(page), 14000);
    assert.equal((await read(page)).geo, 1);
    assert.equal((await read(page)).camera, 0);
    assert.equal(await page.evaluate(() => window.__flashedSetupChecklist), false);
    assert.equal(await page.locator(".room-setup").count(), 0);
    return "no checks behind guide; existing GPS grant is reused without flashing setup";
  } finally {
    await ctx.close();
  }
});

for (const [mobile, maskedGrant] of [
  [true, false],
  [false, false],
  [true, true],
]) {
  record(
    `Native geolocation API: existing site grant on ${mobile ? "a phone viewport" : "desktop"}${maskedGrant ? " with permission status masked" : ""}`,
    async (browser) => {
      const { ctx, page } = await context(
        browser,
        { overrideGeo: false, apple: browser.browserType().name() === "webkit" },
        mobile ? viewport(390, 760) : viewport(1000, 760),
        mobile,
      );
      try {
        await ctx.addInitScript(() => {
          const geo = navigator.geolocation;
          const read = geo.watchPosition.bind(geo);
          window.__nativePositionReads = 0;
          Object.defineProperty(geo, "watchPosition", {
            configurable: true,
            value: (success, failure, options) =>
              read(
                (position) => {
                  window.__nativePositionReads++;
                  success(position);
                },
                failure,
                options,
              ),
          });
        });
        if (maskedGrant) {
          await ctx.addInitScript(() => {
            const query = navigator.permissions.query.bind(navigator.permissions);
            Object.defineProperty(navigator.permissions, "query", {
              configurable: true,
              value: (request) =>
                request.name === "geolocation"
                  ? Promise.resolve({
                      state: "prompt",
                      addEventListener() {},
                      removeEventListener() {},
                    })
                  : query(request),
            });
          });
        }
        await ctx.setGeolocation({ latitude: 44.06, longitude: -121.31, accuracy: 75 });
        await ctx.grantPermissions(["geolocation"], { origin: new URL(root).origin });
        await page.goto(url(personal));
        await skipGuide(page);
        const allow = page.getByRole("button", { name: "Allow location", exact: true });
        if (maskedGrant) {
          await shown(allow);
          assert.equal(await page.evaluate(() => window.__nativePositionReads), 0);
        }
        await Promise.race([
          start(page).waitFor({ state: "visible" }),
          allow.waitFor({ state: "visible" }),
        ]);
        if ((await allow.isVisible()) && !(await start(page).isVisible())) {
          await allow.click().catch(async (error) => {
            if (!(await start(page).isVisible())) throw error;
          });
        }
        await shown(start(page), 14000);
        await page.waitForFunction(() => window.__nativePositionReads >= 1);
        return "used the browser’s own Geolocation API with an emulated device fix";
      } finally {
        await ctx.close();
      }
    },
  );
}

record("Location permission granted in settings is picked up on return", async (browser) => {
  const { ctx, page } = await context(browser, { location: "denied" });
  try {
    await page.goto(url(personal));
    await skipGuide(page);
    await shown(page.getByText("Location is blocked."));
    assert.equal((await read(page)).geo, 0);
    await page.evaluate(() => {
      window.__qa.positionPermission = "granted";
      window.__qa.location = "ok";
      window.dispatchEvent(new Event("focus"));
    });
    await shown(start(page), 14000);
    assert.equal((await read(page)).geo, 1);
  } finally {
    await ctx.close();
  }
});

record("GPS absent: preset playable, personal route blocked", async (browser) => {
  const { ctx, page } = await context(browser, { location: "denied" });
  try {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "geolocation", { configurable: true, value: undefined }),
    );
    await page.goto(url(personal));
    await skipGuide(page);
    await page.getByRole("button", { name: "Allow location", exact: true }).click();
    await shown(page.getByRole("button", { name: "Try location again" }));
    assert.equal(await start(page).count(), 0);
    await page.getByText("Back to room choices").click();
    await shown(page.getByRole("heading", { name: "Gopher Slingshot", exact: true }));
    await page.goto(url(preset));
    await shown(start(page), 14000);
    return "personal mode stays gated; no GPS or sensor required for preset with no motion API";
  } finally {
    await ctx.close();
  }
});
record("Fresh start: skip remains tappable while the guide streams in", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(360, 740));
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  try {
    await page.route(
      /\/(?:src\/onboarding\/GuideSteps\.tsx|assets\/GuideSteps-[^/]+\.js)(?:\?|$)/,
      async (route) => {
        await gate;
        await route.continue();
      },
    );
    await page.goto(url(personal), { waitUntil: "domcontentloaded" });
    const loading = page.getByText("Opening the guide…");
    await shown(loading);
    const skip = guide(page).getByRole("button", { name: "I’ve got it" });
    const bounds = await skip.boundingBox();
    assert.ok(bounds);
    const viewportBottom = await page.evaluate(() => visualViewport?.height ?? innerHeight);
    const bottomGap = viewportBottom - bounds.y - bounds.height;
    assert(bounds.height >= 44, "Skip should be a full-size touch target");
    assert(bottomGap >= 0 && bottomGap <= 64, "Skip should be near the phone’s bottom edge");
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    release();
    await loading.waitFor({ state: "hidden" });
    const loaded = await skip.boundingBox();
    assert.ok(loaded);
    assert.ok(Math.abs(bounds.y - loaded.y) < 2, "loading the lesson must not move Skip");
    await page.mouse.up();
    await guide(page).waitFor({ state: "hidden", timeout: 2500 });
    await shown(page.getByRole("button", { name: "Allow location", exact: true }));
  } finally {
    release();
    await ctx.close();
  }
});
record(
  "Homepage QR: show before requesting camera and keep room code available",
  async (browser) => {
    const { ctx, page } = await context(browser);
    try {
      await page.goto(url());
      await skipGuide(page);
      assert.equal(await page.getByRole("button", { name: /device setup/i }).count(), 0);
      await page.getByRole("button", { name: "Game homepage QR code" }).click();
      const sheet = page.getByRole("dialog", { name: "Share Gopher Slingshot" });
      const image = sheet.getByRole("img", { name: "Game homepage QR code" });
      await shown(image);
      const qr = qrCode(0, "M");
      qr.addData(url());
      qr.make();
      assert.equal(await image.getAttribute("src"), qr.createDataURL(6, 24));
      assert.equal(await sheet.getByLabel("QR link").inputValue(), url());
      assert.equal(
        (await read(page)).camera,
        0,
        "Opening the homepage QR must not start the camera",
      );
      await sheet.getByRole("button", { name: "Scan a room QR code" }).click();
      await shown(page.getByText(/Camera unavailable\. Scan with your phone/));
      const help = page.locator(".permission-recovery");
      assert.equal(await help.getAttribute("aria-label"), "camera recovery");
      assert.match(await help.innerText(), /Permissions → Camera/);
      assert.doesNotMatch(await help.innerText(), /Location|Motion sensors/);
      await page.getByRole("button", { name: "Retry camera", exact: true }).click();
      await shown(help);
      await page.getByRole("button", { name: "Close scanner" }).click();
      await page.getByLabel("Room code").fill("QA42");
      assert(await page.getByRole("button", { name: "Join room" }).isEnabled());
      assert.equal((await read(page)).camera, 2);
      return "graceful explanation, closable scanner, use room code instead";
    } finally {
      await ctx.close();
    }
  },
);
record("Room QR modal: show, scan, back, and join", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(360, 640));
  const destination = url("cities/world/5/easy/QRCAMERA2");
  try {
    await useOnboardingRelay([ctx]);
    await page.goto(url("cities/world/5/easy/QRCAMERA1"));
    await skipGuide(page);
    await shown(start(page), 14_000);
    const toggle = page.getByRole("button", { name: "Room sharing QR code", exact: true });
    await toggle.click();
    const sheet = page.locator("dialog.room-qr-dialog[open]");
    const code = sheet.getByRole("img", { name: "Room sharing QR code" });
    const camera = sheet.getByRole("button", { name: "Scan a room QR code", exact: true });
    const back = sheet.getByRole("button", { name: "Back to my QR code" });
    await shown(code);
    const room = sheet.getByRole("button", { name: "This room", exact: true });
    const home = sheet.getByRole("button", { name: "Game homepage", exact: true });
    assert.equal(await room.getAttribute("aria-pressed"), "true");
    const roomLink = await sheet.getByLabel("QR link").inputValue();
    assert.match(new URL(roomLink).pathname, /QRCAMERA1$/i);
    const roomQrSrc = await code.getAttribute("src");
    await home.click();
    assert.equal(await home.getAttribute("aria-pressed"), "true");
    const homeCode = sheet.getByRole("img", { name: "Game homepage QR code" });
    await shown(homeCode);
    assert.equal(await sheet.getByLabel("QR link").inputValue(), url());
    const qr = qrCode(0, "M");
    qr.addData(url());
    qr.make();
    assert.equal(await homeCode.getAttribute("src"), qr.createDataURL(6, 24));
    assert.notEqual(await homeCode.getAttribute("src"), roomQrSrc);
    if (screenshotDir)
      await sheet.screenshot({ path: pathJoin(screenshotDir, "homepage-qr-modal.png") });
    await room.click();
    await shown(code);
    assert.equal(await code.getAttribute("src"), roomQrSrc);
    assert.equal(await sheet.getByLabel("QR link").inputValue(), roomLink);
    if (screenshotDir)
      await sheet.screenshot({ path: pathJoin(screenshotDir, "room-qr-modal.png") });
    assert.equal((await read(page)).camera, 0, "Showing a QR must not request the camera");
    await camera.click();
    await shown(sheet.getByRole("button", { name: "Retry camera" }));
    await back.click();
    await shown(code);
    assert.equal((await read(page)).camera, 1);
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });
    assert(await toggle.evaluate((button) => document.activeElement === button));

    const encode = (value) => {
      const qr = qrCode(0, "M");
      qr.addData(value);
      qr.make();
      return qr.createDataURL(6, 24);
    };
    await page.evaluate(
      async ({ invalid, valid }) => {
        const frames = await Promise.all(
          [invalid, valid].map(async (src) => {
            const image = new Image();
            image.src = src;
            await image.decode();
            return image;
          }),
        );
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 360;
        const paint = canvas.getContext("2d");
        const stream = canvas.captureStream(10);
        window.__qrStream = stream;
        window.__qrValid = false;
        const draw = () => {
          paint.drawImage(frames[Number(window.__qrValid)], 0, 0, 360, 360);
        };
        draw();
        const interval = setInterval(draw, 100);
        stream.getVideoTracks()[0].stop = new Proxy(stream.getVideoTracks()[0].stop, {
          apply(target, receiver, args) {
            clearInterval(interval);
            return Reflect.apply(target, receiver, args);
          },
        });
        navigator.mediaDevices.getUserMedia = async () => stream;
      },
      { invalid: encode("https://example.com/"), valid: encode(destination) },
    );
    await toggle.click();
    await camera.click();
    await shown(sheet.getByText("That isn’t a room invite. Try a different QR code."));
    await page.evaluate(() => {
      window.__qrValid = true;
    });
    await page.waitForURL((address) => address.pathname.includes("/QRCAMERA2"));
    await sheet.waitFor({ state: "hidden" });
    assert.equal(
      await page.evaluate(() => window.__qrStream.getVideoTracks()[0].readyState),
      "ended",
    );
    return "showing the QR never prompts; denial can go back; invalid QR rejected; real QR frames join the next room and stop the camera";
  } finally {
    await ctx.close();
  }
});

record(
  "City invite on iOS preserves a saved Drag preference without prompting",
  async (browser) => {
    const { ctx, page } = await context(browser, {
      apple: true,
      location: "denied",
      motion: "ready",
      motionAllowed: false,
      pulse: false,
    });
    try {
      await ctx.addInitScript(() => localStorage.setItem("gopher-aim-controls", "drag"));
      await page.goto(url(preset));
      await skipGuide(page);
      await shown(start(page), 14_000);
      assert(await page.getByRole("radio", { name: "City to city" }).isChecked());
      assert.equal(await page.getByRole("button", { name: "Set up phone aiming" }).count(), 0);
      await start(page).click();
      await shown(page.locator(".aim-scene"));
      const { geo, motion, camera } = await read(page);
      assert.deepEqual({ geo, motion, camera }, { geo: 0, motion: 0, camera: 0 });
      return "explicit invite kept its mode and played manually with zero sensor requests";
    } finally {
      await ctx.close();
    }
  },
);
record(
  "New games default by device, and a phone can switch before device setup",
  async (browser) => {
    const mobile = await context(browser, { apple: true, location: "denied", motion: "ready" });
    const desktop = await context(browser, {}, viewport(390, 844), false);
    try {
      for (const profile of [mobile, desktop]) {
        await profile.page.goto(url());
        await skipGuide(profile.page);
      }
      const quick = (page) => page.getByRole("link", { name: /Swipe to play/ });
      assert.match(await quick(mobile.page).getAttribute("href"), /\/me\/world-mix$/);
      assert.match(await quick(desktop.page).getAttribute("href"), /\/cities\/world-mix$/);
      await quick(desktop.page).click();
      await shown(start(desktop.page));
      assert(await desktop.page.getByRole("radio", { name: "City to city" }).isChecked());
      assert.equal(await desktop.page.getByRole("group", { name: "Aim with" }).count(), 0);
      const desktopCalls = await read(desktop.page);
      assert.deepEqual(
        { geo: desktopCalls.geo, motion: desktopCalls.motion, camera: desktopCalls.camera },
        { geo: 0, motion: 0, camera: 0 },
      );
      await quick(mobile.page).click();
      await shown(mobile.page.getByRole("button", { name: "Allow location", exact: true }));
      assert(await mobile.page.getByRole("radio", { name: "From here" }).isChecked());
      assert(await mobile.page.getByRole("radio", { name: "Point my phone" }).isChecked());
      await mobile.page.getByRole("radio", { name: "Drag the screen" }).locator("..").click();
      await mobile.page.getByRole("radio", { name: "City to city" }).locator("..").click();
      await mobile.page.waitForURL(/\/cities\/world-mix\//);
      const { geo, motion, camera } = await read(mobile.page);
      assert.deepEqual({ geo, motion, camera }, { geo: 0, motion: 0, camera: 0 });
      return "wide or narrow does not pick the mode; optional switch never prompts";
    } finally {
      await Promise.all([mobile.ctx.close(), desktop.ctx.close()]);
    }
  },
);
/** Chromium CDP supplies actual touch pointers; other engines exercise the same pointer path. */
async function swipeLandingControl(browser, ctx, page, slider) {
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  if (!box) throw new Error("Cannot swipe a hidden slider");
  const x = Math.round(box.x + 14);
  const y = Math.round(box.y + box.height / 2);
  const end = Math.round(box.x + box.width - 14);
  if (browser.browserType().name() !== "chromium") {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(end, y, { steps: 8 });
    await page.mouse.up();
    return;
  }
  const session = await ctx.newCDPSession(page);
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: Math.round(x + ((end - x) * i) / 8), y }],
      });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
}

record("Landing Play tap and swipe honor the entered room code", async (browser) => {
  for (const action of ["tap", "swipe"]) {
    const { ctx, page } = await context(browser);
    try {
      await useOnboardingRelay([ctx]);
      await page.goto(url());
      await skipGuide(page);
      const input = page.getByRole("textbox", { name: "Room code" });
      const slider = page.getByRole("link", { name: /Swipe to play/ });
      const activate = () =>
        action === "tap" ? slider.tap() : swipeLandingControl(browser, ctx, page, slider);
      await input.fill("not a room!");
      await activate();
      await shown(page.getByRole("alert").filter({ hasText: "Enter a room code" }), 3000);
      assert.equal(page.url(), url());

      await input.fill(action === "tap" ? "  friday-tap  " : "  friday-swipe  ");
      await activate();
      await page.waitForURL(new RegExp(`/FRIDAY-${action.toUpperCase()}(?:\\?|$)`));
    } finally {
      await ctx.close();
    }
  }
  const { ctx, page } = await context(browser);
  try {
    await useOnboardingRelay([ctx]);
    await page.goto(url());
    await skipGuide(page);
    await page.getByRole("textbox", { name: "Room code" }).fill("  ");
    const slider = page.getByRole("link", { name: /Swipe to play/ });
    assert.match(await slider.getAttribute("href"), /\/(?:me|cities)\/world-mix$/);
    await slider.tap();
    await page.waitForURL(/\/(?:me|cities)\/world-mix\//);
  } finally {
    await ctx.close();
  }
  return "touch tap and swipe use normal validation and join; blank starts a new game";
});

record("From here with Drag uses GPS only", async (browser) => {
  const { ctx, page } = await context(browser, {
    apple: true,
    motion: "ready",
    liveCamera: true,
    coords: { latitude: 40.758, longitude: -73.9855, accuracy: 6 },
  });
  try {
    await page.goto(url(personal));
    await skipGuide(page);
    const setup = page.getByRole("button", { name: "Allow location", exact: true });
    await shown(setup);
    await page.getByRole("radio", { name: "Drag the screen" }).locator("..").click();
    await setup.click();
    await shown(start(page), 14_000);
    assert.match(page.url(), /\/me\/world\//);
    assert(await page.getByRole("radio", { name: "Drag the screen" }).isChecked());
    if (screenshotDir)
      await page.screenshot({
        path: pathJoin(screenshotDir, "mobile-from-here-drag.png"),
        fullPage: true,
      });
    await start(page).click();
    await assertRenderedCompass(page);
    await shown(page.locator(".mapillary-credit").filter({ hasText: "Mapillary" }), 17_000);
    if (screenshotDir)
      await page.screenshot({ path: pathJoin(screenshotDir, "mobile-from-here-panorama.png") });
    const { geo, motion, camera } = await read(page);
    assert(geo > 0);
    assert.deepEqual({ motion, camera }, { motion: 0, camera: 0 });
    return "local origin, manual aiming, and no motion or camera request";
  } finally {
    await ctx.close();
  }
});
record("City to city with Phone motion uses motion only", async (browser) => {
  const { ctx, page } = await context(browser, { apple: true, motion: "ready", liveCamera: true });
  try {
    await page.goto(url(preset));
    await skipGuide(page);
    const motion = page.getByRole("button", { name: "Set up phone aiming" });
    await shown(motion);
    assert(await page.getByRole("radio", { name: "Point my phone" }).isChecked());
    if (screenshotDir)
      await page.screenshot({
        path: pathJoin(screenshotDir, "mobile-city-to-city-motion-setup.png"),
        fullPage: true,
      });
    const picker = page.locator(".lobby-play-options");
    const buttons = picker.locator("fieldset").last().locator("label");
    const assertOneRow = async () => {
      // Measure after resize and container queries have settled on mobile Chromium.
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => {
              requestAnimationFrame(resolve);
            }),
          ),
      );
      const [motion, drag, box] = await Promise.all([
        buttons.nth(0).boundingBox(),
        buttons.nth(1).boundingBox(),
        picker.boundingBox(),
      ]);
      assert(drag && motion && box && Math.abs(drag.y - motion.y) < 2);
      const right = Math.min(box.x + box.width, page.viewportSize()?.width ?? 0);
      assert(
        drag.x + drag.width <= right + 0.5,
        "Drag button ends at " + (drag.x + drag.width) + "px; row ends at " + right + "px",
      );
    };
    await assertOneRow();
    await page.setViewportSize(viewport(320, 740));
    await assertOneRow();
    assert(await page.getByText("Point phone", { exact: true }).isVisible());
    if (screenshotDir)
      await page.screenshot({
        path: pathJoin(screenshotDir, "mobile-narrow-motion-setup.png"),
        fullPage: true,
      });
    await page.setViewportSize(viewport(390, 844));
    await motion.click();
    await shown(start(page), 14_000);
    assert.match(page.url(), /\/cities\/world\//);
    assert(await page.getByRole("radio", { name: "Point my phone" }).isChecked());
    if (screenshotDir)
      await page.screenshot({
        path: pathJoin(screenshotDir, "mobile-city-default-motion-lobby.png"),
        fullPage: true,
      });
    await start(page).click();
    await shown(page.locator(".aim-scene"));
    const counters = await read(page);
    assert(counters.motion > 0);
    assert.deepEqual({ geo: counters.geo, camera: counters.camera }, { geo: 0, camera: 0 });
    return "preset panorama and tilt, no GPS or camera request";
  } finally {
    await ctx.close();
  }
});
const assertRenderedCompass = async (page) => {
  const stage = page.locator('.gopher-webgl[data-scene="ready"]');
  await shown(stage, 17_000);
  const canvas = stage.locator("canvas").first();
  await page.waitForFunction(() => {
    const value = document.querySelector(".gopher-webgl canvas")?.dataset.compassRing;
    const parts = value?.split(",").map(Number);
    return (
      parts?.length === 3 &&
      parts.every(Number.isFinite) &&
      parts[0] > 0 &&
      parts[0] < 1 &&
      parts[1] > 0 &&
      parts[1] < 1 &&
      parts[2] > 0
    );
  });
  assert(await canvas.isVisible());
};
record(
  "From here drag renders a fallback panorama during a stalled photo lookup",
  async (browser) => {
    const { ctx, page } = await context(browser, {
      apple: true,
      motion: "ready",
      liveCamera: true,
      noWorker: true,
      coords: { latitude: 40.758, longitude: -73.9855, accuracy: 6 },
    });
    let unstall;
    const gate = new Promise((resolve) => {
      unstall = resolve;
    });
    let photoRequested = false;
    let builtInDelivered = false;
    try {
      page.on("response", (response) => {
        if (/\/launch-scenes\/.*360.*\.webp/.test(response.url()) && response.ok())
          builtInDelivered = true;
      });
      await ctx.route("**/mapillary-scenes/times-square.webp", async (route) => {
        photoRequested = true;
        await gate;
        await route.abort();
      });
      await page.goto(url(personal));
      await skipGuide(page);
      const setup = page.getByRole("button", { name: "Allow location", exact: true });
      await shown(setup);
      await page.getByRole("radio", { name: "Drag the screen" }).locator("..").click();
      await setup.click();
      await shown(start(page), 14_000);
      await start(page).click();
      await assertRenderedCompass(page);
      assert(photoRequested, "the nearest real panorama was requested");
      assert(builtInDelivered, "the built-in panorama arrived before the real panorama settled");
      assert.equal(await page.locator(".mapillary-credit:visible").count(), 0);
      if (screenshotDir) {
        await page.mouse.move(24, 270);
        await page.mouse.wheel(0, 600);
        await pause(150);
        await page.screenshot({
          path: pathJoin(screenshotDir, "mobile-built-in-panorama-compass.png"),
        });
      }
      unstall();
      assert.deepEqual(await read(page).then(({ motion, camera }) => ({ motion, camera })), {
        motion: 0,
        camera: 0,
      });
      return "GPS only; bundled 360 panorama and projected compass render before a nearby photo request settles";
    } finally {
      unstall();
      await ctx.close();
    }
  },
);
record("Drag aiming frames the launcher before the first gesture", async (browser) => {
  for (const elevation of [12, 70]) {
    const { ctx, page } = await context(browser, { apple: true, motion: "ready" });
    try {
      await ctx.addInitScript((pitch) => {
        const id = "camera000001";
        localStorage.setItem("gopher-aim-controls", "drag");
        sessionStorage.setItem("gopher-peer-id-v1", id);
        if (pitch !== 12)
          sessionStorage.setItem(
            "gopher-room-aim:QALAYOUT:" + id,
            JSON.stringify({
              at: Date.now(),
              value: { round: 0, heading: 0, elevation: pitch, power: 0 },
            }),
          );
      }, elevation);
      await page.goto(url(preset));
      await skipGuide(page);
      await shown(start(page), 14_000);
      await start(page).click();
      await assertRenderedCompass(page);
      const scene = await page
        .locator('.gopher-webgl canvas[data-manual-aim="true"]')
        .evaluate((canvas) => {
          const ring = canvas.dataset.compassRing?.split(",").map(Number);
          const entries = Object.entries(sessionStorage);
          const snapshot = entries.find(([key]) => key.startsWith("gopher-room-aim:"));
          return {
            riderY: Number(canvas.dataset.pullY),
            pedestal: ring?.[2],
            elevation: snapshot ? JSON.parse(snapshot[1]).value.elevation : null,
          };
        });
      assert.equal(scene.elevation, elevation);
      assert(scene.riderY > 0.2 && scene.riderY < 0.8, JSON.stringify(scene));
      assert(scene.pedestal > 0.05 && scene.pedestal < 0.75, JSON.stringify(scene));
      if (screenshotDir)
        await page.screenshot({
          path: pathJoin(screenshotDir, "drag-camera-first-frame-" + elevation + ".png"),
        });
    } finally {
      await ctx.close();
    }
  }
  return "fresh and restored steep aim frame rider and compass before any drag";
});
record("Compass switches aiming during the round without moving a loaded shot", async (browser) => {
  const { ctx, page } = await context(browser, { apple: true, motion: "ready", liveCamera: true });
  try {
    await page.goto(url(preset));
    await skipGuide(page);
    await page.getByRole("radio", { name: "Drag the screen" }).locator("..").click();
    await shown(start(page), 14_000);
    await start(page).click();
    const scene = page.locator(".aim-scene");
    await shown(scene);
    await scene.press("ArrowUp");
    await shown(page.locator(".pull-hud"));
    const compass = page.getByRole("button", { name: /^Compass:/ });
    const aim = () =>
      page.evaluate(() => {
        const key = Object.keys(sessionStorage).find((name) => name.startsWith("gopher-room-aim:"));
        const { heading, elevation, power } = JSON.parse(sessionStorage.getItem(key)).value;
        return { heading, elevation, power, document: performance.timeOrigin };
      });
    const initial = await aim();
    assert(initial.power > 0);
    await assertRenderedCompass(page);
    await shown(page.locator(".mapillary-credit").filter({ hasText: "Mapillary" }), 17_000);
    if (screenshotDir)
      await page.screenshot({ path: pathJoin(screenshotDir, "mobile-city-panorama-compass.png") });
    await compass.click();
    const chooseMotion = page.getByRole("menuitem", { name: "Aim with phone motion" });
    await shown(chooseMotion);
    if (screenshotDir)
      await page.screenshot({ path: pathJoin(screenshotDir, "mobile-in-round-compass.png") });
    await chooseMotion.click();
    await page.waitForFunction(() => window.__qa.motion === 1);
    await compass.click();
    const chooseDrag = page.getByRole("menuitem", { name: "Aim with drag" });
    await shown(chooseDrag);
    assert.deepEqual(await aim(), initial);
    await chooseDrag.click();
    assert.deepEqual(await aim(), initial);
    assert.equal(await page.evaluate(() => localStorage.getItem("gopher-aim-controls")), "drag");
    const counters = await read(page);
    assert.deepEqual(
      { geo: counters.geo, motion: counters.motion, camera: counters.camera },
      {
        geo: 0,
        motion: 1,
        camera: 0,
      },
    );
    return "one sensor prompt, no camera, same loaded distance and heading";
  } finally {
    await ctx.close();
  }
});
record("Mobile lobby fits with both play selectors", async (browser) => {
  const layouts = [];
  for (const [width, height] of [
    [390, 844],
    [360, 740],
    [320, 560],
  ]) {
    const { ctx, page } = await context(
      browser,
      { apple: true, motion: "ready" },
      viewport(width, height),
    );
    try {
      await ctx.addInitScript(() => localStorage.setItem("gopher-aim-controls", "drag"));
      await page.goto(url(preset));
      await skipGuide(page);
      await shown(start(page), 14_000);
      const lobby = page.locator(".room-lobby-landing");
      await shown(lobby.locator(".wardrobe-view"), 14_000);
      const inline = lobby.locator(".room-lobby-roster .lobby-play-options fieldset:visible");
      await shown(
        inline.filter({ has: page.locator("legend").getByText("Launch from", { exact: true }) }),
        14_000,
      );
      const short = height <= 610;
      if (!short)
        await shown(
          inline.filter({ has: page.locator("legend").getByText("Aim with", { exact: true }) }),
          14_000,
        );
      assert.equal(await inline.count(), short ? 1 : 2, "inline selectors fit the lobby height");
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => {
        const root = document.scrollingElement;
        const rows = [
          ...document.querySelectorAll(".room-lobby-roster .lobby-play-options fieldset"),
        ]
          .filter((field) => field.getClientRects().length)
          .map((field) => {
            const [first, last] = [...field.querySelectorAll("label")].map((label) =>
              label.getBoundingClientRect(),
            );
            return {
              labelsStayOnOneRow: Math.abs(first.y - last.y) < 2,
              right: Math.round(last.right),
            };
          });
        return { scroll: root.scrollHeight - innerHeight, width: root.scrollWidth, rows };
      });
      const sizes = await page
        .locator(
          ".room-lobby-landing, .wardrobe-view, .room-lobby-roster, .lobby-play-options, .game-entry-meta",
        )
        .evaluateAll((elements) =>
          elements.map((element) => [
            element.className,
            Math.round(element.getBoundingClientRect().height),
          ]),
        );
      console.log(JSON.stringify({ width, height, layout, sizes }));
      layouts.push(`${width}×${height}: ${layout.scroll}px scroll`);
      if (screenshotDir)
        await page.screenshot({
          path: pathJoin(screenshotDir, `lobby-${width}x${height}.png`),
          fullPage: true,
        });
      assert(layout.width <= width, "no horizontal scrolling");
      assert(layout.rows.every((row) => row.labelsStayOnOneRow && row.right <= width));
      if (height >= 740) {
        assert(layout.scroll <= 1, "normal phone lobby fits without scrolling");
      }
      await start(page).scrollIntoViewIfNeeded();
      await shown(start(page));
      const more = lobby.getByRole("button", { name: "More lobby options" });
      await more.scrollIntoViewIfNeeded();
      await more.click();
      const options = lobby.getByRole("dialog", { name: "Lobby options" });
      await shown(options);
      if (short) {
        const aim = options.getByRole("group", { name: "Aim with", exact: true });
        await shown(aim);
        assert.equal(await aim.getByRole("radio").count(), 2, "both aiming choices are reachable");
      }
      await shown(options.getByRole("button", { name: "Close lobby options" }));
      await options.getByRole("button", { name: "Close lobby options" }).click();
      assert(!(await options.isVisible()), "the options close without changing the lobby");
    } finally {
      await ctx.close();
    }
  }
  return layouts.join("; ");
});
record("Direct invite with session storage refused", async (browser) => {
  const { ctx, page } = await context(browser);
  try {
    await page.addInitScript(() => {
      Object.defineProperty(window, "sessionStorage", {
        configurable: true,
        get() {
          throw new DOMException("Blocked for this test", "SecurityError");
        },
      });
    });
    await page.goto(url(preset));
    await skipGuide(page);
    await shown(start(page), 14000);
    await start(page).click();
    await shown(page.locator(".aim-scene"));
    return "entered a room and played without access to tab storage";
  } finally {
    await ctx.close();
  }
});

record(
  "Trivia reveals only after the room shoots: answer and pin together, then scores",
  async (browser) => {
    const host = await context(browser, {}, viewport(390, 844));
    const guest = await context(browser, {}, viewport(320, 568));
    try {
      const { readFile } = await import("node:fs/promises");
      const manifest = JSON.parse(
        await readFile(
          new URL("../apps/web/src/triviaAnswerNarration.json", import.meta.url),
          "utf8",
        ),
      );
      await useOnboardingRelay([host.ctx, guest.ctx]);
      const players = [host, guest];
      for (const [index, { ctx, page }] of players.entries()) {
        await ctx.addInitScript(
          (name) => {
            localStorage.setItem("gopher-guide-completed-v2", "yes");
            localStorage.setItem("gopher-room-name", name);
            // Exercise the answer's real Canvas2D globe and replay fallback without needing a GPU.
            const getContext = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function (type, ...args) {
              return type === "webgl" || type === "webgl2"
                ? null
                : getContext.call(this, type, ...args);
            };
            const started = (window.__decodedTriviaAudio = []);
            if (name === "Quiz Guest") localStorage.setItem("gopher.audio.muted", "true");
            // No system voices. Track the fetched MP3 through real Web Audio decoding and playback.
            if ("speechSynthesis" in window) {
              speechSynthesis.speak = () => undefined;
              speechSynthesis.getVoices = () => [];
            }
            const encoded = new WeakMap(),
              decoded = new WeakMap();
            const fetchAsset = window.fetch;
            window.fetch = async (...args) => {
              const response = await fetchAsset(...args);
              if (response.url.includes("/audio/trivia/")) {
                const arrayBuffer = response.arrayBuffer.bind(response);
                response.arrayBuffer = async () => {
                  const bytes = await arrayBuffer();
                  encoded.set(bytes, new URL(response.url).pathname.split("/").at(-1));
                  return bytes;
                };
              }
              return response;
            };
            const decode = AudioContext.prototype.decodeAudioData;
            AudioContext.prototype.decodeAudioData = async function (bytes, ...callbacks) {
              const file = encoded.get(bytes);
              const buffer = await decode.call(this, bytes, ...callbacks);
              if (file) decoded.set(buffer, file);
              return buffer;
            };
            const startSource = AudioBufferSourceNode.prototype.start;
            AudioBufferSourceNode.prototype.start = function (...args) {
              const value = startSource.apply(this, args);
              if (decoded.has(this.buffer)) started.push(decoded.get(this.buffer));
              return value;
            };
          },
          index === 0 ? "Quiz Host" : "Quiz Guest",
        );
        await page.goto(url("cities/trivia-mixed/1/easy/QAANSWER"));
      }
      const roster = host.page.getByRole("list", { name: "Players in the room" });
      await shown(roster.getByText("Quiz Guest", { exact: false }), 14000).catch(async (e) => {
        throw new Error(
          String(e) +
            "\nhost: " +
            (await host.page.locator("body").innerText()).slice(0, 850) +
            "\nguest: " +
            (await guest.page.locator("body").innerText()).slice(0, 850),
        );
      });
      await start(host.page).click();
      const answer = (page) => page.getByRole("region", { name: "Trivia answer", exact: true });
      const results = (page) => page.getByRole("region", { name: "Round results", exact: true });
      await Promise.all(
        players.map(async ({ page }) => {
          const question = page.getByRole("region", { name: "Trivia question", exact: true });
          await shown(question);
          assert.equal(await answer(page).count(), 0);
          await question.getByRole("button", { name: "Skip narration" }).click();
          await question.waitFor({ state: "hidden", timeout: 18000 });
        }),
      );
      async function launch(page) {
        const scene = page.locator(".aim-scene");
        await shown(scene);
        for (let i = 0; i < 12; i++) await scene.press("ArrowUp");
        await page
          .getByRole("button", { name: /^Launch/i })
          .first()
          .click();
      }
      await launch(host.page);
      await shown(host.page.getByText(/Shot launched. Waiting for the others/));
      assert.equal(await answer(host.page).count(), 0);
      assert.equal(await answer(guest.page).count(), 0);
      await launch(guest.page);

      await Promise.all(
        players.map(async ({ page }, index) => {
          const skip = page.getByRole("button", { name: "Skip to results", exact: true });
          await shown(skip.or(answer(page)).first(), 25000);
          if (await skip.isVisible()) await skip.click().catch(() => undefined);
          await shown(answer(page), 15000);
          const name = await answer(page).getByRole("heading", { level: 2 }).innerText();
          const card = answer(page);
          assert.equal(await results(page).count(), 0);
          await shown(card.getByRole("img", { name: /^Earth centered on/ }));
          await shown(card.getByText("Fun fact:", { exact: true }));
          assert.match(
            await card.locator(".trivia-answer-coordinates").innerText(),
            /° [NS] · .+° [EW]/,
          );
          const fact = (await card.locator(".trivia-answer-fact").innerText()).replace(
            /^Fun fact:\s*/,
            "",
          );
          assert.ok(fact.length > 30 && name.length > 0);
          await page.waitForFunction(() => {
            const canvas = document.querySelector(".trivia-target-globe canvas");
            return canvas?.getContext("2d")?.getImageData(148, 148, 1, 1).data[3] === 255;
          });
          const clip = manifest[`The answer was ${name.replaceAll(" / ", ", ")}. ${fact}`];
          assert.ok(clip, "packaged clip contains this answer and its specific fun fact");
          const countdown = card.getByRole("button", { name: "Show shot results" });
          await shown(countdown.locator(".advance-countdown-bar"));
          assert.match(await countdown.innerText(), /[1-9]\d?s/);
          if (index === 0) {
            await page.waitForFunction(
              (file) => window.__decodedTriviaAudio.includes(file),
              clip.file,
            );
            await card.getByRole("button", { name: "Replay answer" }).click();
            await page.waitForFunction(
              (file) => window.__decodedTriviaAudio.filter((value) => value === file).length === 2,
              clip.file,
            );
          } else {
            assert.equal(
              await page.evaluate((file) => window.__decodedTriviaAudio.includes(file), clip.file),
              false,
            );
            await card.locator("[data-scene-audio-toggle]").click();
            await page.waitForFunction(
              (file) => window.__decodedTriviaAudio.includes(file),
              clip.file,
            );
          }
          const compare = await card.evaluate((element) => {
            const bounds = element.querySelector(".trivia-round-card").getBoundingClientRect();
            return {
              top: bounds.top,
              bottom: bounds.bottom,
              viewport: innerHeight,
              scrollHeight: element.scrollHeight,
              clientHeight: element.clientHeight,
            };
          });
          if (screenshotDir) {
            const width = index === 0 ? 390 : 320;
            await page.screenshot({
              path: pathJoin(screenshotDir, `trivia-combined-answer-${width}.png`),
            });
          }
          assert.ok(
            compare.top >= 0 &&
              compare.bottom <= compare.viewport &&
              compare.scrollHeight <= compare.clientHeight + 1,
            JSON.stringify(compare),
          );
          if (index === 0) await countdown.click();
          await shown(results(page), 20000);
        }),
      );
      return "two clients stay blind until both shoot; actual answer/fact audio honors mute and replay; one client skips, the other auto-advances";
    } finally {
      await Promise.all([host.ctx.close(), guest.ctx.close()]);
    }
  },
);

record("telemetry: guide, rounds, restart, recovery and opt-out", async (browser) => {
  const { ctx, page } = await context(browser, { noWorker: true }, viewport(990, 760), false);
  try {
    await useOnboardingRelay([ctx]);
    const counts = () => page.evaluate(() => window.__telemetry ?? []);
    const counted = (name) =>
      page.waitForFunction((key) => window.__telemetry?.includes(key), name);
    await page.goto(url());
    const modal = guide(page);
    await shown(modal.getByRole("heading", { name: "Meet Jerry", exact: true }));
    await modal.getByRole("button", { name: "Read the guide" }).click();
    await counted("screen.home");
    await counted("screen.guide");
    await counted("feature.guide-started");
    await modal.getByRole("button", { name: "I’ve got it" }).click();
    assert.equal((await counts()).filter((key) => key === "screen.home").length, 1);

    await page.goto(url("cities/world/1/easy/QACOUNTS"));
    await shown(start(page));
    await counted("room.joined");
    await start(page).click();
    await shown(page.locator('.aim-scene [data-scene="ready"]'), 16000);
    const handle = page.locator(".aim-scene canvas[data-pull-x]");
    await shown(handle, 16000).catch(async (error) => {
      throw new Error(
        String(error) + "\n" + (await page.locator("body").innerText()).slice(0, 800),
      );
    });
    await counted("round.1.reached");
    await counted("costume.classic");
    const point = await handle.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return {
        x: box.x + box.width * Number(element.dataset.pullX),
        y: box.y + box.height * Number(element.dataset.pullY),
      };
    });
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    for (let index = 1; index <= 8; index++) {
      await page.mouse.move(point.x, point.y + (84 * index) / 8);
      await pause(40);
    }
    await page.mouse.up();
    await page.getByRole("button", { name: /^Launch/ }).click();
    await counted("round.1.fired");
    await counted("round.1.completed");
    const aimScore = page.locator(".shot-aim-error");
    await shown(aimScore);
    assert.match(await aimScore.innerText(), /(?:% (?:short|long)|On distance).*° off heading/);
    const skip = page.getByRole("button", { name: "Skip to results", exact: true });
    if (await skip.isVisible()) await skip.click();
    const finish = page.getByRole("button", { name: "Finish game", exact: true });
    await finish.click({ timeout: 25000 });
    await counted("match.completed");
    await page.getByRole("button", { name: "Play again", exact: true }).click();
    await counted("match.restarted");
    assert.ok((await counts()).every((key) => !key.includes("QACOUNTS")));

    await page.goto(url("street-view-lab/update.html"));
    await page.getByRole("button", { name: "Check for updates", exact: true }).click();
    await page.getByRole("button", { name: "Diagnostics", exact: true }).click();
    await page.waitForFunction(
      () =>
        sessionStorage.getItem("gopher-recovery-count-v1:update-check") === "1" &&
        sessionStorage.getItem("gopher-recovery-count-v1:recovery-diagnostics") === "1",
    );
    await page.goto(url());
    await counted("feature.update-check");
    await counted("feature.recovery-diagnostics");
    await page.evaluate(() => localStorage.setItem("gopher-public-telemetry", "0"));
    await page.reload();
    await shown(page.getByRole("button", { name: "How to play", exact: true }));
    await page.getByRole("button", { name: "How to play", exact: true }).click();
    await shown(guide(page));
    await pause(650);
    assert.deepEqual(await counts(), []);
  } finally {
    await ctx.close();
  }
});

record("Share game uses the homepage and keeps room invites separate", async (browser) => {
  const sender = await context(browser, {}, viewport(320, 650));
  const guest = await context(browser, {}, viewport(390, 844));
  try {
    await useOnboardingRelay([sender.ctx, guest.ctx]);
    await sender.ctx.addInitScript(() => {
      localStorage.setItem("gopher-guide-completed-v2", "yes");
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: (data) => {
          window.__shared = data;
          return Promise.resolve();
        },
      });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText(value) {
            window.__copied = value;
            return Promise.resolve();
          },
        },
      });
    });
    await sender.page.goto(url());
    const homeShare = sender.page.getByRole("button", { name: "Share game", exact: true });
    await shown(homeShare);
    await assertLayout(sender.page, homeShare);
    await homeShare.click();
    let share = sender.page.getByRole("dialog", { name: "Share game", exact: true });
    await shown(share.getByText("Friends can start their own room."));
    const input = share.getByLabel("Game homepage link");
    const newGame = await input.inputValue();
    assert.equal(newGame, url());
    assert.equal(
      await input.evaluate((element) => getComputedStyle(element).backgroundColor),
      "rgb(11, 33, 27)",
    );
    assert.equal(
      await share.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return box.width <= innerWidth && Math.abs(box.bottom - innerHeight) <= 1;
      }),
      true,
    );
    const copy = share.getByRole("button", { name: "Copy game link", exact: true });
    assert.equal((await copy.innerText()).trim(), "");
    await copy.click();
    await shown(share.getByText("Link copied.", { exact: true }));
    assert.equal(await sender.page.evaluate(() => window.__copied), newGame);
    await share.getByRole("button", { name: "Share game link", exact: true }).click();
    await share.waitFor({ state: "hidden" });
    assert.deepEqual(await sender.page.evaluate(() => window.__shared), {
      title: "Try Gopher Slingshot",
      text: "Try Gopher Slingshot! Open the home screen to start a room of your own.",
      url: newGame,
    });

    await sender.page.goto(url("cities/world/5/easy/QASHARE"));
    await shown(start(sender.page));
    const lobbyCopy = sender.page.getByRole("button", { name: "Copy a link", exact: true });
    const lobbyShare = sender.page.getByRole("button", { name: "Share a link", exact: true });
    await lobbyCopy.click();
    const copyDialog = sender.page.getByRole("dialog", { name: "Copy a link", exact: true });
    const selectedLink = copyDialog.getByLabel("Selected link");
    const roomLink = await selectedLink.inputValue();
    assert.match(roomLink, /\/QASHARE$/);
    const roomChoice = copyDialog.getByRole("button", { name: "This room" });
    const homeChoice = copyDialog.getByRole("button", { name: "Game homepage" });
    assert.equal(await roomChoice.getAttribute("aria-pressed"), "true");
    const copySelected = copyDialog.getByRole("button", { name: "Copy link", exact: true });
    await copySelected.click();
    await shown(copyDialog.getByText("Link copied.", { exact: true }));
    assert.equal(await sender.page.evaluate(() => window.__copied), roomLink);
    await homeChoice.click();
    assert.equal(await selectedLink.inputValue(), newGame);
    await copySelected.click();
    await shown(copyDialog.getByText("Link copied.", { exact: true }));
    assert.equal(await sender.page.evaluate(() => window.__copied), newGame);
    if (screenshotDir)
      await copyDialog.screenshot({ path: pathJoin(screenshotDir, "lobby-copy-link.png") });
    await sender.page.keyboard.press("Escape");
    await copyDialog.waitFor({ state: "hidden" });
    assert(await lobbyCopy.evaluate((button) => document.activeElement === button));

    await lobbyShare.click();
    const shareDialog = sender.page.getByRole("dialog", { name: "Share a link", exact: true });
    assert.equal(await shareDialog.getByLabel("Selected link").inputValue(), roomLink);
    assert.equal(await sender.page.evaluate(() => window.__shared), undefined);
    const shareSelected = shareDialog.getByRole("button", { name: "Share link", exact: true });
    await shareSelected.click();
    await shareDialog.waitFor({ state: "hidden" });
    assert.equal((await sender.page.evaluate(() => window.__shared)).url, roomLink);
    await lobbyShare.click();
    await shareDialog.getByRole("button", { name: "Game homepage" }).click();
    await shareSelected.click();
    await shareDialog.waitFor({ state: "hidden" });
    assert.equal((await sender.page.evaluate(() => window.__shared)).url, newGame);
    await sender.page.evaluate(() => {
      Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    });
    await lobbyShare.click();
    await shareDialog.getByRole("button", { name: "Game homepage" }).click();
    const email = shareDialog.getByRole("link", { name: "Email link", exact: true });
    assert.equal(new URL(await email.getAttribute("href")).searchParams.get("body"), newGame);
    await shareDialog.getByRole("button", { name: "Copy link", exact: true }).click();
    await shown(shareDialog.getByText("Link copied.", { exact: true }));
    assert.equal(await sender.page.evaluate(() => window.__copied), newGame);
    await shareDialog.getByRole("button", { name: "Close", exact: true }).click();
    await shareDialog.waitFor({ state: "hidden" });

    await sender.page.getByRole("button", { name: "Settings", exact: true }).click();
    await sender.page.getByRole("button", { name: "Sharing & multiplayer", exact: true }).click();
    await sender.page.getByRole("button", { name: "Share game", exact: true }).click();
    share = sender.page.getByRole("dialog", { name: "Share game", exact: true });
    assert.equal(await share.getByLabel("Game homepage link").inputValue(), newGame);
    await shown(share.getByRole("heading", { name: "Invite to this room" }));
    const invite = await share.getByLabel("Current room link").inputValue();
    assert.match(invite, /\/QASHARE$/);
    await share.getByRole("button", { name: "Copy invite link", exact: true }).click();
    assert.equal(await sender.page.evaluate(() => window.__copied), invite);
    await share.getByRole("button", { name: "Close share sheet", exact: true }).click();
    await shown(sender.page.getByRole("dialog", { name: "Settings", exact: true }));

    await guest.page.goto(newGame);
    assert.equal(guest.page.url(), url());
    await shown(guide(guest.page));
    await skipGuide(guest.page);
    await guest.page.getByRole("button", { name: "Share game", exact: true }).click();
    const guestSheet = guest.page.getByRole("dialog", { name: "Share game", exact: true });
    await shown(guestSheet.getByText(/Want to play together/));
    assert.equal(await guestSheet.getByRole("heading", { name: "Invite to this room" }).count(), 0);
    return "dark 320px sheet, icon controls, clean homepage link, distinct lobby invite, first-time guide";
  } finally {
    await Promise.all([sender.ctx.close(), guest.ctx.close()]);
  }
});

const configs = { chromium, firefox, webkit };
for (const name of (process.env.ENGINES ?? "chromium,firefox,webkit").split(",")) {
  let browser;
  try {
    const chromiumOptions =
      name === "chromium" && process.env.CHROME_BIN
        ? {
            executablePath: process.env.CHROME_BIN,
            args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
          }
        : {};
    browser = await configs[name].launch({ timeout: 20000, ...chromiumOptions });
  } catch (e) {
    console.log(name, "UNAVAILABLE", String(e).split("\n").slice(0, 8).join("\n"));
    continue;
  }
  for (const { name: scenario, test } of cases.filter((x) => only.test(x.name))) {
    const i = errors.length;
    const at = Date.now();
    try {
      const result = await test(browser);
      const row = {
        name,
        scenario,
        status: result?.issue ? "BUG" : "PASS",
        result,
        ms: Date.now() - at,
        errors: errors.slice(i),
      };
      rows.push(row);
      console.log(JSON.stringify(row));
    } catch (e) {
      const row = {
        name,
        scenario,
        status: "FAIL",
        result: String(e),
        ms: Date.now() - at,
        errors: errors.slice(i),
      };
      rows.push(row);
      console.log(JSON.stringify(row));
    }
  }
  await browser.close();
}
console.log(
  "SUMMARY",
  rows.reduce((acc, { status }) => ((acc[status] = (acc[status] ?? 0) + 1), acc), {}),
);

if (rows.some(({ status }) => status === "FAIL") || !rows.length) process.exitCode = 1;
