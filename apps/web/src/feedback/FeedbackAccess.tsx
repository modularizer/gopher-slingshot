/** Show the private form only after the configured storage receiver answers. */
import { useEffect, useState } from "react";
import { FeedbackDialog } from "./FeedbackDialog";
import {
  feedbackCapabilities,
  feedbackConfigured,
  feedbackEndpoint,
  type FeedbackReceiver,
} from "./feedbackReceiver";
import "./feedback.css";

const publicIssues = "https://github.com/modularizer/gopher-slingshot/issues/new/choose";

export function FeedbackAccess({ active }: { active: boolean }): React.JSX.Element {
  const [checking, setChecking] = useState(false);
  const [receiver, setReceiver] = useState<FeedbackReceiver>();
  useEffect(() => {
    if (!active || !feedbackConfigured) {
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
  }, [active]);

  return (
    <div className="feedback-settings" hidden={!active}>
      <FeedbackDialog receiver={active ? receiver : undefined} />
      <p className="muted">
        {receiver?.fingerprint
          ? `Encrypted for the collector · Key ${receiver.fingerprint.slice(0, 16)}`
          : feedbackConfigured
            ? checking
              ? "Checking whether the private collector is online…"
              : receiver
                ? null
                : "Private collector unavailable. Feedback has not been sent."
            : "No private collector is configured for this build."}
      </p>
      <a href={publicIssues} target="_blank" rel="noopener noreferrer">
        Public GitHub issues
      </a>
    </div>
  );
}
