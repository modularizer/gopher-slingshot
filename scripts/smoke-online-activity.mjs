/** Exercise the actual Online Activity modal, with scoped simulated broker messages. */
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright"
);
const url = process.env.GAME_URL ?? "http://127.0.0.1:4173/";
const pendingPath = "cities/world/5/easy/PUBLIC-2-4";
const broker = `
export const RTCConfig = { getDefaults: () => ({ mqtt: { broker: "ws://127.0.0.1" } }) };
export class MQTTLoader {
  async load() {
    return { connect() {
      const handlers = {};
      const timer = setTimeout(() => handlers.connect?.(), 35);
      return {
        on(name, handle) { handlers[name] = handle; },
        subscribe(topic, ready) {
          if (topic.startsWith("gopher-online-v1-"))
            window.__receiveActivity = (text) => handlers.message?.(topic, new TextEncoder().encode(text));
          ready();
        },
        publish(topic, body) {
          if (topic.startsWith("gopher-online-v1-")) (window.__sentActivity ??= []).push(body);
        },
        end() { clearTimeout(timer); },
      };
    } };
  }
}
`;
const browser = await chromium.launch(
  process.env.CHROME_BIN
    ? {
        executablePath: process.env.CHROME_BIN,
        args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
      }
    : {},
);

try {
  for (const width of [320, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: width === 320 ? 568 : 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: "reduce",
    });
    try {
      await context.route("**/vendor/rtchat.esm.min.js", (route) =>
        route.fulfill({ body: broker, contentType: "application/javascript" }),
      );
      await context.addInitScript(() => {
        localStorage.setItem("gopher-guide-completed-v2", "yes");
        localStorage.setItem("gopher-activity-country", "US");
        Object.defineProperty(navigator, "connection", {
          configurable: true,
          value: Object.assign(new EventTarget(), {
            effectiveType: "4g",
            downlink: 10,
            saveData: false,
          }),
        });
      });
      const page = await context.newPage();
      await page.goto(url, { waitUntil: "domcontentloaded" });
      const trigger = page.locator(".game-online-count");
      await trigger.click();
      const modal = page.getByRole("dialog", { name: "Online activity", exact: true });
      const list = modal
        .getByRole("region", { name: "Public games", exact: true })
        .getByRole("list");
      assert.equal(await list.getByRole("listitem").count(), 5);
      assert.equal(await modal.getByText("Don’t share", { exact: true }).count(), 0);
      assert.equal(await modal.getByText("Your country", { exact: false }).count(), 0);
      assert.equal(await modal.getByText("Browse public rooms", { exact: true }).count(), 0);
      assert.notEqual(
        await modal
          .getByRole("checkbox", { name: "Share basic telemetry", exact: true })
          .evaluate((element) => getComputedStyle(element).accentColor),
        "auto",
      );
      assert(await list.evaluate((element) => element.scrollHeight > element.clientHeight));
      assert(await list.evaluate((element) => element.scrollWidth === element.clientWidth));
      // The app may pause presence while first-paint assets finish. Redeliver the same
      // two IDs like heartbeat retries; repeated pulses do not increase the count.
      await page.waitForFunction(
        (path) => {
          if (typeof window.__receiveActivity !== "function") return false;
          for (const id of ["111111111111111111111111", "222222222222222222222222"]) {
            window.__receiveActivity("h" + id);
            window.__receiveActivity("vl" + id + "/" + path);
          }
          return document
            .querySelector(".online-activity-list")
            ?.textContent?.includes("2 waiting");
        },
        pendingPath,
        { polling: 350 },
      );
      const first = list.getByRole("link").first();
      await first.getByText("2 waiting", { exact: true }).waitFor({ state: "visible" });
      assert.match(await first.getAttribute("href"), /\/cities\/world\/5\/easy\/PUBLIC-2-4$/);
      assert(
        await page.evaluate(() => !window.__sentActivity.some((body) => body.startsWith("c"))),
      );
      const fit = () =>
        modal.evaluate((dialog) => {
          const bounds = dialog.getBoundingClientRect();
          const footer = dialog.querySelector(".online-activity-footer").getBoundingClientRect();
          return {
            scrollable: dialog.scrollHeight > dialog.clientHeight,
            bottomClipped: bounds.bottom < footer.bottom || bounds.bottom > innerHeight,
            topClipped: bounds.top < 0,
          };
        });
      assert.deepEqual(await fit(), { scrollable: false, bottomClipped: false, topClipped: false });
      await list.getByRole("link").last().focus();
      assert(await list.evaluate((element) => element.scrollTop > 0));
      await list.evaluate((element) => (element.scrollTop = 0));
      const privacy = modal.getByRole("button", { name: "Privacy", exact: true });
      if (await privacy.count()) {
        await privacy.click();
        const disclosure = page.getByRole("dialog", {
          name: "Telemetry privacy",
          exact: true,
        });
        await disclosure.waitFor({ state: "visible" });
        await page.keyboard.press("Escape");
        await disclosure.waitFor({ state: "hidden" });
        assert(await privacy.evaluate((element) => document.activeElement === element));
      }
      assert.deepEqual(await fit(), { scrollable: false, bottomClipped: false, topClipped: false });
      if (process.env.SCREENSHOTS)
        await page.screenshot({ path: `${process.env.SCREENSHOTS}/online-activity-${width}.png` });
      await page.keyboard.press("Escape");
      await modal.waitFor({ state: "hidden" });
      assert(await trigger.evaluate((element) => document.activeElement === element));
      console.log(
        `PASS ${width}px: live room inline, five fallbacks, outer modal fits, only the public list scrolls, green telemetry, no country message`,
      );
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
