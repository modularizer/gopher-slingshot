/** Stand-alone replay replacement: the real shot has already been recorded. */
import { useEffect, useRef, useState } from "react";
import { AdvanceCountdownButton } from "../AdvanceCountdownButton";
import { loadReplayGopher, type GopherModel } from "./gopherModel";
import { playGooseInspector, type InspectorSceneOptions } from "./gooseInspectorScene";
import { gooseDuration, gooseReducedDuration } from "./gooseInspectorMotion";
import { replayStageAsset } from "./stageAssets";
import "./gooseInspector.css";

const maximumLoad = 2_800;

interface Props extends InspectorSceneOptions {
  costumeId?: string | undefined;
  onResult: () => void;
}

export default function GooseInspector({
  costumeId,
  launcherId,
  scenery,
  power,
  elevation,
  onResult,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reported = useRef(false);
  const callback = useRef(onResult);
  callback.current = onResult;
  const [deadline, setDeadline] = useState<number>();
  const [running, setRunning] = useState(false);
  const [durationMs, setDurationMs] = useState(gooseDuration * 1_000);

  function finish(): void {
    if (reported.current) return;
    reported.current = true;
    callback.current();
  }
  const done = useRef(finish);
  done.current = finish;

  useEffect(() => {
    let cancelled = false;
    let model: GopherModel | undefined;
    let dispose: (() => void) | undefined;
    let watchdog = window.setTimeout(() => {
      done.current();
    }, maximumLoad);
    function start(loaded: GopherModel): void {
      if (cancelled || !canvas.current || reported.current) {
        loaded.dispose();
        return;
      }
      clearTimeout(watchdog);
      model = loaded;
      dispose = playGooseInspector(
        canvas.current,
        loaded,
        { launcherId, scenery, power, elevation },
        () => {
          done.current();
        },
      );
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const duration = (reduced ? gooseReducedDuration : gooseDuration) * 1_000;
      setRunning(true);
      setDurationMs(duration);
      setDeadline(Date.now() + duration);
      watchdog = window.setTimeout(() => {
        done.current();
      }, duration + 350);
    }
    void loadReplayGopher(costumeId ?? "classic")
      .then(start)
      .catch(() => {
        if (!cancelled) done.current();
      });
    return () => {
      cancelled = true;
      clearTimeout(watchdog);
      dispose?.();
      model?.dispose();
    };
  }, [costumeId, launcherId, scenery, power, elevation]);
  return (
    <figure className="launch-preview goose-inspector-film" aria-label="Goose Inspector replay">
      <div className="goose-inspector-frame" data-playing={running || undefined}>
        {!running && (
          <img src={replayStageAsset("launch-scenes/" + (scenery ?? "street") + ".webp")} alt="" />
        )}
        <canvas
          ref={canvas}
          aria-label="A safety inspector goose watches the slingshot break"
          role="img"
        />
      </div>
      <figcaption className="replay-actions">
        <AdvanceCountdownButton
          className="secondary"
          label="Skip to results"
          deadline={deadline}
          durationMs={durationMs}
          onClick={finish}
        />
      </figcaption>
    </figure>
  );
}
