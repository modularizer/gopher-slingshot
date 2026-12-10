/** Discover coarse audio capability without requesting permission or exposing device identities. */
export interface VoiceDevices {
  mic: boolean;
  playback: boolean;
}

export const noVoiceDevices: VoiceDevices = { mic: false, playback: false };

export function voiceDeviceApi(): MediaDevices | undefined {
  const browser = globalThis.navigator as (Navigator & { mediaDevices?: MediaDevices }) | undefined;
  return browser?.mediaDevices;
}

export function summarizeVoiceDevices(
  devices: readonly Pick<MediaDeviceInfo, "kind" | "label">[],
  webAudioAvailable: boolean,
  outputSelectionSupported = false,
): VoiceDevices {
  const mic = devices.some(({ kind }) => kind === "audioinput");
  const output = devices.some(({ kind }) => kind === "audiooutput");
  const audioListExposed =
    outputSelectionSupported && devices.some(({ kind, label }) => kind === "audioinput" && !!label);
  // Before permission, many browsers omit audiooutput even though their default output works.
  return { mic, playback: output || (!audioListExposed && webAudioAvailable) };
}

export async function inspectVoiceDevices(): Promise<VoiceDevices> {
  const playback = typeof AudioContext === "function";
  const devices = voiceDeviceApi();
  if (typeof RTCPeerConnection !== "function" || !devices) return noVoiceDevices;
  try {
    return summarizeVoiceDevices(
      await devices.enumerateDevices(),
      playback,
      "setSinkId" in HTMLMediaElement.prototype,
    );
  } catch {
    return { mic: false, playback };
  }
}
