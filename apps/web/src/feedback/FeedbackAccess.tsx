/** Show the private form only after the configured storage receiver answers. */
import { useEffect, useState } from "react";
import { useOfflinePlay } from "../offlinePlay";
import { FeedbackDialog } from "./FeedbackDialog";
import {
  feedbackCapabilities,
  feedbackConfigured,
  feedbackEndpoint,
  type FeedbackReceiver,
} from "./feedbackReceiver";
import "./feedback.css";

const publicIssues = "https://github.com/modularizer/gopher-slingshot/issues/new/choose";

function feedbackStatus(
  receiver: FeedbackReceiver | undefined,
  checking: boolean,
  compact: boolean,
): string | undefined {
  if (!feedbackConfigured)
    return compact ? undefined : "No private collector is configured for this build.";
  if (receiver?.fingerprint)
    return `Encrypted for the collector · Key ${receiver.fingerprint.slice(0, 16)}`;
  if (checking) return "Checking whether the private collector is online…";
  return receiver ? undefined : "Private collector unavailable. Feedback has not been sent.";
}

export function FeedbackAccess({
  active,
  compact = false,
}: {
  active: boolean;
  compact?: boolean;
}): React.JSX.Element {
  const { offline } = useOfflinePlay();
  const enabled = active && !offline;
  const [checking, setChecking] = useState(false);
  const [receiver, setReceiver] = useState<FeedbackReceiver>();
  useEffect(() => {
    if (!enabled || !feedbackConfigured) {
      setReceiver(undefined);
      setChecking(false);
      return;
    }
    const request = new AbortController();
    setChecking(true);
    void feedbackCapabilities(feedbackEndpoint, import.meta.env.DEV, fetch, request.signal).then(
      (ready) => {
        if (!request.signal.aborted) {
          setReceiver(ready);
          setChecking(false);
        }
      },
    );
    return () => {
      request.abort();
    };
  }, [enabled]);

  const message = offline
    ? "Private feedback is off in Offline only mode."
    : feedbackStatus(receiver, checking, compact);
  return (
    <div className="feedback-settings" hidden={!active}>
      <FeedbackDialog
        receiver={enabled ? receiver : undefined}
        initialMode={compact ? "ratings" : "report"}
      />
      {message && <p className="muted">{message}</p>}
      <a
        className={compact ? "link-button secondary settings-action" : undefined}
        href={publicIssues}
        target="_blank"
        rel="noopener noreferrer"
      >
        {compact ? "Report an issue on GitHub" : "Public GitHub issues"}
      </a>
    </div>
  );
}
