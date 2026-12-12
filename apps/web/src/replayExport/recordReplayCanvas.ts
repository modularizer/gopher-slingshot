/** Capture the rendered animation canvas, not the page, camera, microphone or voice chat. */
const candidates = [
  "video/mp4;codecs=avc1.42001E",
  "video/mp4",
  "video/webm;codecs=vp8",
  "video/webm",
];
const capBytes = 16 * 1024 * 1024;
const captureFps = 24;
export const maxRecordingMs = 45_000;

export interface ReplayVideo {
  blob: Blob;
  extension: "mp4" | "webm";
}

export function replayFormat(supports: (type: string) => boolean): string | undefined {
  return candidates.find(supports);
}

export function replayExportSupported(): boolean {
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function"
  );
}

export function createReplayRecorder(
  canvas: HTMLCanvasElement,
  complete: (video: ReplayVideo) => void,
  error: (message: string) => void,
) {
  const stream = canvas.captureStream(captureFps);
  const stopTracks = (): void => {
    for (const track of stream.getTracks()) track.stop();
  };
  const chunks: Blob[] = [];
  let recording: MediaRecorder;
  try {
    const mimeType = replayFormat((type) => MediaRecorder.isTypeSupported(type));
    recording = new MediaRecorder(stream, {
      ...(mimeType && { mimeType }),
      videoBitsPerSecond: 1_800_000,
    });
  } catch (failure) {
    stopTracks();
    throw failure;
  }
  let bytes = 0;
  let canceled = false;
  const end = (): void => {
    if (recording.state !== "inactive") recording.stop();
  };
  function fail(message: string): void {
    canceled = true;
    end();
    stopTracks();
    error(message);
  }
  recording.addEventListener("dataavailable", ({ data }) => {
    if (canceled || !data.size) return;
    bytes += data.size;
    if (bytes <= capBytes) chunks.push(data);
    else fail("This replay was too large to save.");
  });
  recording.addEventListener("error", () => {
    fail("The browser couldn’t record this replay.");
  });
  recording.addEventListener("stop", () => {
    stopTracks();
    if (canceled) return;
    const type = recording.mimeType || chunks[0]?.type || "video/webm";
    const extension = type.includes("mp4") ? "mp4" : "webm";
    if (!bytes) error("No video was recorded. Try again.");
    else complete({ blob: new Blob(chunks, { type }), extension });
  });
  try {
    recording.start(500);
  } catch (failure) {
    stopTracks();
    throw failure;
  }
  return {
    finish: end,
    cancel() {
      canceled = true;
      end();
      stopTracks();
    },
  };
}
