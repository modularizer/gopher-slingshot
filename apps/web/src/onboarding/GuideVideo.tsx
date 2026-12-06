/** Optional watch-through. The video and poster aren't requested until this view opens. */
import { useEffect, useRef, useState } from "react";

const media = import.meta.env.BASE_URL + "street-view-lab/guide-tour";

export function GuideVideo({
  onBack,
  onDone,
  doneLabel,
}: {
  onBack: () => void;
  onDone: () => void;
  doneLabel: string;
}): React.JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    title.current?.focus();
  }, []);
  return (
    <section className="guide-lesson" aria-label="Video tutorial">
      <h2 ref={title} tabIndex={-1}>
        Watch a round
      </h2>
      <video
        className="guide-walkthrough"
        aria-label="Captioned Gopher Slingshot walkthrough"
        controls
        playsInline
        preload="none"
        poster={media + ".webp"}
        src={media + ".mp4"}
        onError={() => {
          setFailed(true);
        }}
      />
      {failed && (
        <p role="status">Video unavailable. You can still follow the illustrated steps.</p>
      )}
      <div className="guide-actions">
        <button type="button" className="secondary" onClick={onBack}>
          Back to steps
        </button>
        <button type="button" onClick={onDone}>
          {doneLabel}
        </button>
      </div>
    </section>
  );
}
