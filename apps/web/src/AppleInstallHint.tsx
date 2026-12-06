/** A small, optional installation guide on room entry pages, never during a round. */
import { appleInstallHelp } from "./appleInstall";

export function AppleInstallHint(): React.JSX.Element | null {
  const installed =
    Reflect.get(navigator, "standalone") === true ||
    window.matchMedia("(display-mode: standalone)").matches;
  const help = appleInstallHelp(navigator.userAgent, navigator.maxTouchPoints, installed);
  if (!help) return null;
  return (
    <details className="apple-install-hint">
      <summary>Install on {help.device}</summary>
      <div>
        <p>
          In your browser, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
          Leave <strong>Open as Web App</strong> on if shown, then tap <strong>Add</strong>.
        </p>
        {help.googleApp && (
          <p>
            If <strong>Add to Home Screen</strong> isn’t in the Google app’s Share menu, copy this
            link and open it in Safari to install.
          </p>
        )}
      </div>
    </details>
  );
}
