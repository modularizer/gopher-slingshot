/** The setup layer owns the camera; the round and calibration lease it only while visible. */
import { createContext, useContext, useEffect } from "react";

export interface LobbyCamera {
  stream: MediaStream | undefined;
  acquire: () => () => void;
}

export const LobbyCameraContext = createContext<LobbyCamera | undefined>(undefined);

export function useCameraFeed(enabled: boolean): MediaStream | undefined {
  return useCameraAttempt(enabled).stream;
}

export function useCameraAttempt(enabled: boolean): {
  stream: MediaStream | undefined;
  failed: boolean;
  available: boolean;
} {
  const camera = useContext(LobbyCameraContext);
  const stream = enabled ? camera?.stream : undefined;
  useEffect(() => {
    if (!camera?.stream || !enabled) return;
    return camera.acquire();
  }, [camera, enabled]);
  return { stream, failed: enabled && !stream, available: Boolean(camera?.stream) };
}
