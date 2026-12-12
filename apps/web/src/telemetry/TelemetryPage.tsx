/** The public route is a transport surface, never the owner's dashboard. */
import { OwnerCollectorBridge } from "../feedback/OwnerCollectorBridge";
import { pinnedOwnerConfigured } from "../feedback/ownerEnvelope";
import { RatingArchivePeer } from "./RatingArchivePeer";
import "./telemetryPage.css";

export function TelemetryPage(): React.JSX.Element {
  return (
    <main className="telemetry-page">
      <header className="telemetry-intro">
        <a className="telemetry-back" href={import.meta.env.BASE_URL}>
          Back to game
        </a>
        <h1>Private playtest collector</h1>
        <OwnerCollectorBridge />
        <RatingArchivePeer />
        <p>
          {pinnedOwnerConfigured
            ? "Playtest data and feedback are only available in the collector owner's local dashboard."
            : "No private collector is configured for this build."}
        </p>
      </header>
    </main>
  );
}
