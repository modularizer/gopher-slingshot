/** The built bundle carries its own source version, including when served from an offline cache. */
import { useState, type MouseEvent } from "react";
import { useOfflinePlay } from "./offlinePlay";
import { deferUpdates } from "./updateSafety";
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
  return: "1",
  ...(build.revision && { from: build.revision }),
});
export const updateCheckUrl =
  import.meta.env.BASE_URL + "street-view-lab/update.html?" + updateQuery.toString();
/** The checker is a separate document, but the room stays private in this tab's storage. */
export function rememberUpdateReturn(): void {
  const { pathname, search, hash } = location;
  try {
    sessionStorage.setItem("gopher-update-return-v1", pathname + search + hash);
  } catch {
    // The checker can also use a verified same-origin referring game page if storage is disabled.
  }
}

const detail = build.revision
  ? `Source commit ${build.revision} · ${build.updatedAt}`
  : `Built ${build.updatedAt} (source revision unavailable)`;

function buildLabel(short: boolean): string {
  return build.revision ? (short ? "Updated" : "Code updated") : "Built";
}

function VersionText({ label }: { label: string }): React.JSX.Element {
  return (
    <>
      <span>{label}</span> <time dateTime={build.updatedAt}>{displayDate}</time>
    </>
  );
}

function VersionAction({
  label,
  paused,
  settingsAction,
  check,
}: {
  label: string;
  paused: boolean;
  settingsAction: boolean | undefined;
  check: (event: MouseEvent<HTMLAnchorElement>) => void;
}): React.JSX.Element {
  if (paused)
    return (
      <span className="settings-version-info">
        {settingsAction ? (
          "Updates are paused in Offline only mode."
        ) : (
          <VersionText label={label} />
        )}
      </span>
    );
  return (
    <a
      className={
        settingsAction ? "settings-update-button secondary link-button" : "build-version-action"
      }
      href={updateCheckUrl}
      aria-label={`Check for updates. ${label} ${displayDate}`}
      title="Check for updates"
      onClick={check}
    >
      <svg
        aria-hidden="true"
        className="build-update-icon"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M13.3 6A5.5 5.5 0 1 0 13 10.6M13.5 2.9v3.5H10" />
      </svg>
      {settingsAction ? "Check for updates" : <VersionText label={label} />}
    </a>
  );
}

export function BuildVersion({
  compact,
  entry,
  settingsAction,
}: {
  compact?: boolean;
  entry?: boolean;
  settingsAction?: boolean;
}): React.JSX.Element {
  const [offline, setOffline] = useState(false);
  const { offline: solo, allowUpdates } = useOfflinePlay();
  const paused = solo && !allowUpdates;
  const shortLabel = Boolean(compact || entry);
  const label = buildLabel(shortLabel);
  function check(event: MouseEvent<HTMLAnchorElement>): void {
    if (deferUpdates()) {
      event.preventDefault();
      return;
    }
    const unavailable = !navigator.onLine;
    setOffline(unavailable);
    if (unavailable) event.preventDefault();
    else rememberUpdateReturn();
  }
  return (
    <small className={compact ? "desktop-build-date" : "settings-build-date"} title={detail}>
      <VersionAction label={label} paused={paused} settingsAction={settingsAction} check={check} />
      {settingsAction && (
        <span className="settings-version-info">
          <VersionText label={label} />
        </span>
      )}
      {offline && <span role="status"> · Go online to check.</span>}
      {!shortLabel && build.revision && <span> · {build.revision.slice(0, 7)}</span>}
    </small>
  );
}
