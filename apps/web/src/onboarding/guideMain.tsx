/** Standalone guide entry: no room restore or service-worker registration. */
import { createRoot } from "react-dom/client";
import "../styles.css";
import { GuidePage } from "./GuideEntry";

import { TelemetryObserver } from "../telemetry/TelemetryObserver";

const root = document.getElementById("guide-root");
if (!root) throw new Error("Missing guide root");
createRoot(root).render(
  <>
    <TelemetryObserver enabled rootId="guide-root" />
    <GuidePage home={import.meta.env.BASE_URL} />
  </>,
);
