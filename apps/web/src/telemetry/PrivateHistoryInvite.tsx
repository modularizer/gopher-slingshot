/** Invite links carry enrollment keys in a fragment, not a server-visible URL. */
import { useEffect, useState } from "react";
import {
  clearHistoryInvite,
  invitedHistoryCode,
  rememberHistoryEnrollment,
  validateHistoryEnrollment,
} from "./privateHistory";
import { telemetryEnabled } from "../telemetryConsent";
import { pinnedOwnerConfigured } from "../feedback/ownerEnvelope";
import "./privateHistory.css";

export function PrivateHistoryInvite(): React.JSX.Element | null {
  const [code, setCode] = useState(invitedHistoryCode);
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);
  useEffect(clearHistoryInvite, []);
  if (!code || pinnedOwnerConfigured) return null;
  async function accept(): Promise<void> {
    if (!telemetryEnabled()) {
      setMessage("Turn on gameplay statistics first, or continue without sharing.");
      return;
    }
    setChecking(true);
    if ((await validateHistoryEnrollment(code)) && rememberHistoryEnrollment(code)) setCode("");
    else setMessage("The collector didn’t accept this invite. You can still play.");
    setChecking(false);
  }
  return (
    <aside className="playtest-invite" aria-label="Private playtest invite">
      <strong>Share private playtest history?</strong>
      <p>The operator can see this browser’s games and error codes. No names, room links or GPS.</p>
      {message && <p role="status">{message}</p>}
      <div>
        <button type="button" disabled={checking} onClick={() => void accept()}>
          Share history
        </button>
        <button
          type="button"
          className="secondary"
          disabled={checking}
          onClick={() => {
            setCode("");
          }}
        >
          Not now
        </button>
      </div>
    </aside>
  );
}
