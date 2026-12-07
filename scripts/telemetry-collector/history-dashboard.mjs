/** Private views are served only by the existing loopback collector dashboard. */
import { usCountyNames } from "./history-store.mjs";
import { releaseStatus } from "./release-tracker.mjs";
import { localTime } from "./dashboard-time.mjs";
import { readFeedbackDashboard, readHistoryDashboard } from "./history-store.mjs";

const escape = (input) =>
  String(input ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[ch],
  );

const table = (headers, rows) =>
  `<div class="private-table"><table><thead><tr>${headers.map((header) => `<th scope="col">${header}</th>`).join("")}</tr></thead><tbody>${rows.map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const eventName = (code) =>
  escape(code?.replaceAll(".", " · ").replaceAll("-", " ") ?? "Not reported");
const short = (id) => id?.slice(0, 8) ?? "";
function profile(value, release) {
  try {
    const { os, osMajor, browser, browserMajor, form, country, build, deviceType, usArea } =
      JSON.parse(value);
    return {
      browser: escape([browser, browserMajor || ""].filter(Boolean).join(" ")),
      os: escape([os, osMajor || ""].filter(Boolean).join(" ")),
      form: escape(form),
      deviceType: escape(deviceType),
      country: escape(
        typeof usArea === "string" && Object.hasOwn(usCountyNames, usArea)
          ? usArea.length === 5
            ? [usCountyNames[usArea], usCountyNames[usArea.slice(0, 2)]].filter(Boolean).join(", ")
            : usCountyNames[usArea]
          : country || "Not shared",
      ),
      build: escape(build?.slice(0, 12) || "Unknown"),
      updateLabel: releaseStatus(build, release),
    };
  } catch {
    return {
      browser: "Unknown",
      os: "Unknown",
      form: "Unknown",
      deviceType: "Unknown",
      country: "Not shared",
      build: "Unknown",
      updateLabel: releaseStatus(undefined, release),
    };
  }
}
const stamp = (value, zone) =>
  Number.isFinite(value) ? escape(localTime(value, zone)) : "Not available";
const duration = (value) =>
  Number.isFinite(value)
    ? `${(value / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })} s`
    : "—";
const digits = (value) => Number(value ?? 0).toLocaleString("en-US");

export function liveCards(live, zone) {
  const groups = live?.groups ?? [];
  return `<section><h2>Live now</h2><div class="cards">
    <div><strong>${digits(live?.devices)}</strong><span>Connected installs</span></div>
    <div><strong>${digits(live?.lobbies)}</strong><span>Waiting lobbies</span></div>
    <div><strong>${digits(live?.games)}</strong><span>Active games</span></div>
    </div><p class="muted">Reporting installs only, based on the last 90 seconds. Player counts exclude the public online count. Older builds may not report waiting lobbies.</p>
    ${
      groups.length
        ? table(
            ["Active game", "Mode", "Reporting players"],
            groups.map((group) => [
              linkTo("game", group.game, zone),
              group.mode === "solo" ? "Solo" : "Group",
              digits(group.players),
            ]),
          )
        : ""
    }
    </section>`;
}
export function historyCards(stats) {
  const cards = [
    ["Installs ever seen", "visited"],
    ["Installs ever played", "played"],
    ["Installs ever finished", "finished"],
    ["Games started", "games"],
  ];
  return `<section class="private-history-cards"><h2>Private playtest totals</h2>
    <p class="muted">Reporting browser installs only. Public report counts cannot identify distinct players or games.</p>
    <div class="cards">${cards.map(([title, field]) => `<div><strong>${digits(stats?.[field])}</strong><span>${title}</span></div>`).join("")}</div></section>`;
}

function linkTo(kind, id, zone) {
  return `<a href="/?view=devices&amp;${kind}=${escape(id)}&amp;tz=${escape(zone)}">${escape(short(id))}</a>`;
}
const rate = (finished, played) => (played ? `${Math.round((finished * 100) / played)}%` : "—");
const breakdownValues = (row) => [
  digits(row.visited),
  digits(row.played),
  digits(row.finished),
  rate(row.finished, row.played),
];
export function cohortView(data) {
  if (!data.cohorts?.length) return "";
  const metrics = ["Installs seen", "Played", "Finished", "Finished / played"];
  return `<section><h2>Completion by browser</h2>${table(
    ["Browser", ...metrics],
    data.browsers.map((row) => [escape(row.browser), ...breakdownValues(row)]),
  )}
    <h3>Browser, device OS and app mode</h3>
    <p class="muted">Versions are major versions reported by the browser. Some hide their OS version. A single install can appear in more than one mode or version; row totals are not additive.</p>
    ${table(
      ["Browser", "OS", "Device", "App mode", ...metrics],
      data.cohorts.map((row) => [
        escape([row.browser, row.browser_major || ""].filter(Boolean).join(" ")),
        escape([row.os, row.os_major || ""].filter(Boolean).join(" ")),
        escape(row.device_type),
        row.form === "installed" ? "Installed PWA" : "Browser tab",
        ...breakdownValues(row),
      ]),
    )}</section>`;
}
export function historyView(dbPath, { now, zone, device, game, page = 1, release }) {
  const data = readHistoryDashboard(dbPath, now, device, game, page);
  if (data.players)
    return `<section><p><a href="/?view=devices&amp;tz=${escape(zone)}">All installs</a></p>
    <h2>Game ${escape(short(game))}</h2>${
      data.players.length
        ? table(
            ["Install", "Browser / device", "Mode", "Last seen", "Shots", "Outcome"],
            data.players.map((row) => {
              const detail = profile(row.profile);
              return [
                linkTo("device", row.device, zone),
                `${detail.browser} · ${detail.os} · ${detail.deviceType} · ${detail.form}`,
                escape(row.mode),
                stamp(row.last, zone),
                digits(row.shots),
                row.complete ? "Finished" : "No finish recorded",
              ];
            }),
          )
        : "<p>No recent participants for this game.</p>"
    }</section>`;
  if (data.timeline) {
    const details = profile(data.latest ?? data.timeline[0]?.profile, release);
    const location = profile(data.locationProfile).country;
    const timelineLink = (number, label) =>
      `<a href="/?view=devices&amp;device=${escape(device)}&amp;tz=${escape(zone)}&amp;page=${number}">${label}</a>`;
    return `<section><p><a href="/?view=devices&amp;tz=${escape(zone)}">All installs</a></p><h2>Install ${escape(short(device))}</h2>
      <p>${details.browser} · ${details.os} · ${details.deviceType} · ${details.form}</p>
      <p>Last reported approximate location: ${location}</p>
      <p>Loaded build: <code>${details.build}</code> · Latest verified: <code>${escape(release?.revision?.slice(0, 12) || "Unknown")}</code> · ${details.updateLabel}</p>
      <h3>Games played</h3>
      ${
        data.games.length
          ? table(
              ["Game", "Mode", "Last update", "Shots", "Outcome"],
              data.games.map((game) => [
                linkTo("game", game.game, zone),
                escape(game.mode),
                stamp(game.latest, zone),
                digits(game.shots),
                game.complete ? "Finished" : "No finish recorded",
              ]),
            )
          : "<p>No games reported in the last 90 days.</p>"
      }
      <h3>Recent history</h3>
      ${
        data.timeline.length
          ? table(
              ["Time", "Event", "Elapsed", "Visible", "Game", "Session"],
              data.timeline.map((event) => [
                stamp(event.received, zone),
                eventName(event.code),
                duration(event.elapsed_ms),
                duration(event.visible_ms),
                escape(short(event.game)),
                escape(short(event.session)),
              ]),
            )
          : "<p>No recent events for this install.</p>"
      }
      <nav aria-label="History pages">${page > 1 ? timelineLink(page - 1, "Newer events") : ""}${data.older ? timelineLink(page + 1, "Older events") : ""}</nav>
    </section>`;
  }
  return `${historyCards(data.stats)}<section><h2>Browser installs</h2>
    <p class="muted">Last reported state, not live tracking. Up to 250 installs. Detailed events are kept for 90 days.</p>
    ${
      data.devices?.length
        ? table(
            [
              "Install",
              "Device",
              "Build",
              "Last approx. location",
              "Last seen",
              "Last screen or exit",
              "Games",
              "Failures",
            ],
            data.devices.map((item) => {
              const info = profile(item.profile, release);
              return [
                `<a href="/?view=devices&amp;device=${escape(item.device)}&amp;tz=${escape(zone)}">${escape(short(item.device))}</a>`,
                `${info.os} · ${info.browser} · ${info.deviceType} · ${info.form}`,
                `${info.updateLabel} <small>· ${info.build}</small>`,
                profile(item.location_profile).country,
                stamp(item.last, zone),
                eventName(item.current),
                digits(item.games),
                digits(item.errors),
              ];
            }),
          )
        : "<p>No reporting browser installs have sent history yet.</p>"
    }</section>${cohortView(data)}`;
}

export function feedbackView(dbPath, zone) {
  const reports = readFeedbackDashboard(dbPath);
  return `<section><h2>Private feedback</h2><p class="muted">Up to 100 saved reports. Treat descriptions and screenshots as private.</p>
    ${
      reports.length
        ? reports
            .map(
              (report) => `<article class="private-feedback">
      <p class="muted">${escape(report.category)} · ${stamp(Date.parse(report.saved_at), zone)} · ${escape(report.id)}</p>
      <h3>${escape(report.summary)}</h3><p>${escape(report.description)}</p>
      ${report.diagnostics !== "{}" ? `<p class="muted">Diagnostics: ${escape(report.diagnostics)}</p>` : ""}
      ${report.screenshot ? `<a download href="/attachment?id=${escape(report.id)}">Download attached screenshot</a>` : ""}
    </article>`,
            )
            .join("")
        : "<p>No feedback reports have been saved yet.</p>"
    }</section>`;
}

export function timingView(rows) {
  const byGroup = (prefix) =>
    rows.filter(({ code }) => code.startsWith("duration." + prefix + "."));
  const timings = (heading, entries) =>
    entries.length
      ? `<h3>${heading}</h3>${table(
          ["Event", "Samples", "Avg. elapsed", "Avg. visible", "Slowest"],
          entries.map((row) => [
            eventName(row.code.slice(9)),
            digits(row.samples),
            duration(row.elapsed),
            row.code.startsWith("duration.load.") && !row.code.includes(".scene-")
              ? "—"
              : duration(row.visible),
            duration(row.slowest),
          ]),
        )}`
      : "";
  return `<section><h2>Setup and screen timing</h2>
    <p class="muted">Playtest only. Visible time excludes time in the background. Required setup is separate from optional camera readiness. Download is response-body time when the browser exposes it. Request includes waiting; cache hits and hidden cross-origin transfer details don’t count as downloads.</p>
    ${
      rows.length
        ? timings("Permission requests and failures", byGroup("permission")) +
          timings("Lobby setup", byGroup("setup")) +
          timings("Time on screens", byGroup("screen")) +
          timings("Screen readiness, network and downloads", byGroup("load"))
        : "<p>No private timing samples in this date range yet.</p>"
    }</section>`;
}

export function frameView(rows) {
  return `<section><h2>3D frame rate and JavaScript heap</h2>
    <p class="muted">Short samples of browser frame cadence after a 3D scene becomes visible. Slow gaps are 50 ms or longer. JS heap is a coarse estimate when supported, not total memory or graphics memory. “Not reported” is not zero.</p>
    ${
      rows.length
        ? table(
            [
              "Scene",
              "Build",
              "Browser",
              "Samples",
              "Avg. FPS",
              "Lowest FPS",
              "Slow gaps",
              "Mean / highest JS heap",
            ],
            rows.map((row) => [
              eventName(row.scene),
              escape(row.build.slice(0, 12)),
              escape(row.browser),
              digits(row.samples),
              digits(row.fps),
              digits(row.lowest),
              digits(row.slow) + "%",
              row.heap_samples
                ? `${digits(row.heap)} / ${digits(row.peak_heap)} MiB (${digits(row.heap_samples)} samples)`
                : "Not reported",
            ]),
          )
        : "<p>No private 3D frame samples in this date range yet.</p>"
    }</section>`;
}

const failureNames = {
  "diagnostic.gpu-lost": "3D graphics context lost",
  "diagnostic.gpu-restored": "3D graphics context restored",
  "diagnostic.bundle-load": "App update chunk could not load",
  "diagnostic.script-load": "Script could not load",
  "diagnostic.image-load": "Image could not load",
  "diagnostic.media-load": "Audio or video could not load",
  "diagnostic.runtime-storage": "Browser storage limit reached",
  "permission.location.denied": "Location permission denied",
  "permission.location.timeout": "Location request timed out",
  "permission.motion.interrupted": "Motion tracking stopped",
  "permission.camera.busy": "Camera already in use",
  "error.startup": "App startup failed",
};

export function failureView(rows, zone) {
  return `<section><h2>Recent failures and recoveries</h2><p class="muted">Open an install to see its permissions, timings, and game history.</p>
    ${
      rows.length
        ? table(
            ["Time", "Failure", "Screen", "Browser / device", "Build", "Install"],
            rows.map((row) => {
              const environment = profile(row.profile);
              return [
                stamp(row.received, zone),
                escape(failureNames[row.code] ?? eventName(row.code)),
                row.screen ? eventName(row.screen.slice(7)) : "Not reported",
                `${environment.browser} · ${environment.os} · ${environment.deviceType}`,
                environment.build,
                linkTo("device", row.device, zone),
              ];
            }),
          )
        : "<p class='collector-empty'>No private failure reports in this time range.</p>"
    }</section>`;
}
