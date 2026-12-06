/** The built bundle carries its own source version, including when served from an offline cache. */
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
  const label = build.revision ? (compact || entry ? "Updated" : "Code updated") : "Built";
  return (
    <small className={compact ? "desktop-build-date" : "settings-build-date"} title={detail}>
      <span>{label}</span> <time dateTime={build.updatedAt}>{displayDate}</time>
      {!compact && !entry && build.revision && <span> · {build.revision.slice(0, 7)}</span>}
    </small>
  );
}
