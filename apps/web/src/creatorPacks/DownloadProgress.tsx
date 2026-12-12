/** Shared, accessible download and verification feedback. */
import "./downloadProgress.css";
export type PackProgress =
  { stage: "download"; loaded: number; total?: number } | { stage: "verify" };

function progressText(progress: PackProgress): string {
  if (progress.stage === "verify") return "Verifying pack…";
  if (progress.total)
    return `Downloading… ${Math.min(100, Math.floor((100 * progress.loaded) / progress.total)).toString()}%`;
  return progress.loaded > 0
    ? `Downloading… ${Math.max(1, Math.round(progress.loaded / 1024)).toLocaleString()} KB`
    : "Starting download…";
}

export function DownloadProgress({ progress }: { progress: PackProgress }) {
  const size = progress.stage === "download" ? progress.total : undefined;
  const loaded = progress.stage === "download" ? progress.loaded : undefined;
  const label = progress.stage === "verify" ? "Verifying pack" : "Downloading pack";
  return (
    <div className="pack-download-progress">
      <span role="status">{label}…</span>
      <small aria-hidden="true">{progressText(progress)}</small>
      <progress aria-label={label} max={size} value={size ? loaded : undefined} />
    </div>
  );
}
