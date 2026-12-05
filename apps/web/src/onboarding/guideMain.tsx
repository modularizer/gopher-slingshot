/** Standalone guide entry: no room restore, signaling, or service-worker registration. */
import { createRoot } from "react-dom/client";
import "../styles.css";
import { GuidePage } from "./GuideEntry";

const root = document.getElementById("guide-root");
if (!root) throw new Error("Missing guide root");
createRoot(root).render(<GuidePage home={import.meta.env.BASE_URL} />);
