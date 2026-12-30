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
        microphone: 0,
        stopped: 0,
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
          if (test.location === "never") {
            test.deliverLateLocation = () => {
              success({ coords: { latitude: 44.06, longitude: -121.31, accuracy: 6 } });
            };
            return;
          }
          setTimeout(() => {
            pending = false;
            if (test.location === "denied") failure({ code: 1, message: "Denied by QA" });
            else if (test.location === "timeout") failure({ code: 3, message: "No fix" });
            else if (test.location === "unavailable") failure({ code: 2, message: "Unavailable" });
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
              state:
                name === "geolocation"
                  ? test.positionPermission
                  : name === "camera"
                    ? test.cameraPermission
                    : "prompt",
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
        getUserMedia: async (constraints) => {
          if (constraints.audio) test.microphone++;
          if (constraints.video) test.camera++;
          if (cfg.liveCamera || (constraints.audio && cfg.liveMicrophone)) {
            await new Promise((resolve) => setTimeout(resolve, 120));
            const track = Object.assign(new EventTarget(), {
              readyState: "live",
              enabled: true,
              stop() {
                test.stopped++;
              },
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
        await shown(modal.getByRole("button", { name: "Watch video" }));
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
    await shown(modal.getByRole("button", { name: "Watch video" }));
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
    await modal.getByRole("button", { name: "Watch video" }).click();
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
    await shown(modal.getByRole("button", { name: "Watch video" }));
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
    await shown(modal.getByRole("button", { name: "Watch video" }));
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
    await shown(modal.getByRole("button", { name: "Watch video" }));
    await page.waitForFunction(
      () => document.querySelector(".guide-dialog video")?.buffered.length > 0,
    );
    assert(videos.some((url) => /guide-tour-lite\.mp4/.test(url)));
    await modal.getByRole("button", { name: "Watch video" }).click();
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
      const watch = modal.getByRole("button", { name: "Watch video" });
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

record("Paired phone GPS shares the selected public launch preference", async (browser) => {
  const display = await context(browser, { motion: "ready" });
  const phone = await context(browser, { motion: "ready" });
  try {
    await useOnboardingRelay([display.ctx, phone.ctx]);
    await display.ctx.addInitScript(() => {
      localStorage.setItem("gopher-guide-completed-v2", "yes");
    });
    await display.page.goto(url("me/world/5/easy/PM-QAPAIR"));
    await display.page.getByRole("button", { name: "Allow location", exact: true }).click();
    await shown(start(display.page));
    await display.page.getByRole("button", { name: "Settings", exact: true }).click();
    await display.page.getByRole("button", { name: "Sharing & multiplayer" }).click();
    const pair = display.page.getByRole("button", { name: "Phone controller QR code" });
    await pair.click();
    const qr = display.page.getByRole("img", { name: "Phone controller QR code" });
    await shown(qr);
    const pixels = await qr.evaluate(async (img) => {
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return {
        data: Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data),
        width: canvas.width,
        height: canvas.height,
      };
    });
    const { default: decodeQr } = await import("../apps/web/node_modules/jsqr/dist/jsQR.js");
    const decoded = decodeQr(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height);
    assert(decoded);
    await phone.page.goto(decoded.data);
    await shown(phone.page.getByText("Paired with display.", { exact: true }));
    await phone.page.getByText("Launch location", { exact: true }).click();
    await phone.page.getByText("Show San Francisco", { exact: true }).click();
    assert.equal((await read(phone.page)).geo, 0);
    assert.equal(
      await display.page.evaluate(() => localStorage.getItem("gopher.public-launch-privacy")),
      null,
    );
    if (screenshotDir)
      await phone.page
        .locator("details[open]")
        .screenshot({ path: pathJoin(screenshotDir, "paired-phone-privacy.png") });
    await phone.page.getByRole("button", { name: "Use this phone’s location" }).click();
    await shown(phone.page.getByText(/Location sent to your display/));
    await display.page.waitForFunction(
      () => localStorage.getItem("gopher.public-launch-privacy") === "different-city",
    );
    return "QR pairs actual app screens; the phone requests GPS and updates the display only on explicit send";
  } finally {
    await Promise.all([display.ctx.close(), phone.ctx.close()]);
  }
});

async function checkSetupHelp(page) {
  await shown(page.locator(".room-setup-help"));
  assert.equal(await page.locator(".room-setup details").count(), 0);
}

record("Location handoff: public privacy before grant and retry", async (browser) => {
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
    await shown(handoff.getByText(/judge shots from where you are/));
    const publicLaunch = handoff.getByRole("group", { name: "Launch point shown in public games" });
    await shown(publicLaunch);
    assert(await publicLaunch.getByRole("radio", { name: "Within 20 miles" }).isChecked());
    await publicLaunch.getByText("Show San Francisco", { exact: true }).click();
    assert(await publicLaunch.getByRole("radio", { name: "Show San Francisco" }).isChecked());
    assert.equal((await read(page)).geo, 0, "Choosing public privacy must not request location");
    assert.equal(
      await page.evaluate(() => localStorage.getItem("gopher.public-launch-privacy")),
      "different-city",
    );
    assert.equal(await handoff.locator("details").count(), 0);
    assert.equal(
      await handoff.locator(".room-setup-row button").count(),
      1,
      "Only the next required permission",
    );
    assert.equal(await page.getByRole("button", { name: "Enable camera", exact: true }).count(), 0);
    await page.getByRole("button", { name: "Allow location", exact: true }).click();
    await shown(page.getByRole("button", { name: "Try location again" }));
    assert(await publicLaunch.getByRole("radio", { name: "Show San Francisco" }).isChecked());
    assert.equal(await start(page).count(), 0, "Enrollment while GPS blocked");
    await shown(page.getByText(/The browser denied location access/));
    await checkSetupHelp(page);
    await shown(page.getByText(/In Chrome, tap the site controls/));
    await assertLayout(page, handoff.getByRole("button", { name: "Try location again" }));
    if (screenshotDir)
      await page.screenshot({ path: pathJoin(screenshotDir, "device-setup-320.png") });
    await page.evaluate(() => {
      window.__qa.location = "ok";
      window.__qa.positionPermission = "granted";
    });
    await page.getByRole("button", { name: "Try location again" }).click();
    await shown(start(page), 14000);
    assert.equal(
      await page.evaluate(() => localStorage.getItem("gopher.public-launch-privacy")),
      "different-city",
    );
    return "San Francisco selected before any geolocation call, retained after denied GPS and retry";
  } finally {
    await ctx.close();
  }
});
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
    await shown(handoff.getByText(/judge shots from where you are/));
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
    await shown(page.getByText(/In Chrome, tap the site controls/));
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

record("Settings permissions stay passive, then grant from taps at 320px", async (browser) => {
  const { ctx, page } = await context(
    browser,
    { location: "denied", liveCamera: true, liveMicrophone: true },
    viewport(320, 568),
  );
  try {
    await page.goto(url(preset));
    await skipGuide(page);
    await shown(start(page));
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Settings", exact: true });
    const toggle = dialog.getByRole("button", { name: "Permissions", exact: true });
    await toggle.click();
    const status = (title) => dialog.getByRole("status", { name: title, exact: true });
    await shown(status("Location: Blocked"));
    await shown(dialog.getByText(/Permissions → Location → Allow/));
    assert.equal((await read(page)).geo, 0);
    assert.equal((await read(page)).camera, 0);
    assert.equal((await read(page)).microphone, 0);
    if (screenshotDir) {
      await page.screenshot({ path: pathJoin(screenshotDir, "settings-permissions-blocked.png") });
    }
    await page.evaluate(() => {
      window.__qa.positionPermission = "prompt";
      window.__qa.location = "ok";
      window.__qa.cameraPermission = "prompt";
      window.dispatchEvent(new Event("focus"));
    });
    await shown(status("Location: Not confirmed"));
    const locationAction = dialog.getByRole("button", { name: "Allow location", exact: true });
    await assertLayout(page, locationAction);
    await locationAction.click();
    await shown(status("Location: Allowed"));
    await dialog.getByRole("button", { name: "Allow camera", exact: true }).click();
    await shown(status("Camera: Allowed"));
    const mic = dialog.getByRole("button", { name: "Allow microphone", exact: true });
    await assertLayout(page, mic);
    await mic.click();
    await shown(status("Microphone: Allowed"));
    assert.equal((await read(page)).stopped, 2, "temporary camera and mic tracks both stop");
    assert.equal((await read(page)).geo, 1);
    assert.equal((await read(page)).watches, 0, "preset course stays on its chosen origin");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(
      await page.evaluate(() => document.activeElement.getAttribute("aria-label")),
      "Settings",
    );
    return "no automatic requests; blocked-location guidance; grant, cleanup and focus verified";
  } finally {
    await ctx.close();
  }
});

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

record("iPhone denied or failed location can enter lobby using San Francisco", async (browser) => {
  for (const location of ["denied", "timeout", "unavailable", "never"]) {
    const { ctx, page } = await context(browser, { apple: true, location });
    try {
      await page.goto(url("me/world/5/easy/QA-SF-FALLBACK?solo=1"));
      await skipGuide(page);
      const allow = page.getByRole("button", { name: "Allow location", exact: true });
      const fallback = page.getByRole("button", { name: "Use San Francisco instead", exact: true });
      await shown(allow);
      await allow.click();
      if (location !== "never") {
        await shown(page.getByRole("button", { name: "Try location again" }));
        await page.getByRole("button", { name: "Try location again" }).click();
        await shown(page.getByRole("button", { name: "Try location again" }));
      }
      await fallback.click();
      await shown(start(page), 14000);
      assert.match(page.url(), /\/me\/world\//);
      await page.evaluate(() => window.__qa.deliverLateLocation?.());
      await pause(900);
      assert(await start(page).isVisible());
      assert.equal(await page.locator(".room-entrance").count(), 0);
      const data = await read(page);
      assert.equal(data.geo, location === "never" ? 1 : 2);
      assert.equal(data.watches, data.cleared);
      if (screenshotDir) {
        await page.screenshot({ path: pathJoin(screenshotDir, `sf-fallback-${location}.png`) });
      }
      await start(page).click();
      await shown(page.locator(".aim-scene"), 20000);
      assert.match(await page.locator(".round-aim-target").innerText(), /From Golden Gate Bridge/);
    } finally {
      await ctx.close();
    }
  }
  return "Denied, unavailable, timed-out and unanswered location; retry and explicit virtual origin enter lobby without GPS.";
});

record("iPhone City to city stays in lobby after a stale location callback", async (browser) => {
  const { ctx, page } = await context(browser, { apple: true, location: "never" });
  try {
    await page.goto(url("?solo=1"));
    await skipGuide(page);
    const allow = page.getByRole("button", { name: "Allow location", exact: true });
    await shown(allow);
    await allow.click();
    await page.getByRole("radio", { name: "City to city" }).locator("..").click();
    await shown(start(page), 14000);
    await page.waitForURL(/\/cities\//, { timeout: 14000 });
    await page.evaluate(() => window.__qa.deliverLateLocation?.());
    await pause(1500);
    assert(await start(page).isVisible());
    assert.equal(await page.locator(".room-entrance").count(), 0);
    assert.equal(await page.getByRole("radio", { name: "City to city" }).first().isChecked(), true);
    assert.deepEqual(
      await page.evaluate(() => [window.__qa.geo, window.__qa.watches, window.__qa.cleared]),
      [1, 1, 1],
    );
    return "A city-only course stays selected and the outstanding native read is canceled.";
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
      await useOnboardingRelay([mobile.ctx, desktop.ctx]);
      for (const profile of [mobile, desktop]) {
        await profile.page.goto(url());
        await skipGuide(profile.page);
      }
      const quick = (page) => page.getByRole("link", { name: /Swipe to play/ });
      assert.match(await quick(mobile.page).getAttribute("href"), /\/me\/world-mix$/);
      assert.match(await quick(desktop.page).getAttribute("href"), /\/cities\/world-mix$/);
      await quick(desktop.page).click();
      const namePrompt = desktop.page.getByRole("dialog", { name: "Your name" });
      await shown(namePrompt);
      const nameInput = namePrompt.getByRole("textbox", { name: "Your name" });
      await nameInput.fill("Gopher");
      await namePrompt.getByRole("button", { name: "Continue" }).click();
      await shown(namePrompt.getByRole("alert"));
      await namePrompt.press("Escape");
      assert(await namePrompt.isVisible());
      await nameInput.fill("Desktop Player");
      await namePrompt.getByRole("button", { name: "Continue" }).click();
      await namePrompt.waitFor({ state: "hidden" });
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
      const mobileNamePrompt = mobile.page.getByRole("dialog", { name: "Your name" });
      await shown(mobileNamePrompt);
      await mobileNamePrompt.getByRole("textbox", { name: "Your name" }).fill("Mobile Player");
      await mobileNamePrompt.getByRole("button", { name: "Continue" }).click();
      await mobileNamePrompt.waitFor({ state: "hidden" });
      await shown(start(mobile.page));
      await mobile.page.waitForURL(/\/cities\/world-mix\//);
      assert(await mobile.page.getByRole("radio", { name: "City to city" }).isChecked());
      const { geo, motion, camera } = await read(mobile.page);
      assert.deepEqual({ geo, motion, camera }, { geo: 0, motion: 0, camera: 0 });
      return "device defaults and mandatory multiplayer name preserved; optional switch never requests sensors";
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
      const photo = await readFile(
        new URL("../apps/web/public/characters/01-classic.png", import.meta.url),
      );
      for (const { ctx } of players) {
        await ctx.route(
          /^https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//u,
          (route) =>
            route.fulfill({
              body: photo,
              contentType: "image/png",
              headers: { "access-control-allow-origin": "*" },
            }),
        );
      }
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
            window.__spokenTrivia = [];
            if (name === "Quiz Guest") localStorage.setItem("gopher.audio.muted", "true");
            // No system voices. Track the fetched MP3 through real Web Audio decoding and playback.
            if ("speechSynthesis" in window) {
              speechSynthesis.speak = (utterance) => {
                window.__spokenTrivia.push(utterance.text);
              };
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
          assert.equal(await page.locator(".trivia-answer-photo").count(), 0);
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
          await shown(card.locator(".trivia-answer-photo img"));
          await page.waitForFunction(() => {
            const image = document.querySelector(".trivia-answer-photo img");
            return image?.complete && image.naturalWidth > 0;
          });
          assert.match(
            await card.locator(".trivia-answer-photo figcaption a").first().getAttribute("href"),
            /^https:\/\/commons\.wikimedia\.org\//u,
          );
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
          const spoken = `The answer was ${name.replaceAll(" / ", ", ")}. ${fact}`;
          const countdown = card.getByRole("button", { name: "Show shot results" });
          await shown(countdown.locator(".advance-countdown-bar"));
          assert.match(await countdown.innerText(), /[1-9]\d?s/);
          const narration = { file: clip?.file, spoken };
          const played = async () =>
            page.evaluate(
              ({ file, spoken }) =>
                file
                  ? window.__decodedTriviaAudio.filter((value) => value === file).length
                  : window.__spokenTrivia.filter((value) => value === spoken).length,
              narration,
            );
          const waitForNarration = (count) =>
            page.waitForFunction(
              ({ file, spoken, count }) =>
                (file
                  ? window.__decodedTriviaAudio.filter((value) => value === file).length
                  : window.__spokenTrivia.filter((value) => value === spoken).length) >= count,
              { ...narration, count },
            );
          if (index === 0) {
            await waitForNarration(1);
            await card.getByRole("button", { name: "Replay answer" }).click();
            await waitForNarration(2);
          } else {
            assert.equal(await played(), 0);
            await card.locator("[data-scene-audio-toggle]").click();
            await waitForNarration(1);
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

record(
  "Expanded trivia speaks new clues and loads photographs only after a solo shot",
  async (browser) => {
    const { ctx, page } = await context(browser, { noWorker: true }, viewport(320, 568));
    try {
      const { readFile } = await import("node:fs/promises");
      const fixture = await readFile(
        new URL("../apps/web/public/characters/01-classic.png", import.meta.url),
      );
      let photoRequests = 0;
      await ctx.route(
        /^https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//u,
        (route) => {
          photoRequests++;
          return route.fulfill({
            body: fixture,
            contentType: "image/png",
            headers: { "access-control-allow-origin": "*" },
          });
        },
      );
      await ctx.addInitScript(() => {
        localStorage.setItem("gopher-guide-completed-v2", "yes");
        localStorage.setItem("gopher.audio.muted", "false");
        window.__spokenTrivia = [];
        speechSynthesis.speak = (utterance) => {
          window.__spokenTrivia.push(utterance.text);
        };
        speechSynthesis.getVoices = () => [];
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type === "webgl" || type === "webgl2"
            ? null
            : getContext.call(this, type, ...args);
        };
      });
      await page.goto(url("cities/trivia-mixed/1/easy/QA-EXPANDED-TRIVIA?solo=1&seed=1"));
      await shown(start(page), 20000);
      await start(page).click();
      const question = page.getByRole("region", { name: "Trivia question", exact: true });
      await shown(question, 20000);
      const clue = await question.getByRole("heading", { level: 2 }).innerText();
      await page.waitForFunction((line) => window.__spokenTrivia.includes(line), clue);
      assert.equal(photoRequests, 0);
      const skip = question.getByRole("button", { name: "Skip narration" });
      if (await skip.isVisible()) await skip.click();
      await question.waitFor({ state: "hidden", timeout: 20000 });
      const scene = page.locator(".aim-scene");
      await shown(scene, 22000);
      const fire = page.getByRole("button", { name: /^(Launch|Dig)( |$)/i }).first();
      for (let i = 0; i < 30 && !(await fire.isVisible()); i++) {
        await scene.press("ArrowUp");
        await pause(160);
      }
      assert.equal(photoRequests, 0);
      await fire.click();
      const reveal = page.getByRole("region", { name: "Trivia answer", exact: true });
      const skipReplay = page.getByRole("button", { name: "Skip to results", exact: true });
      await shown(skipReplay.or(reveal).first(), 28000);
      if (await skipReplay.isVisible()) await skipReplay.click().catch(() => undefined);
      await shown(reveal, 18000);
      await shown(reveal.locator(".trivia-answer-photo img"));
      const name = await reveal.getByRole("heading", { level: 2 }).innerText();
      const fact = (await reveal.locator(".trivia-answer-fact").innerText()).replace(
        /^Fun fact:\s*/u,
        "",
      );
      await page.waitForFunction(
        (line) => window.__spokenTrivia.includes(line),
        `The answer was ${name.replaceAll(" / ", ", ")}. ${fact}`,
      );
      assert.equal(photoRequests, 1);
      const layout = await reveal.evaluate((element) => {
        const box = element.querySelector(".trivia-round-card").getBoundingClientRect();
        return {
          top: box.top,
          bottom: box.bottom,
          height: innerHeight,
          scroll: element.scrollHeight - element.clientHeight,
        };
      });
      assert.ok(
        layout.top >= 0 && layout.bottom <= layout.height && layout.scroll <= 1,
        JSON.stringify(layout),
      );
      await reveal.getByRole("button", { name: "Show shot results" }).click();
      await shown(page.getByRole("region", { name: "Round results", exact: true }), 20000);
      return "new clue and answer spoken, no photo during aim, credited photo after shot, compact layout and results";
    } finally {
      await ctx.close();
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

record(
  "Offline only settings switch makes a solo lobby and keeps updates independent",
  async (browser) => {
    const width = viewport(390, 844);
    const host = await context(browser, {}, width);
    const guest = await context(browser, {}, width);
    try {
      await useOnboardingRelay([host.ctx, guest.ctx]);
      await Promise.all(
        [host.ctx, guest.ctx].map((ctx) =>
          ctx.addInitScript(() => {
            localStorage.setItem("gopher-guide-completed-v2", "yes");
          }),
        ),
      );
      await host.page.goto(url("cities/world/3/easy/QAOFFLINE"));
      await shown(start(host.page));
      await guest.page.goto(url("cities/world/3/easy/QAOFFLINE"));
      await shown(start(guest.page));
      await shown(host.page.locator(".room-lobby-members li").nth(1));
      await host.page.getByRole("button", { name: "Settings", exact: true }).click();
      const settings = host.page.getByRole("dialog", { name: "Settings" });
      const offline = settings.getByRole("switch", { name: "Offline only" });
      const updates = settings.getByRole("switch", { name: "Allow game updates" });
      assert.equal(await offline.getAttribute("aria-checked"), "false");
      assert.equal(await updates.count(), 0, "Update opt-out is unavailable while online");
      await settings.getByRole("button", { name: "Help & updates" }).click();
      await shown(settings.getByRole("link", { name: /Check for updates/ }));
      await offline.click();
      assert.equal(await offline.getAttribute("aria-checked"), "false");
      await settings.getByRole("button", { name: "Stay here" }).click();
      await offline.click();
      await settings.getByRole("button", { name: "Go offline" }).click();
      await shown(settings);
      await shown(offline);
      assert.equal(await offline.getAttribute("aria-checked"), "true");
      assert.equal(new URL(host.page.url()).searchParams.get("solo"), "1");
      assert.match(host.page.url(), /\/cities\/world\/3\/easy\//);
      assert.equal(new URL(guest.page.url()).searchParams.has("solo"), false);
      assert.equal(await updates.getAttribute("aria-checked"), "true");
      await settings.getByRole("button", { name: "Help & updates" }).click();
      await shown(settings.getByRole("link", { name: /Check for updates/ }));
      await updates.click();
      await shown(settings.getByText("Updates are paused in Offline only mode.", { exact: true }));
      assert.equal(await settings.getByRole("link", { name: /Check for updates/ }).count(), 0);
      assert.equal(new URL(host.page.url()).searchParams.get("solo"), "1");
      await host.page.reload();
      await host.page.getByRole("button", { name: "Settings", exact: true }).click();
      assert.equal(await offline.getAttribute("aria-checked"), "true");
      assert.equal(await updates.getAttribute("aria-checked"), "false");
      await offline.click();
      await shown(settings);
      assert.equal(await offline.getAttribute("aria-checked"), "false");
      assert.equal(await updates.count(), 0);
      await settings.getByRole("button", { name: "Help & updates" }).click();
      await shown(settings.getByRole("link", { name: /Check for updates/ }));
      await offline.click();
      await shown(updates);
      if (screenshotDir)
        await host.page.screenshot({ path: pathJoin(screenshotDir, "settings-offline-only.png") });
      await settings.getByRole("button", { name: "Close settings" }).click();
      await start(host.page).click();
      await shown(host.page.locator(".round-aim-target"));
      return "real app lobby: cancel preserves the room; confirmed switch opens solo; update toggle persists and solo still starts";
    } finally {
      await Promise.all([host.ctx.close(), guest.ctx.close()]);
    }
  },
);

record("Settings interiors and illustrated help work at 320px", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(320, 650));
  try {
    await useOnboardingRelay([ctx]);
    await ctx.addInitScript(() => localStorage.setItem("gopher-guide-completed-v2", "yes"));
    await page.goto(url("cities/world/5/easy/QASETTINGS"));
    const drag = page.getByRole("radio", { name: "Drag the screen", exact: true }).locator("..");
    await Promise.race([shown(start(page)), shown(drag)]);
    if (await drag.isVisible()) await drag.click();
    await shown(start(page));
    const settings = page.getByRole("dialog", { name: "Settings", exact: true });
    await page.getByRole("button", { name: "Settings", exact: true }).click();

    const sections = [
      ["Game rules", "Course"],
      ["Aiming & location", "Aiming on this device"],
      ["Location photos", "Mapillary photos"],
      ["Sharing & multiplayer", "Game homepage"],
      ["Help & updates", "Game version"],
      ["How to play & FAQ", "FAQ"],
    ];
    assert.equal(
      await settings.locator(".settings-section-toggle[aria-expanded='true']").count(),
      0,
    );
    for (const [name, content] of sections) {
      const trigger = settings.getByRole("button", { name, exact: true });
      await trigger.click();
      const panelId = await trigger.getAttribute("aria-controls");
      const panel = settings.locator(`[id="${panelId}"]`);
      await shown(panel.getByText(content, { exact: true }));
      assert.equal(
        await settings.locator(".settings-section-toggle[aria-expanded='true']").count(),
        1,
      );
      assert.equal(
        await panel.evaluate((element) => element.scrollWidth === element.clientWidth),
        true,
      );
    }

    const centered = async () =>
      guide(page).evaluate((dialog) => {
        const rect = dialog.getBoundingClientRect();
        const below = innerHeight - rect.bottom;
        return rect.height <= innerHeight * 0.82 + 1 && Math.abs(rect.top - below) <= 1;
      });

    const before = page.url();
    const faq = settings.getByRole("button", { name: /^FAQ/ });
    await faq.click();
    await shown(guide(page).locator(".guide-topic-list"));
    assert(await centered(), "The FAQ leaves air above and below even when it needs to scroll.");
    await page.keyboard.press("Escape");
    await guide(page).waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.textContent?.trim().startsWith("FAQ"));
    const instructions = settings.getByRole("button", { name: /^How to play(?! & FAQ)/ });
    await instructions.click();
    await shown(guide(page).locator(".guide-lesson:not([hidden])"));
    assert(await centered(), "The guide fits and centers instead of pinning itself to the top.");
    const watchLabel = guide(page)
      .getByRole("button", { name: "Watch video", exact: true })
      .locator("span")
      .first();
    assert(
      await watchLabel.evaluate((label) => {
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getClientRects().length === 1;
      }),
      "The Watch video label fits on one line on the narrow guide.",
    );
    assert.equal(await guide(page).locator(".guide-topic-list").count(), 0);
    const dismiss = guide(page).locator(".guide-dismiss button");
    await shown(dismiss);
    assert.equal(await guide(page).locator("time").count(), 1);
    assert(
      await guide(page)
        .locator(".guide-dismiss time")
        .evaluate(
          (timestamp) =>
            timestamp.getBoundingClientRect().top >=
            (timestamp.closest("footer")?.querySelector("button")?.getBoundingClientRect().bottom ??
              Infinity),
        ),
    );
    assert(
      await dismiss.evaluate((button) => {
        const rect = button.getBoundingClientRect();
        const body = button.closest("dialog")?.querySelector(".guide-body");
        return rect.height >= 48 && body && rect.top >= body.getBoundingClientRect().bottom;
      }),
    );
    await skipGuide(page);
    await page.waitForFunction(() =>
      document.activeElement?.textContent?.trim().startsWith("How to play"),
    );
    assert.equal(page.url(), before);
    return "all six settings sections fit; guide and FAQ open directly and return focus in place";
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
    assert.deepEqual(await sender.page.evaluate(() => window.__shared), {
      title: "Join my Gopher Slingshot room",
      url: roomLink,
    });
    assert.equal(await sender.page.locator("dialog[open]").count(), 0);
    await sender.page.evaluate(() => {
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: () => Promise.reject(new DOMException("Dismissed", "AbortError")),
      });
    });
    await lobbyShare.click();
    assert.equal(await sender.page.locator("dialog[open]").count(), 0);
    await sender.page.evaluate(() => {
      Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    });
    await lobbyShare.click();
    await shown(copyDialog);
    assert.equal(await selectedLink.inputValue(), roomLink);
    await shown(copyDialog.getByText("Sharing unavailable. Copy a link instead."));
    await homeChoice.click();
    await copySelected.click();
    await shown(copyDialog.getByText("Link copied.", { exact: true }));
    assert.equal(await sender.page.evaluate(() => window.__copied), newGame);
    await copyDialog.getByRole("button", { name: "Close", exact: true }).click();
    await copyDialog.waitFor({ state: "hidden" });
    assert(await lobbyShare.evaluate((button) => document.activeElement === button));

    await sender.page.getByRole("button", { name: "Settings", exact: true }).click();
    const settings = sender.page.getByRole("dialog", { name: "Settings", exact: true });
    await settings.getByRole("button", { name: "Sharing & multiplayer", exact: true }).click();
    assert.equal(await settings.getByLabel("Game homepage link").inputValue(), newGame);
    await shown(settings.getByRole("heading", { name: "Invite to this room" }));
    const invite = await settings.getByLabel("Current room link").inputValue();
    assert.match(invite, /\/QASHARE$/);
    await settings.getByRole("button", { name: "Copy invite link", exact: true }).click();
    assert.equal(await sender.page.evaluate(() => window.__copied), invite);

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

record("Lobby selects the centered character without a confirmation", async (browser) => {
  const host = await context(browser);
  const guest = await context(browser);
  try {
    await useOnboardingRelay([host.ctx, guest.ctx]);
    for (const [client, name] of [
      [host, "Juniper"],
      [guest, "Spruce"],
    ]) {
      await client.ctx.addInitScript((name) => {
        localStorage.setItem("gopher-guide-completed-v2", "yes");
        localStorage.setItem("gopher-room-name", name);
      }, name);
    }
    const address = url("cities/world/2/easy/QASPOTLIGHT");
    await host.page.goto(address);
    await shown(start(host.page));
    await guest.page.goto(address);
    await shown(start(guest.page));

    const outfitOf = (page, name) =>
      page
        .locator(".room-lobby-members li")
        .filter({ hasText: name })
        .locator(".room-lobby-costume");
    const hostOutfit = outfitOf(host.page, "Juniper");
    const seenByGuest = outfitOf(guest.page, "Juniper");
    const guestOutfit = outfitOf(host.page, "Spruce");
    await shown(hostOutfit);
    await shown(seenByGuest);
    await shown(guestOutfit);
    const previous = (await hostOutfit.innerText()).trim();
    const reserved = (await guestOutfit.innerText()).trim();

    await host.page.getByRole("button", { name: "Next character", exact: true }).click();
    const centered = (await host.page.locator(".wardrobe-caption p").innerText()).trim();
    assert.notEqual(centered, previous);
    assert.notEqual(centered, reserved);
    await shown(hostOutfit.filter({ hasText: centered }));
    await shown(seenByGuest.filter({ hasText: centered }));
    assert.equal(await host.page.locator(".wardrobe-inline .wardrobe-checkmark").count(), 0);

    await start(host.page).click();
    await shown(host.page.locator(".round-aim-target"));
    await shown(guest.page.locator(".round-aim-target"));
    return "centering updates both rosters and keeps the other player's reserved costume";
  } finally {
    await Promise.all([host.ctx.close(), guest.ctx.close()]);
  }
});

record("Locked gophers can be previewed and tapping the mobile monkey spins", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(390, 800));
  try {
    await ctx.addInitScript(() => {
      localStorage.setItem("gopher-guide-completed-v2", "yes");
      localStorage.setItem("gopher-room-name", "Juniper");
    });
    await page.goto(url("cities/world/2/easy/QALOCKED?solo=1"));
    await shown(start(page));
    const canvas = page.locator(".wardrobe-inline canvas").first();
    await shown(
      page.locator('.wardrobe-inline .wardrobe-view[data-preview="ready"] canvas'),
      25000,
    );
    const owned = page.locator(".room-lobby-members .room-lobby-costume").first();
    await shown(owned);
    const saved = (await owned.innerText()).trim();
    await canvas.focus();
    await page.keyboard.press("End");
    const unlock = page.getByRole("button", { name: "How to unlock Ember Ace", exact: true });
    await shown(unlock);
    assert.equal((await owned.innerText()).trim(), saved);
    await unlock.click();
    await shown(page.locator(".wardrobe-unlock-details").getByText("Deadeye", { exact: true }));
    if (screenshotDir)
      await page.screenshot({ path: pathJoin(screenshotDir, "lobby-locked-gopher.png") });
    const myGopher = page
      .locator(".wardrobe-unlock-details")
      .getByRole("button", { name: "My Gopher", exact: true });
    await shown(myGopher);
    await myGopher.click();
    await shown(page.getByRole("dialog", { name: "My Gopher", exact: true }));
    await page.keyboard.press("Escape");
    await unlock.click();

    const rect = await canvas.boundingBox();
    assert(rect, "mobile canvas is visible");
    // At this compact viewport the monkey's head lies just right of the outer seat.
    await canvas.click({ position: { x: rect.width * 0.926, y: rect.height * 0.469 } });
    await unlock.waitFor({ state: "hidden" });
    const centered = (await page.locator(".wardrobe-caption p").innerText()).trim();
    await shown(owned.filter({ hasText: centered }));
    return "locked Ember Ace explains Deadeye without selecting it, and the compact monkey spins";
  } finally {
    await ctx.close();
  }
});

record("Lobby stamp gag plays dialogue and stops when interrupted", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(390, 800));
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const sources = [];
    page.on("request", (request) => {
      if (/\/audio\/v1\/lobby_stampede\.mp3$/.test(new URL(request.url()).pathname))
        sources.push(request.url());
    });
    await ctx.addInitScript(() => {
      localStorage.setItem("gopher-guide-completed-v2", "yes");
      localStorage.setItem("gopher.audio.v1", JSON.stringify({ music: false }));
      const start = AudioBufferSourceNode.prototype.start;
      const stop = AudioBufferSourceNode.prototype.stop;
      window.__stampPlayback = [];
      window.__stampDecoded = [];
      const decode = AudioContext.prototype.decodeAudioData;
      AudioContext.prototype.decodeAudioData = async function (...args) {
        const buffer = await decode.apply(this, args);
        window.__stampDecoded.push(buffer.duration);
        return buffer;
      };
      let current;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.duration > 5.8 && this.buffer.duration < 6) {
          current = this;
          window.__stampPlayback.push("start");
        }
        return start.apply(this, args);
      };
      AudioBufferSourceNode.prototype.stop = function (...args) {
        if (current === this) window.__stampPlayback.push("stop");
        return stop.apply(this, args);
      };
    });
    await page.goto(url("cities/world/2/easy/QASTAMPAUDIO?solo=1"));
    await shown(start(page));
    const canvas = page.locator('.wardrobe-inline .wardrobe-view[data-preview="ready"] canvas');
    await shown(canvas, 25000);
    await page.locator(".wardrobe-caption").click();
    await canvas.evaluate((node) => node.focus());
    await shown(canvas.and(page.locator('[data-lobby-cameo="lobby-stampede"]')), 34000);
    await shown(page.locator(".gopher-caption").getByText("Oh no, oh no!"));
    await shown(page.locator(".gopher-caption").getByText("Help me, I’m flat!"));
    assert.equal(sources.length, 1);
    assert.deepEqual(
      await page.evaluate(() => window.__stampPlayback),
      ["start"],
      JSON.stringify(await page.evaluate(() => window.__stampDecoded)),
    );
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => window.__stampPlayback.join(",") === "start,stop");
    return "real lobby loads the dub once, captions both lines, and stops the clip when interrupted";
  } finally {
    await ctx.close();
  }
});

record("Lobby costume hops use different character sounds", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(390, 800));
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await ctx.addInitScript(() => {
      localStorage.setItem("gopher-guide-completed-v2", "yes");
      localStorage.setItem("gopher.audio.v1", JSON.stringify({ music: false }));
    });
    const clips = [];
    page.on("response", (response) => {
      const clip = new URL(response.url()).pathname.split("/").at(-1);
      if (clip?.startsWith("select_") && response.ok()) clips.push(clip);
    });
    await page.goto(url("cities/world/2/easy/QACASTAUDIO?solo=1"));
    await shown(start(page));
    await shown(
      page.locator('.wardrobe-inline .wardrobe-view[data-preview="ready"] canvas'),
      25000,
    );
    const next = page.getByRole("button", { name: "Next character" });
    for (const count of [1, 2]) {
      const response = page.waitForResponse(
        (res) => res.url().includes("/audio/v1/select_") && res.ok(),
      );
      await next.click();
      await response;
      assert.equal(clips.length, count);
    }
    assert.equal(new Set(clips).size, 2);
    return clips.join(", ");
  } finally {
    await ctx.close();
  }
});

record("Public launch privacy shows both choices and remembers the setting", async (browser) => {
  const { ctx, page } = await context(browser, {}, viewport(390, 844));
  try {
    await ctx.addInitScript(() => localStorage.setItem("gopher-guide-completed-v2", "yes"));
    await page.goto(url("cities/world/2/easy/PM-QAMASK?solo=1"));
    await shown(start(page));
    const open = async () => {
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      const settings = page.getByRole("dialog", { name: "Settings", exact: true });
      await settings.getByRole("button", { name: "Aiming & location", exact: true }).click();
      return settings;
    };
    const settings = await open();
    const nearby = settings.getByRole("radio", { name: "Within 20 miles", exact: true });
    const city = settings.getByRole("radio", { name: "Show San Francisco", exact: true });
    assert.equal(await nearby.isChecked(), true);
    await city.check();
    assert.equal(await city.isChecked(), true);
    if (screenshotDir)
      await page.screenshot({ path: pathJoin(screenshotDir, "public-launch-privacy.png") });
    await page.reload();
    await shown(start(page));
    await open();
    assert.equal(await city.isChecked(), true);
    return "both privacy options visible in actual lobby Settings; choice persists on reload";
  } finally {
    await ctx.close();
  }
});

record("Two browsers exchange nearby and San Francisco public shots", async (browser) => {
  const host = await context(browser, { apple: true, motion: "ready" });
  const guest = await context(browser, {
    apple: true,
    motion: "ready",
    coords: { latitude: 45.13171, longitude: -121.89122, accuracy: 8 },
  });
  try {
    const players = [host, guest];
    await useOnboardingRelay(players.map(({ ctx }) => ctx));
    await Promise.all(
      players.map(({ ctx }, index) =>
        ctx.addInitScript(
          (mode) => {
            localStorage.setItem("gopher-guide-completed-v2", "yes");
            localStorage.setItem("gopher.public-launch-privacy", mode);
          },
          index === 0 ? "nearby" : "different-city",
        ),
      ),
    );
    for (const { page } of players) {
      await page.goto(url("me/world/1/easy/PM-QALANDING"));
      const allow = page.getByRole("button", { name: "Allow location", exact: true });
      const manual = page
        .getByRole("radio", { name: "Drag the screen", exact: true })
        .locator("..");
      const controls = start(page).or(allow).or(manual).first();
      await shown(controls, 14000);
      if (await allow.isVisible()) await allow.click();
      await Promise.race([shown(start(page), 14000), shown(manual, 14000)]);
      if (await manual.isVisible()) await manual.click();
      await shown(start(page), 14000);
    }
    await shown(host.page.locator(".room-lobby-members li").nth(1));
    await start(host.page).click();
    for (const { page } of players) {
      const scene = page.locator(".aim-scene");
      await shown(scene, 18000);
      const fire = page.getByRole("button", { name: /^(Launch|Dig)( |$)/i }).first();
      for (let i = 0; i < 30 && !(await fire.isVisible()); i++) {
        await scene.press("ArrowUp");
        await page.waitForTimeout(150);
      }
      await fire.click();
    }
    const getRoomShots = async (page) =>
      page.evaluate(() => {
        const key = Object.keys(sessionStorage).find((key) =>
          key.includes("room-log-v1:PM-QALANDING:"),
        );
        if (!key) return [];
        return JSON.parse(sessionStorage.getItem(key)).filter(
          (event) => event.body?.kind === "shot",
        );
      });
    const recorded = [];
    for (const { page } of players) {
      await page.waitForFunction(
        () => {
          const key = Object.keys(sessionStorage).find((key) =>
            key.includes("room-log-v1:PM-QALANDING:"),
          );
          if (!key) return false;
          return (
            JSON.parse(sessionStorage.getItem(key)).filter((event) => event.body?.kind === "shot")
              .length === 2
          );
        },
        undefined,
        { timeout: 20000 },
      );
      const events = await getRoomShots(page);
      assert.equal(events.length, 2);
      assert(!JSON.stringify(events).includes("geo:gps:"), "No GPS origin in peer room events");
      const own = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((key) => {
          const item = localStorage.getItem(key);
          return key.startsWith("gopher-local-shot-v1:") && item?.includes("PM-QALANDING");
        });
        return key ? JSON.parse(localStorage.getItem(key)) : null;
      });
      assert(own?.origin?.id.startsWith("geo:gps:"), "This player keeps their true origin locally");
      assert(own?.scored?.landing, "The real shot has a landing");
      recorded.push(own.scored);
    }
    const shared = (await getRoomShots(guest.page)).map(({ body }) => body.scored);
    const nearby = shared.find((score) => score.launch.originId.startsWith("geo:virtual:"));
    const sf = shared.find((score) => score.launch.originId === "sf");
    assert.notDeepEqual(nearby.publicShot.landing, recorded[0].landing);
    assert.equal(nearby.score, recorded[0].score);
    assert.notDeepEqual(sf.publicShot.landing, recorded[1].landing);
    assert.equal(sf.score, recorded[1].score);
    for (const shot of [nearby, sf]) {
      assert(Number.isFinite(shot.publicShot.miss.bearingDeg));
      assert(Number.isFinite(shot.publicShot.miss.percent));
    }
    return "actual app profiles exchanged both modes; both preserved the true score and shared a translated landing";
  } finally {
    await Promise.all([host.ctx.close(), guest.ctx.close()]);
  }
});

record("First replay displays one round counter at phone widths", async (browser) => {
  for (const width of [360, 390]) {
    const { ctx, page } = await context(browser, {}, viewport(width, 844));
    try {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(url("cities/world/5/easy/QA-REPLAY-LABEL?solo=1"));
      await skipGuide(page);
      await shown(start(page), 14000);
      await start(page).click();
      const scene = page.locator(".aim-scene");
      await shown(scene, 20000);
      const fire = page.getByRole("button", { name: /^(Launch|Dig)( |$)/i }).first();
      for (let i = 0; i < 30 && !(await fire.isVisible()); i++) {
        await scene.press("ArrowUp");
        await pause(150);
      }
      await fire.click();
      const counter = page.locator(".launch-preview .review-round-count");
      await shown(counter, 25000);
      assert.equal(await counter.innerText(), "Round 1 of 5");
      assert.equal(await counter.locator(".review-round-fraction").isVisible(), false);
      if (screenshotDir) {
        await page.screenshot({
          path: pathJoin(screenshotDir, `first-replay-counter-${width}.png`),
        });
      }
    } finally {
      await ctx.close();
    }
  }
  return "Only the long round counter appears on first replay, before the globe is opened.";
});

record("Download a video of an actual fired replay", async (browser) => {
  const { ctx, page } = await context(browser);
  try {
    await page.goto(url("cities/world/3/easy/QAVIDEO?solo=1"));
    await skipGuide(page);
    await shown(start(page), 14000);
    await start(page).click();
    const scene = page.locator(".aim-scene");
    await shown(scene, 20000);
    const fire = page.getByRole("button", { name: /^(Launch|Dig)( |$)/i }).first();
    for (let i = 0; i < 30 && !(await fire.isVisible()); i++) {
      await scene.press("ArrowUp");
      await pause(150);
    }
    await fire.click();
    const download = page.getByRole("button", { name: "Download video", exact: true });
    const skip = page.getByRole("button", { name: "Skip to results", exact: true });
    await shown(download.or(skip).first(), 25000);
    if (await skip.isVisible()) await skip.click().catch(() => undefined);
    await shown(download, 18000);
    await download.click();
    const dialog = page.getByRole("dialog", { name: "Replay video" });
    await shown(dialog);
    const save = dialog.getByRole("link", { name: "Save video" });
    await shown(save, 50000).catch(async (error) => {
      throw new Error(String(error) + "\n" + (await dialog.innerText()));
    });
    await page.waitForFunction(() => {
      const video = document.querySelector(".replay-export video");
      return video?.readyState >= 2 && video.videoWidth === 854 && video.videoHeight === 480;
    });
    assert.match(await dialog.locator("video").getAttribute("src"), /^blob:/);
    const [file] = await Promise.all([page.waitForEvent("download"), save.click()]);
    assert.match(file.suggestedFilename(), /^gopher-round-1\.(mp4|webm)$/);
    if (screenshotDir) {
      await file.saveAs(pathJoin(screenshotDir, file.suggestedFilename()));
      await page.screenshot({ path: pathJoin(screenshotDir, "gopher-replay-download.png") });
    }
    assert.equal(await file.failure(), null);
    await dialog.getByRole("button", { name: "Close video export" }).click();
    await dialog.waitFor({ state: "hidden" });
    return "real scored shot replay recorded on demand and downloaded as an 854×480 video";
  } finally {
    await ctx.close();
  }
});

record("Open a friend's one-shot challenge and reach the lobby", async (browser) => {
  async function fire(page) {
    const scene = page.locator(".aim-scene");
    await shown(scene, 22000);
    const fireButton = page.getByRole("button", { name: /^(Launch|Dig)( |$)/i }).first();
    for (let i = 0; i < 30 && !(await fireButton.isVisible()); i++) {
      await scene.press("ArrowUp");
      await pause(160);
    }
    await fireButton.click();
  }
  const sender = await context(browser);
  let link;
  try {
    await sender.page.addInitScript(() => {
      localStorage.setItem("gopher-room-name", "Scout");
      Object.defineProperty(navigator, "share", {
        value: async ({ url }) => {
          window.nativeChallengeLink = url;
        },
        configurable: true,
      });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value) => {
            window.testChallengeLink = value;
          },
        },
        configurable: true,
      });
    });
    await sender.page.goto(url("cities/world/5/easy/QA-CHALLENGE?solo=1"));
    await skipGuide(sender.page);
    await shown(start(sender.page), 15000);
    await start(sender.page).click();
    await fire(sender.page);
    const share = sender.page.getByRole("button", { name: "Share this shot" });
    const skip = sender.page.getByRole("button", { name: "Skip to results", exact: true });
    await shown(share.or(skip).first(), 25000);
    if (await skip.isVisible()) await skip.click().catch(() => undefined);
    await shown(share, 20000);
    const download = sender.page.getByRole("button", { name: "Download video", exact: true });
    await shown(download);
    assert.equal(await share.innerText(), "", "sharing has no visible label");
    assert.equal(await download.innerText(), "", "downloading has no visible label");
    for (const width of [320, 390]) {
      await sender.page.setViewportSize({ width, height: 844 });
      const expected =
        width === 320
          ? ".review-round-count[data-compact]"
          : ".review-round-count:not([data-compact])";
      await shown(sender.page.locator(".review-toolbar " + expected));
      if (screenshotDir) {
        await sender.page.screenshot({
          path: pathJoin(screenshotDir, `challenge-toolbar-${width}.png`),
        });
      }
      const bounds = await sender.page.locator(".review-toolbar").evaluate((toolbar) => {
        const buttons = [...toolbar.querySelectorAll("button")];
        const home = document.querySelector(".home-button");
        if (home) buttons.push(home);
        return buttons.map((button) => {
          const { left, right, top, width, height } = button.getBoundingClientRect();
          return { left, right, top, width, height };
        });
      });
      assert.equal(bounds.length, 5, "audio, replay, download, share, and home");
      for (const [index, button] of bounds.entries()) {
        assert(button.left >= 0 && button.right <= width, "toolbar button must fit on screen");
        assert(button.width >= 44 && button.height >= 44, "toolbar targets are at least 44px");
        assert(Math.abs(button.top - bounds[0].top) < 2, "all controls stay on one row");
        if (index > 0) assert(button.left >= bounds[index - 1].right, "controls cannot overlap");
      }
    }
    if (screenshotDir) {
      await share.scrollIntoViewIfNeeded();
      await sender.page.screenshot({ path: pathJoin(screenshotDir, "challenge-share-button.png") });
    }
    await share.click();
    const shareDialog = sender.page.getByRole("dialog", { name: "Share this shot" });
    await shown(shareDialog);
    const qrToggle = shareDialog.getByRole("button", { name: "Show QR code" });
    assert.equal(await qrToggle.getAttribute("aria-expanded"), "false");
    assert.equal(await qrToggle.innerText(), "", "the collapsed QR control is icon-only");
    assert.equal(
      await shareDialog.getByRole("img", { name: "QR code for this shot challenge" }).count(),
      0,
    );
    for (const width of [320, 390]) {
      await sender.page.setViewportSize({ width, height: 844 });
      const buttons = await shareDialog
        .locator(".challenge-share-actions > button")
        .evaluateAll((items) =>
          items.map((button) => {
            const { left, right, top, width, height } = button.getBoundingClientRect();
            return { left, right, top, width, height };
          }),
        );
      assert.equal(buttons.length, 3);
      for (const [index, button] of buttons.entries()) {
        assert(button.left >= 0 && button.right <= width, "share dialog controls must fit");
        assert(button.width >= 44 && button.height >= 44, "share dialog targets are at least 44px");
        assert(
          Math.abs(button.top - buttons[0].top) < 2,
          "Copy link, Share, and QR stay on one row",
        );
        if (index > 0) assert(button.left >= buttons[index - 1].right, "controls cannot overlap");
      }
    }
    assert.equal(await sender.page.evaluate(() => window.testChallengeLink), undefined);
    assert.match(await shareDialog.innerText(), /one-shot challenge.*quick tutorial/);
    if (screenshotDir)
      await sender.page.screenshot({ path: pathJoin(screenshotDir, "challenge-share-dialog.png") });
    await sender.page.keyboard.press("Escape");
    await shareDialog.waitFor({ state: "hidden" });
    assert.equal(await share.evaluate((button) => button === document.activeElement), true);
    await share.click();
    await shareDialog.getByRole("button", { name: "Copy link" }).click();
    await shown(shareDialog.getByText("Link copied."));
    await sender.page.waitForFunction(() => Boolean(window.testChallengeLink));
    link = new URL(await sender.page.evaluate(() => window.testChallengeLink));
    assert.match(link.pathname, /\/challenge$/);
    assert.equal(link.searchParams.get("n"), "Scout");
    assert.match(link.searchParams.get("s"), /^\d+$/);
    assert(!link.href.includes("geo%3A"));
    await shareDialog.getByRole("button", { name: "Show QR code" }).click();
    const shotCode = shareDialog.getByRole("img", { name: "QR code for this shot challenge" });
    await shown(shotCode);
    const expected = qrCode(0, "M");
    expected.addData(link.href);
    expected.make();
    assert.equal(await shotCode.getAttribute("src"), expected.createDataURL(6, 24));
    if (screenshotDir)
      await sender.page.screenshot({ path: pathJoin(screenshotDir, "challenge-share-qr.png") });
    await shareDialog.getByRole("button", { name: "Hide QR code" }).click();
    await shotCode.waitFor({ state: "hidden" });
    await shareDialog.getByRole("button", { name: "Share", exact: true }).click();
    await shareDialog.waitFor({ state: "hidden" });
    assert.equal(await sender.page.evaluate(() => window.nativeChallengeLink), link.href);
  } finally {
    await sender.ctx.close();
  }
  const guest = await context(browser, { apple: true, motion: "ready" });
  await useOnboardingRelay([guest.ctx]);
  try {
    const { page } = guest;
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value) => {
            window.forwardedChallenge = value;
          },
        },
        configurable: true,
      });
    });
    await page.goto(link.href);
    await shown(page.getByRole("heading", { name: /You’re/ }), 20000);
    const readyModel = page.locator('.challenge-character [data-reward-preview="ready"] canvas');
    await shown(readyModel, 15000);
    const assignedCostume = await readyModel.getAttribute("data-character");
    const sourceCostume = link.searchParams.get("k");
    assert(sourceCostume);
    assert(assignedCostume && assignedCostume !== sourceCostume);
    if (screenshotDir)
      await page.screenshot({ path: pathJoin(screenshotDir, "challenge-intro.png") });
    await page.getByRole("button", { name: "Choose another character" }).click();
    const wardrobe = page.getByRole("dialog", { name: "Choose your character" });
    await shown(wardrobe, 15000);
    await wardrobe.getByRole("button", { name: "Next character" }).click();
    await wardrobe.getByRole("button", { name: /Lock in/ }).click();
    await wardrobe.waitFor({ state: "hidden" });
    await shown(readyModel, 15000);
    const chosenCostume = await readyModel.getAttribute("data-character");
    assert(chosenCostume && chosenCostume !== assignedCostume);

    await page.getByRole("button", { name: "Aim your shot" }).click();
    await shown(page.getByRole("complementary", { name: "Challenge aiming tutorial" }), 22000);
    await shown(page.getByText("Scout’s challenge"));
    assert.equal(await start(page).count(), 0);
    assert.equal(await page.evaluate(() => window.__qa.geo), 0);
    if (screenshotDir) {
      await page.screenshot({ path: pathJoin(screenshotDir, "challenge-aim.png") });
    }
    const motion = page.getByRole("button", { name: "Allow motion to aim by phone" });
    await motion.click();
    await page.waitForFunction(() => window.__qa.motion === 1);
    assert.equal(await page.evaluate(() => window.__qa.geo), 0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await fire(page);
    await shown(page.getByRole("group", { name: /3D .* animation/ }), 25000);
    assert.equal(await page.getByRole("button", { name: "Skip to results" }).count(), 0);
    const scores = page.getByLabel("Score comparison", { exact: true });
    await shown(scores, 75000);
    assert.match(await scores.innerText(), /Scout/);
    assert.match(
      await scores.innerText(),
      new RegExp(Number(link.searchParams.get("s")).toLocaleString("en-US")),
    );
    assert.equal(await page.locator(".aim-scene").count(), 0);
    await shown(page.locator(".challenge-globe canvas"), 12000);
    if (screenshotDir) {
      await pause(600);
      await page.screenshot({ path: pathJoin(screenshotDir, "challenge-results.png") });
    }
    await page.getByLabel("Name on your shared result").fill("Moxie");
    await page.getByRole("button", { name: "Share result", exact: true }).click();
    const forwardDialog = page.getByRole("dialog", { name: "Share your result" });
    await forwardDialog.getByRole("button", { name: "Share", exact: true }).click();
    await shown(forwardDialog.getByText("Sharing isn’t available here. Use Copy link instead."));
    await forwardDialog.getByRole("button", { name: "Copy link" }).click();
    await page.waitForFunction(() => Boolean(window.forwardedChallenge));
    const forwarded = new URL(await page.evaluate(() => window.forwardedChallenge));
    await forwardDialog.getByRole("button", { name: "Close" }).click();
    assert.equal(forwarded.searchParams.get("n"), link.searchParams.get("n"));
    assert.equal(forwarded.searchParams.get("s"), link.searchParams.get("s"));
    const later = JSON.parse(Buffer.from(forwarded.hash.slice(8), "base64url").toString("utf8"));
    assert.equal(later[0][0], "Moxie");
    assert(Number.isSafeInteger(later[0][1]));
    assert.notEqual(later[0][3], sourceCostume);
    await page.getByRole("link", { name: "Go to the lobby" }).click();
    await shown(start(page), 25000);
    return "a real sender shared, a fresh browser took one shot, replayed, compared both scores, and entered the lobby";
  } finally {
    await guest.ctx.close();
  }
});

record("Share a trivia challenge without revealing its answer", async (browser) => {
  async function fire(page) {
    const scene = page.locator(".aim-scene");
    await shown(scene, 22000);
    const button = page.getByRole("button", { name: /^(Launch|Dig)( |$)/i }).first();
    for (let i = 0; i < 30 && !(await button.isVisible()); i++) {
      await scene.press("ArrowUp");
      await pause(160);
    }
    await button.click();
  }
  const author = await context(browser);
  let urlToOpen;
  let clue;
  let answer;
  try {
    const { page } = author;
    await page.addInitScript(() => {
      localStorage.setItem("gopher-room-name", "Quiz Scout");
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value) => {
            window.triviaChallengeLink = value;
          },
        },
        configurable: true,
      });
    });
    await page.goto(url("cities/trivia-mixed/3/easy/QA-TRIVIA-CHALLENGE?solo=1"));
    await skipGuide(page);
    await shown(start(page), 15000);
    await start(page).click();
    const question = page.getByRole("region", { name: "Trivia question", exact: true });
    await shown(question, 20000);
    clue = await question.getByRole("heading", { level: 2 }).innerText();
    const skip = question.getByRole("button", { name: "Skip narration" });
    if (await skip.isVisible()) await skip.click();
    await question.waitFor({ state: "hidden", timeout: 20000 });
    await fire(page);
    const reveal = page.getByRole("region", { name: "Trivia answer", exact: true });
    await shown(reveal, 28000);
    answer = await reveal.getByRole("heading", { level: 2 }).innerText();
    await reveal.getByRole("button", { name: "Show shot results" }).click();
    const share = page.getByRole("button", { name: "Share this shot" });
    await shown(share, 20000);
    await share.click();
    await page
      .getByRole("dialog", { name: "Share this shot" })
      .getByRole("button", { name: "Copy link" })
      .click();
    await page.waitForFunction(() => Boolean(window.triviaChallengeLink));
    urlToOpen = new URL(await page.evaluate(() => window.triviaChallengeLink));
    assert(urlToOpen.searchParams.has("q"));
    assert.equal(urlToOpen.searchParams.has("t"), false);
  } finally {
    await author.ctx.close();
  }
  const recipient = await context(browser);
  try {
    const { page } = recipient;
    await page.goto(urlToOpen.href);
    await page.getByRole("button", { name: "Aim your shot" }).click();
    await shown(page.getByRole("heading", { name: clue, exact: true }), 20000);
    assert.equal(await page.getByRole("heading", { name: answer, exact: true }).count(), 0);
    if (screenshotDir)
      await page.screenshot({ path: pathJoin(screenshotDir, "trivia-challenge-question.png") });
    await fire(page);
    const reveal = page.getByRole("region", { name: "Trivia answer", exact: true });
    await shown(reveal.getByRole("heading", { name: answer, exact: true }), 30000);
    await reveal.getByRole("button", { name: "Show shot results" }).click();
    await shown(page.getByLabel("Score comparison", { exact: true }), 18000);
    assert.match(
      await page.getByLabel("Score comparison", { exact: true }).innerText(),
      /Quiz Scout/,
    );
    return "the actual clue carried from a scored trivia round, answer absent during aim, then answer and comparison after firing";
  } finally {
    await recipient.ctx.close();
  }
});

record(
  "A From here challenge offers a local fix or public city with no GPS prompt",
  async (browser) => {
    const route = "challenge?v=1&n=Scout&o=sf&t=dc&s=900&a=0&r=4&m=launch&c=0&p=1";
    const guest = await context(browser, { location: "ok", motion: "ready" }, viewport(320, 650));
    try {
      const { page } = guest;
      await page.goto(url(route));
      const location = page.getByRole("button", { name: "Use my location", exact: true });
      await shown(location, 18000);
      assert.deepEqual(await page.evaluate(() => [window.__qa.geo, window.__qa.watches]), [0, 0]);
      if (screenshotDir)
        await page.screenshot({ path: pathJoin(screenshotDir, "challenge-from-here.png") });
      await page.getByRole("button", { name: "Start from Golden Gate Bridge instead" }).click();
      await shown(page.locator(".aim-scene"), 18000);
      assert.deepEqual(await page.evaluate(() => [window.__qa.geo, window.__qa.watches]), [0, 0]);
      assert.match(await page.locator(".round-aim-target").innerText(), /From Golden Gate Bridge/);
      await page.reload();
      await location.click();
      await shown(page.locator(".aim-scene"), 22000);
      assert.match(await page.locator(".round-aim-target").innerText(), /From Current location/);
      assert.deepEqual(
        await page.evaluate(() => [window.__qa.geo, window.__qa.watches, window.__qa.cleared]),
        [1, 1, 1],
      );
      assert(!page.url().includes("geo%3A"));
      return "no location request until tapped; city alternative stays permission-free and local motion starts from a real resolved device fix";
    } finally {
      await guest.ctx.close();
    }
  },
);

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
