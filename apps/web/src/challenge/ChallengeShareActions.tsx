/** Encode the same one-shot link for in-person sharing, entirely on this device. */
import { useId, useMemo, useState, type ReactNode } from "react";
import { ShareIcon } from "../ShareIcon";
import qrcode from "../vendor/qrcode-generator.min.mjs";

function challengeQr(url: string): string | undefined {
  try {
    const code = qrcode(0, "M");
    code.addData(url);
    code.make();
    return code.createDataURL(6, 24);
  } catch {
    // A forwarded challenge can exceed QR capacity. Don’t shorten or drop any scores.
    return undefined;
  }
}

/** Reveal a scannable code without replacing the other share actions. */
export function ChallengeShareActions({
  url,
  children,
  feedback,
}: {
  url: string;
  children: ReactNode;
  feedback: ReactNode;
}): React.JSX.Element {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const source = useMemo(() => (visible ? challengeQr(url) : undefined), [visible, url]);
  const label = visible ? "Hide QR code" : "Show QR code";
  return (
    <>
      <div className="challenge-share-actions">
        {children}
        <button
          type="button"
          className="secondary"
          aria-label={label}
          title={label}
          aria-expanded={visible}
          aria-controls={id}
          onClick={() => {
            setVisible(!visible);
          }}
        >
          <ShareIcon icon="qr" />
        </button>
      </div>
      {feedback}
      <div className="challenge-qr" id={id} hidden={!visible}>
        {source && (
          <img src={source} width="216" height="216" alt="QR code for this shot challenge" />
        )}
        {visible && !source && (
          <p role="status">
            This challenge link is too long for a QR code. Use Copy link or Share.
          </p>
        )}
      </div>
    </>
  );
}
