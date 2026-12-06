/** Show the private form only after the configured storage receiver answers. */
import { useEffect, useState } from "react";
import { FeedbackDialog } from "./FeedbackDialog";
import { feedbackCapabilities, feedbackEndpoint, type FeedbackReceiver } from "./feedbackReceiver";
import "./feedback.css";

const publicIssues = "https://github.com/modularizer/gopher-slingshot/issues/new/choose";

export function FeedbackAccess({ active }: { active: boolean }): React.JSX.Element {
  const [receiver, setReceiver] = useState<FeedbackReceiver>();
  useEffect(() => {
    if (!active || !feedbackEndpoint) {
      setReceiver(undefined);
      return;
    }
    const request = new AbortController();
    void feedbackCapabilities(feedbackEndpoint, import.meta.env.DEV, fetch, request.signal).then(
      (ready) => {
        if (!request.signal.aborted) setReceiver(ready);
      },
    );
    return () => {
      request.abort();
    };
  }, [active]);

  return (
    <div className="feedback-settings" hidden={!active}>
      <FeedbackDialog receiver={active ? receiver : undefined} />
      <a href={publicIssues} target="_blank" rel="noopener noreferrer">
        Public GitHub issues
      </a>
    </div>
  );
}
