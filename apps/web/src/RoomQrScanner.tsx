/** Decode room invites on the device and release the camera when the scanner closes. */
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { PermissionRecovery } from "./PermissionRecovery";
import { startTelemetryTiming } from "./telemetry/elapsedTelemetry";
import { notePrivateCameraFailure } from "./telemetry/privateHistory";
import { cameraPermissionIssue, type PermissionIssue } from "./devicePermissionRecovery";

import "./roomQrScanner.css";

function scanFrame(video: HTMLVideoElement, context: CanvasRenderingContext2D): string | undefined {
  if (video.readyState < video.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) return;
  const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.round(video.videoWidth * scale);
  const height = Math.round(video.videoHeight * scale);
  if (context.canvas.width !== width || context.canvas.height !== height) {
    context.canvas.width = width;
    context.canvas.height = height;
  }
  context.drawImage(video, 0, 0, width, height);
  return jsQR(context.getImageData(0, 0, width, height).data, width, height)?.data;
}

export default function RoomQrScanner({
  onCode,
}: {
  onCode: (value: string) => boolean;
}): React.JSX.Element {
  const video = useRef<HTMLVideoElement>(null);
  const accept = useRef(onCode);
  accept.current = onCode;
  const [status, setStatus] = useState("Opening camera…");
  const [issue, setIssue] = useState<PermissionIssue>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const output = video.current;
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const devices = Reflect.get(navigator, "mediaDevices") as MediaDevices | undefined;
    if (!context || !output || !devices) {
      setIssue("unsupported");
      notePrivateCameraFailure("unsupported");
      return;
    }
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const lifetime = new AbortController();
    const timing = startTelemetryTiming("permission.camera");
    const promptWait = timing
      ? window.setTimeout(() => {
          timing.sample("pending");
        }, 15_000)
      : 0;
    let rejected: string | undefined;
    function stop(): void {
      lifetime.abort();
      window.clearTimeout(promptWait);
      timing?.finish("cancelled");
      window.clearTimeout(timer);
      for (const track of stream?.getTracks() ?? []) track.stop();
      if (output) output.srcObject = null;
    }
    function tick(): void {
      if (lifetime.signal.aborted || !output || !context) return;
      const code = document.hidden ? undefined : scanFrame(output, context);
      if (code && code !== rejected) {
        if (accept.current(code)) {
          stop();
          return;
        }
        rejected = code;
        setStatus("That isn’t a room invite. Try a different QR code.");
      }
      timer = window.setTimeout(tick, 160);
    }
    void devices
      .getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      .then(async (opened) => {
        stream = opened;
        if (lifetime.signal.aborted) {
          stop();
          return;
        }
        window.clearTimeout(promptWait);
        timing?.finish("granted");
        output.srcObject = opened;
        await output.play();
        setStatus("Point your camera at a room invite.");
        tick();
      })
      .catch((error: unknown) => {
        if (!lifetime.signal.aborted) {
          const issue = cameraPermissionIssue(error);
          timing?.finish(issue);
          setIssue(issue);
          notePrivateCameraFailure(issue);
        }
        stop();
      });
    return stop;
  }, [attempt]);
  return (
    <div className="room-scanner">
      <video ref={video} muted playsInline hidden={Boolean(issue)} aria-label="Room QR scanner" />
      <p role="status">
        {issue
          ? "Camera unavailable. Scan with your phone’s Camera app or enter the code."
          : status}
      </p>
      {issue && (
        <>
          <PermissionRecovery capability="camera" issue={issue} />
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setIssue(undefined);
              setStatus("Opening camera…");
              setAttempt((value) => value + 1);
            }}
          >
            Retry camera
          </button>
        </>
      )}
    </div>
  );
}
