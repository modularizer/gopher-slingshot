/** Separate control and lossy audio lanes on an already-open RTChat peer connection. */
export type VoiceLink = { pc: RTCPeerConnection; voice: RTCDataChannel; floor: RTCDataChannel };

export function openVoiceLink(pc: RTCPeerConnection): VoiceLink {
  const voice = pc.createDataChannel("rtchat-voice-v1", {
    negotiated: true,
    id: 43,
    ordered: false,
    maxRetransmits: 0,
  });
  try {
    const floor = pc.createDataChannel("rtchat-voice-floor-v1", {
      negotiated: true,
      id: 42,
      ordered: true,
    });
    voice.binaryType = "arraybuffer";
    return { pc, voice, floor };
  } catch (error) {
    voice.close();
    throw error;
  }
}

export function sendFloor(channel: RTCDataChannel, wire: string): void {
  if (channel.readyState !== "open" || channel.bufferedAmount > 32_768) return;
  try {
    channel.send(wire);
  } catch {
    /* Link can close during this operation. */
  }
}

export function sendAudio(channel: RTCDataChannel, packet: ArrayBuffer): void {
  if (channel.readyState !== "open" || channel.bufferedAmount >= 2048) return;
  try {
    channel.send(packet);
  } catch {
    /* Never queue or retry expired voice. */
  }
}
