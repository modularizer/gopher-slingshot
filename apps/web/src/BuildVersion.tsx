/** The built bundle carries its own source version, including when served from an offline cache. */
import { useState } from "react";
import "./buildVersion.css";

declare const __GOPHER_BUILD__: { revision: string | null; updatedAt: string };

const build = __GOPHER_BUILD__;
const displayDate = new Intl.DateTimeFormat("en", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
}).format(new Date(build.updatedAt));
const updateQuery = new URLSearchParams({
  check: "1",
  ...(build.revision && { from: build.revision }),
});
export const updateCheckUrl =
  import.meta.env.BASE_URL + "street-view-lab/update.html?" + updateQuery.toString();
const detail = build.revision
  ? `Source commit ${build.revision} · ${build.updatedAt}`
  : `Built ${build.updatedAt} (source revision unavailable)`;

export function BuildVersion({
  compact = false,
  entry = false,
}: {
  compact?: boolean;
  entry?: boolean;
}): React.JSX.Element {
  const [offline, setOffline] = useState(false);
  const shortLabel = compact || entry;
  const label = build.revision ? (shortLabel ? "Updated" : "Code updated") : "Built";
  return (
    <small className={compact ? "desktop-build-date" : "settings-build-date"} title={detail}>
      <a
        className="build-version-action"
        href={updateCheckUrl}
        aria-label={`Check for updates. ${label} ${displayDate}`}
        rel="noopener"
        target="_blank"
        onClick={(event) => {
          const unavailable = !navigator.onLine;
          setOffline(unavailable);
          if (unavailable) event.preventDefault();
        }}
      >
        <span>{label}</span> <time dateTime={build.updatedAt}>{displayDate}</time>
      </a>
      {offline && <span role="status"> · Go online to check.</span>}
      {!shortLabel && build.revision && <span> · {build.revision.slice(0, 7)}</span>}
    </small>
  );
}
