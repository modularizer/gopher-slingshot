/** The built bundle carries its own source version, including when served from an offline cache. */
declare const __GOPHER_BUILD__: { revision: string | null; updatedAt: string };

const build = __GOPHER_BUILD__;
const displayDate = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
}).format(new Date(build.updatedAt));
const detail = build.revision
  ? `Source commit ${build.revision} · ${build.updatedAt}`
  : `Built ${build.updatedAt} (source revision unavailable)`;

export function BuildVersion({ compact = false }: { compact?: boolean }): React.JSX.Element {
  const label = build.revision ? (compact ? "Updated" : "Code updated") : "Built";
  return (
    <small className={compact ? "desktop-build-date" : "settings-build-date"} title={detail}>
      <span>{label}</span> <time dateTime={build.updatedAt}>{displayDate}</time>
      {!compact && build.revision && <span> · {build.revision.slice(0, 7)}</span>}
    </small>
  );
}
