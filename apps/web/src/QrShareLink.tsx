/** The visible fallback and share/copy buttons use the QR's exact address. */
import { useRef, useState } from "react";
import { nativeShare } from "./shareLinks";

export function QrShareLink({ url, title }: { url: string; title: string }): React.JSX.Element {
  const [status, setStatus] = useState("");
  const manual = useRef<HTMLInputElement>(null);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Link copied.");
    } catch {
      manual.current?.focus();
      manual.current?.select();
      setStatus("Copy the selected link.");
    }
  }

  async function share(): Promise<void> {
    const result = await nativeShare({ title, url });
    if (result === "unavailable") await copy();
  }

  return (
    <div className="room-qr-share">
      <input
        ref={manual}
        aria-label="QR link"
        inputMode="none"
        type="text"
        readOnly
        value={url}
        onFocus={(event) => {
          event.currentTarget.select();
        }}
      />
      <div className="room-qr-share-actions">
        <button type="button" className="secondary" onClick={() => void copy()}>
          Copy link
        </button>
        {typeof navigator.share === "function" && (
          <button type="button" className="secondary" onClick={() => void share()}>
            Share link
          </button>
        )}
      </div>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
