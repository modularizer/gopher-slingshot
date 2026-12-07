/** Buffer on the welcome screen and keep the same player when the video starts. */
import { useEffect, useRef, useState, type RefObject } from "react";
import { masterMuted } from "../audio/masterMutePreference";

import { notePlay } from "../telemetry/playSignals";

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
  active,
  playerRef,
  onBack,
  onFinish,
}: {
  active: boolean;
  playerRef: RefObject<HTMLVideoElement | null>;
  onBack: () => void;
  onFinish: () => void;
}): React.JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  const [failed, setFailed] = useState(false);
  const [lite, setLite] = useState(prefersLite);
  const [slow, setSlow] = useState(false);
  const [started, setStarted] = useState(false);
  const counted = useRef(false);
  useEffect(() => {
    if (!active) counted.current = false;
  }, [active]);
  useEffect(() => {
    const element = playerRef.current;
    if (!active || !element) return;
    title.current?.focus();
    let cancelled = false;
    void element.play().catch((error: unknown) => {
      if (
        cancelled ||
        !error ||
        typeof error !== "object" ||
        !("name" in error) ||
        error.name !== "NotAllowedError"
      )
        return;
      // Start with captions on a device that requires a tap before audible playback.
      element.muted = true;
      void element.play().catch(() => undefined);
    });
    return () => {
      cancelled = true;
    };
  }, [active, lite, playerRef]);
  useEffect(() => {
    const element = playerRef.current;
    return () => {
      if (!element) return;
      queueMicrotask(() => {
        if (element.isConnected) return;
        element.pause();
        element.removeAttribute("src");
        element.load();
      });
    };
  }, [playerRef]);
  useEffect(() => {
    if (!active || lite || started) return;
    const timer = window.setTimeout(() => {
      setSlow(true);
    }, 3_500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [active, lite, started]);

  function switchToLite(): void {
    setFailed(false);
    setLite(true);
  }

  return (
    <section
      className="guide-lesson guide-video-lesson"
      aria-label="Video tutorial"
      hidden={!active}
    >
      <h2 ref={title} tabIndex={-1}>
        Watch a round
      </h2>
      <video
        ref={playerRef}
        className="guide-walkthrough"
        aria-label="Captioned Gopher Slingshot walkthrough"
        controls={active}
        autoPlay={active}
        muted={masterMuted()}
        playsInline
        preload="auto"
        onEnded={() => {
          if (active && counted.current) notePlay("feature.video-finished");
          onFinish();
        }}
        poster={media + ".webp"}
        src={media + (lite ? "-lite.mp4?v=5" : ".mp4?v=8")}
        onPlaying={() => {
          if (active && !counted.current) {
            counted.current = true;
            notePlay("feature.video-started");
          }
          setStarted(true);
        }}
        onError={() => {
          setFailed(true);
        }}
      >
        <track kind="captions" src={media + ".vtt?v=8"} srcLang="en" label="English" default />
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
      </div>
    </section>
  );
}
