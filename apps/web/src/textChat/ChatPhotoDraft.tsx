/** Prepare a selected photo locally and preview it before sending. */
import { useRef, useState } from "react";
import { prepareChatPhoto } from "./chatPhoto";

export function usePhotoDraft() {
  const serial = useRef(0);
  const [photo, setPhoto] = useState<string>();
  const [preparing, setPreparing] = useState(false);
  const [photoError, setPhotoError] = useState("");
  function clear(): void {
    serial.current++;
    setPhoto(undefined);
    setPreparing(false);
    setPhotoError("");
  }
  async function choose(file: File): Promise<void> {
    const attempt = ++serial.current;
    setPreparing(true);
    setPhotoError("");
    try {
      const preview = await prepareChatPhoto(file);
      if (attempt === serial.current) setPhoto(preview);
    } catch (error) {
      if (attempt === serial.current)
        setPhotoError(error instanceof Error ? error.message : "That photo couldn’t be prepared.");
    } finally {
      if (attempt === serial.current) setPreparing(false);
    }
  }
  return { photo, preparing, photoError, clear, choose };
}

export function AttachPhoto({
  draft,
}: {
  draft: ReturnType<typeof usePhotoDraft>;
}): React.JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,.jpeg,.jpg,.png"
        aria-label="Choose a JPEG or PNG"
        className="gopher-text-photo-picker"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void draft.choose(file);
        }}
      />
      <button
        type="button"
        className="gopher-text-attach"
        aria-label="Attach a photo"
        title="Attach a photo"
        disabled={draft.preparing}
        onClick={() => input.current?.click()}
      >
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true">
          <rect
            x="3"
            y="4"
            width="18"
            height="16"
            rx="3"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <circle cx="9" cy="9" r="1.2" fill="currentColor" />
          <path
            d="m4 17 5-4 3 2 4.2-4L21 16"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </>
  );
}

export function PhotoPreview({
  draft,
}: {
  draft: ReturnType<typeof usePhotoDraft>;
}): React.JSX.Element | null {
  if (!draft.photo) return null;
  return (
    <div className="gopher-text-photo-preview">
      <img src={draft.photo} alt="Photo ready to send" />
      <button type="button" onClick={draft.clear}>
        Remove photo
      </button>
    </div>
  );
}
