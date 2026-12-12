/** Permission and cleanup behavior independent of broker or browser permission prompts. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { VoicePort } from "./voicePort";
import { VoiceSession, type VoiceSnapshot } from "./voiceSession";

const meter = vi.hoisted(() => ({ active: new Set<string>() }));

vi.mock("./voicePlayback", () => ({
  VoicePlayback: class {
    add = vi.fn();
    remove = vi.fn();
    silence = vi.fn();
    speaking = () => new Set(meter.active);
    close = vi.fn();
  },
}));

const host = "0123456789ab";
const guest = "2323456789ab";
const otherToken = "1".repeat(24);

afterEach(() => {
  meter.active.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup() {
  vi.useFakeTimers();
  vi.stubGlobal("window", { setInterval, clearInterval });
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      resume = () => Promise.resolve();
      close = () => Promise.resolve();
    },
  );
  const track = { enabled: true, onended: null, stop: vi.fn() };
  const stream = { getAudioTracks: () => [track], getTracks: () => [track] };
  const getUserMedia = vi.fn<(constraints: MediaStreamConstraints) => Promise<typeof stream>>(() =>
    Promise.resolve(stream),
  );
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  const sent = vi.fn();
  const port = new VoicePort();
  port.bind(sent);
  const reports: VoiceSnapshot[] = [];
  const session = new VoiceSession(port, host, (snapshot) => {
    reports.push(snapshot);
  });
  return { session, track, stream, getUserMedia, sent, port, reports };
}

describe("voice consent and Quiet shots", () => {
  it("joins listen-only, captures audio only on unmute and restores a live mic after shots", async () => {
    const { session, track, getUserMedia, reports } = setup();
    session.setRoster([host, guest]);
    expect(getUserMedia).not.toHaveBeenCalled();
    await session.toggleMic();
    const call = getUserMedia.mock.calls[0]?.[0];
    expect(call?.video).toBe(false);
    expect(typeof call?.audio).toBe("object");
    expect(reports.at(-1)?.mic).toBe("live");
    session.setQuiet(true);
    expect(track.enabled).toBe(false);
    session.setQuiet(false);
    expect(track.enabled).toBe(true);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    await session.toggleMic();
    expect(track.stop).toHaveBeenCalledOnce();
    session.setQuiet(true);
    await session.toggleMic();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    session.close();
  });

  it("discards a delayed permission grant after leaving or becoming quiet", async () => {
    const { session, track, stream, getUserMedia } = setup();
    let grant: ((value: typeof stream) => void) | undefined;
    getUserMedia.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          grant = resolve;
        }),
    );
    const outstanding = session.toggleMic();
    session.setQuiet(true);
    grant?.(stream);
    await outstanding;
    expect(track.stop).toHaveBeenCalledOnce();
    session.close();
  });

  it("does not respond to voice presence from a peer outside this room roster", () => {
    const { session, sent, port } = setup();
    port.receive(guest, { kind: "join", from: otherToken });
    expect(sent).not.toHaveBeenCalled();
    session.close();
  });
  it("awards voice use only after a real peer link has audible activity", () => {
    const { session, port } = setup();
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    });
    const connection = { state: "connecting" };
    vi.stubGlobal(
      "RTCPeerConnection",
      class {
        get connectionState() {
          return connection.state;
        }
        addTransceiver() {
          return { sender: { replaceTrack: () => Promise.resolve() } };
        }
        createOffer() {
          return Promise.resolve({ type: "offer" });
        }
        setLocalDescription() {
          return Promise.resolve();
        }
        close() {}
      },
    );
    session.setRoster([host, guest]);
    port.receive(guest, { kind: "join", from: otherToken });
    vi.advanceTimersByTime(100);
    expect(values.size).toBe(0);
    meter.active.add(guest);
    vi.advanceTimersByTime(100);
    expect(values.size).toBe(0);
    connection.state = "connected";
    vi.advanceTimersByTime(100);
    expect(values.get("gopher-played-v1:voice")).toBe("yes");
    session.close();
  });
});
