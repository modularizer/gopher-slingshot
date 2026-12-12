/** Manage an on-demand video job and discard it cleanly if the player leaves. */
import { useEffect, useRef, useState } from "react";
import { createReplayFrameCanvas } from "./replayFrameCanvas";
import { createReplayRecorder, maxRecordingMs, type ReplayVideo } from "./recordReplayCanvas";

type VideoState =
  | { phase: "loading" | "recording" | "finishing" }
  | { phase: "ready"; video: ReplayVideo; url: string }
  | { phase: "error"; message: string };
type Recorder = ReturnType<typeof createReplayRecorder>;

export function useReplayVideo() {
  const [state, setState] = useState<VideoState>({ phase: "loading" });
  const [remaining, setRemaining] = useState<number>();
  const output = useRef<ReturnType<typeof createReplayFrameCanvas> | null>(null);
  const recorder = useRef<Recorder | null>(null);
  const finished = useRef(false);
  const url = useRef<string>(undefined);
  const finishTimer = useRef<number>(undefined);
  useEffect(() => {
    function hidden(): void {
      if (document.hidden && !finished.current)
        fail("Keep this tab open while the replay records.");
    }
    document.addEventListener("visibilitychange", hidden);
    const timeout = window.setTimeout(() => {
      if (!finished.current) fail("The replay took too long to record. Try again.");
    }, maxRecordingMs);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.clearTimeout(timeout);
      window.clearTimeout(finishTimer.current);
      recorder.current?.cancel();
      recorder.current = null;
      if (url.current) URL.revokeObjectURL(url.current);
    };
  }, []);

  function fail(message: string): void {
    finished.current = true;
    recorder.current?.cancel();
    recorder.current = null;
    setState({ phase: "error", message });
  }

  function saved(video: ReplayVideo): void {
    url.current = URL.createObjectURL(video.blob);
    setState({ phase: "ready", video, url: url.current });
  }

  function frame(canvas: HTMLCanvasElement, credit: string): void {
    if (finished.current) return;
    try {
      const surface = (output.current ??= createReplayFrameCanvas());
      if (!surface.paint(canvas, credit) || recorder.current) return;
      recorder.current = createReplayRecorder(surface.canvas, saved, fail);
      setState({ phase: "recording" });
    } catch {
      fail("This browser couldn’t capture the 3D canvas.");
    }
  }

  function finish(): void {
    if (finished.current) return;
    const active = recorder.current;
    if (!active) {
      fail("The 3D replay couldn’t start, so no video was saved.");
      return;
    }
    finished.current = true;
    setState({ phase: "finishing" });
    finishTimer.current = window.setTimeout(active.finish, 130);
  }

  function timing(remainingMs: number): void {
    const seconds = Math.ceil(remainingMs / 1000);
    setRemaining((current) => (current === seconds ? current : seconds));
  }

  return { state, remaining, frame, finish, timing };
}
