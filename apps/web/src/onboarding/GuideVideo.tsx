/** Optional watch-through. The video and poster aren't requested until this view opens. */
import { useEffect, useRef, useState } from "react";
import { masterMuted } from "../audio/masterMutePreference";

const media = import.meta.env.BASE_URL + "street-view-lab/guide-tour";

interface MediaConnection {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

function prefersLite(): boolean {
  const connection = (navigator as Navigator & { connection?: MediaConnection }).connection;
  return Boolean(
    connection?.saveData ||
    ["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "") ||
    (connection?.downlink && connection.downlink <= 0.8),
  );
}

export function GuideVideo({
  onBack,
  onDone,
  doneLabel,
  finishOnEnd,
}: {
  onBack: () => void;
  onDone: () => void;
  doneLabel: string;
  finishOnEnd?: boolean | undefined;
}): React.JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  const [failed, setFailed] = useState(false);
  const [lite, setLite] = useState(prefersLite);
  const [slow, setSlow] = useState(false);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    title.current?.focus();
  }, []);
  useEffect(() => {
    if (lite || started) return;
    const timer = window.setTimeout(() => {
      setSlow(true);
    }, 3_500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [lite, started]);

  function switchToLite(): void {
    setFailed(false);
    setLite(true);
  }

  return (
    <section className="guide-lesson guide-video-lesson" aria-label="Video tutorial">
      <h2 ref={title} tabIndex={-1}>
        Watch a round
      </h2>
      <video
        className="guide-walkthrough"
        aria-label="Captioned Gopher Slingshot walkthrough"
        controls
        autoPlay
        muted={masterMuted()}
        playsInline
        preload="none"
        onEnded={finishOnEnd ? onDone : undefined}
        poster={media + ".webp"}
        src={media + (lite ? "-lite.mp4?v=1" : ".mp4?v=4")}
        onPlaying={() => {
          setStarted(true);
        }}
        onError={() => {
          setFailed(true);
        }}
      >
        <track kind="captions" src={media + ".vtt?v=4"} srcLang="en" label="English" default />
      </video>
      {!lite && ((slow && !started) || failed) && (
        <button type="button" className="secondary guide-video-lite" onClick={switchToLite}>
          Use less data
        </button>
      )}
      {failed && (
        <p role="status">Video unavailable. You can still follow the illustrated steps.</p>
      )}
      <div className="guide-actions">
        <button type="button" className="secondary" onClick={onBack}>
          Read the guide
        </button>
        <button type="button" onClick={onDone}>
          {doneLabel}
        </button>
      </div>
    </section>
  );
}
