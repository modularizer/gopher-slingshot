/** Share a shot challenge via the device sheet, or copy its URL. */
import { useState } from "react";
import "./challenge.css";
import { challengePath, type ShotChallenge } from "./shotChallenge";

export function ChallengeShare({
  challenge,
  label = "Challenge a friend",
}: {
  challenge: ShotChallenge;
  label?: string;
}): React.JSX.Element {
  const [status, setStatus] = useState("");
  const url = new URL(challengePath(import.meta.env.BASE_URL, challenge), location.origin).href;
  async function share(): Promise<void> {
    setStatus("");
    const payload = { title: "One-shot Gopher Challenge", text: "Can you beat my shot?", url };
    try {
      const device: Partial<Navigator> = navigator;
      if (device.share && (device.canShare?.(payload) ?? true)) {
        await navigator.share(payload);
        return;
      }
      await navigator.clipboard.writeText(url);
      setStatus(
        challenge.substituted ? "Link copied. It uses public locations." : "Challenge link copied.",
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setStatus("Copy the challenge link:");
    }
  }
  return (
    <div className="challenge-share">
      <button
        type="button"
        className="secondary"
        onClick={() => {
          void share();
        }}
      >
        {label}
      </button>
      {status && <small role="status">{status}</small>}
      {status.endsWith(":") && (
        <input
          aria-label="Challenge link"
          readOnly
          value={url}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
        />
      )}
    </div>
  );
}
