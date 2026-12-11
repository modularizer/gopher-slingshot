/** Exercise the shared shot barrier in two browser contexts with different clock settings. */
import assert from "node:assert/strict";
import { useOnboardingRelay } from "./onboarding-transport-fixture.mjs";

const questionRegion = (page) => page.getByRole("region", { name: "Trivia question", exact: true });
const reloadFreeClock = (page) =>
  page.evaluate(() => {
    const aim = '[aria-label="Aim the shot"]:not([inert])';
    return new Promise((resolve, reject) => {
      const observer = new MutationObserver(check);
      const alarm = setTimeout(() => {
        observer.disconnect();
        reject(new Error("The shared aim window never opened."));
      }, 15000);
      observer.observe(document.body, { attributes: true, subtree: true, childList: true });
      function check() {
        if (document.querySelector(aim)) {
          observer.disconnect();
          clearTimeout(alarm);
          resolve(performance.timeOrigin + performance.now());
        }
      }
      check();
    });
  });

async function setupClient(client, name, offsetMs, url) {
  await client.ctx.addInitScript(
    ({ name, offsetMs }) => {
      const originalNow = Date.now;
      Date.now = () => originalNow() + offsetMs;
      localStorage.setItem("gopher-guide-completed-v2", "yes");
      localStorage.setItem("gopher-room-name", name);
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === "webgl" || type === "webgl2" ? null : getContext.call(this, type, ...args);
      };
    },
    { name, offsetMs },
  );
  await client.page.goto(url);
}

async function shotStart(host, guest) {
  const absolute = await Promise.all([reloadFreeClock(host), reloadFreeClock(guest)]);
  const differenceMs = Math.abs(absolute[0] - absolute[1]);
  assert.ok(differenceMs < 300, `Shot opened ${differenceMs.toFixed(0)} ms apart`);
  return differenceMs;
}

export function sharedAimCases({ record, context, url, shown, start }) {
  for (const [mode, code] of [
    ["world", "SYNCWORLD"],
    ["trivia-mixed", "SYNCTRIVIA"],
  ]) {
    record(
      `Shared shot start: ${mode} on two devices with a 7-second clock offset`,
      async (browser) => {
        const host = await context(browser);
        const guest = await context(browser);
        try {
          await useOnboardingRelay([host.ctx, guest.ctx]);
          const room = url(`cities/${mode}/2/easy/${code}`);
          await setupClient(host, "Sync Host", 0, room);
          await setupClient(guest, "Sync Guest", 7000, room);
          const roster = host.page.getByRole("list", { name: "Players in the room" });
          await shown(roster.getByText("Sync Guest", { exact: false }), 14000);
          await start(host.page).click();
          if (mode === "world") {
            await host.page
              .locator('[aria-label="Aim the shot"][inert]')
              .waitFor({ state: "attached" });
            await guest.page
              .locator('[aria-label="Aim the shot"][inert]')
              .waitFor({ state: "attached" });
          } else {
            const hc = questionRegion(host.page);
            const gc = questionRegion(guest.page);
            await Promise.all([shown(hc), shown(gc)]);
            await hc.getByRole("button", { name: "Skip narration" }).click();
            assert.ok(await hc.getByRole("button", { name: "Waiting to aim" }).isDisabled());
            assert.ok(await gc.getByRole("button", { name: "Skip narration" }).isVisible());
            for (const { page } of [host, guest])
              assert.equal(
                await page.locator('[aria-label="Aim the shot"]:not([inert])').count(),
                0,
              );
          }
          const delta = await shotStart(host.page, guest.page);
          return `both opened aiming ${delta.toFixed(1)} ms apart; ${mode === "world" ? "ordinary lead-in" : "early narration skip did not unlock aiming"}`;
        } finally {
          await Promise.all([host.ctx.close(), guest.ctx.close()]);
        }
      },
    );
  }
}
