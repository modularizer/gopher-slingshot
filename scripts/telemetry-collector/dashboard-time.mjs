/** Convert UTC storage to viewer-local calendar windows, including DST boundaries. */
const day = 86_400_000;
const hour = 3_600_000;
export const quarter = 900_000;

export function timeZone(value) {
  if (!value || typeof value !== "string" || value.length > 80 || !/^[A-Za-z0-9+_/-]+$/.test(value))
    return "UTC";
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return "UTC";
  }
}

const formatter = (zone) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
function dateKey(format, time) {
  const parts = Object.fromEntries(
    format.formatToParts(time).map(({ type, value }) => [type, value]),
  );
  return parts.year + "-" + parts.month + "-" + parts.day;
}
function dayStart(date, format) {
  const pivot = Date.parse(date + "T00:00:00Z");
  let left = Math.floor((pivot - day * 2) / 60_000);
  let right = Math.ceil((pivot + day * 2) / 60_000);
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (dateKey(format, mid * 60_000) < date) left = mid + 1;
    else right = mid;
  }
  return left * 60_000;
}

export function viewWindow(now, range, zone) {
  const format = formatter(zone);
  if (range === "24h") {
    const end = Math.floor(now / hour) * hour;
    const start = end - 23 * hour;
    const intervals = Array.from({ length: 24 }, (_, index) => ({
      at: start + hour * index,
      count: 0,
    }));
    return { intervals, start, end: now, index: (at) => Math.floor((at - start) / hour) };
  }
  const localDate = dateKey(format, now);
  const pivot = Date.parse(localDate + "T00:00:00Z");
  const dates = Array.from({ length: 7 }, (_, index) =>
    new Date(pivot + (index - 6) * day).toISOString().slice(0, 10),
  );
  const intervals = dates.map((date) => ({ at: dayStart(date, format), count: 0 }));
  return {
    intervals,
    start: intervals[0].at,
    end: now,
    index: (at) => dates.indexOf(dateKey(format, at)),
  };
}

export function localTime(at, zone, options = { dateStyle: "medium", timeStyle: "short" }) {
  return new Intl.DateTimeFormat("en-US", { timeZone: zone, ...options }).format(at);
}
