/** Accepted pack audio is decoded in an opaque-origin frame, never the game document. */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { masterMuted, subscribeMasterMute } from "../audio/masterMutePreference";
import type { LoadedBundle, LoadedPack } from "./readPack";
import "./packAudio.css";

function playerDocument(): string {
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; media-src blob:; base-uri 'none'; form-action 'none'; object-src 'none'">
  <meta name="referrer" content="no-referrer">
  <style nonce="${nonce}">html,body{margin:0;color:#fff;color-scheme:dark;font:14px system-ui} audio{width:100%;height:44px} p{margin:0}</style>
  <audio controls preload="none" aria-label="Pack audio playback"></audio><p role="status"></p>
  <script nonce="${nonce}">
    const audio = document.querySelector("audio"), status = document.querySelector("p");
    function loadAudio(event) {
      if (event.source !== parent || !event.data ||
          !(event.data.bytes instanceof ArrayBuffer) ||
          !["audio/ogg", "audio/mpeg"].includes(event.data.type)) return;
      removeEventListener("message", loadAudio);
      const url = URL.createObjectURL(new Blob([event.data.bytes], {type:event.data.type}));
      audio.src = url;
      const port = event.ports[0];
      if (port) {
        audio.controls = false;
        audio.loop = !!event.data.loop;
        audio.volume = 0.24;
        audio.addEventListener("playing", () => port.postMessage(true));
        audio.addEventListener("pause", () => port.postMessage(false));
        void audio.play().catch(() => port.postMessage(false));
      }
      audio.addEventListener("error", () => {
        port?.postMessage(false);
        audio.hidden = true;
        status.textContent = "This clip could not be played on this device.";
      });
      addEventListener("pagehide", () => {
        audio.pause();
        URL.revokeObjectURL(url);
      }, {once:true});
    }
    addEventListener("message", loadAudio);
  </script></html>`;
}

export function IsolatedAudio({
  loaded,
  path,
  music,
  cue,
}: {
  loaded: LoadedPack;
  path: string;
  music?: (playing: boolean) => void;
  cue?: boolean;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const sent = useRef(false);
  const [srcDoc] = useState(playerDocument);
  const [failed, setFailed] = useState(false);
  const port = useRef<MessagePort>(null);
  useEffect(() => () => port.current?.close(), []);
  function send(target: Window, bytes: ArrayBuffer, type: string): void {
    if (!music && !cue) {
      target.postMessage({ bytes, type }, "*", [bytes]);
      return;
    }
    const channel = new MessageChannel();
    channel.port1.onmessage = (event: MessageEvent<unknown>) => {
      if (typeof event.data === "boolean") music?.(event.data);
    };
    port.current = channel.port1;
    target.postMessage({ bytes, type, loop: !!music }, "*", [bytes, channel.port2]);
  }
  async function load(): Promise<void> {
    const target = frame.current;
    if (!target || sent.current) return;
    sent.current = true;
    try {
      const blob = loaded.asset(path);
      if (blob.type !== "audio/mpeg" && blob.type !== "audio/ogg")
        throw Error("Invalid audio type");
      const bytes = await blob.arrayBuffer();
      if (target === frame.current && target.contentWindow && !masterMuted()) {
        send(target.contentWindow, bytes, blob.type);
      }
    } catch {
      if (music) music(false);
      else setFailed(true);
    }
  }
  return failed ? (
    <p role="status">This clip is unavailable.</p>
  ) : (
    <iframe
      className="creator-pack-audio-player"
      title="Isolated pack audio player"
      ref={frame}
      sandbox="allow-scripts"
      allow={music || cue ? "autoplay *" : undefined}
      hidden={!!music || cue}
      referrerPolicy="no-referrer"
      srcDoc={srcDoc}
      onLoad={() => {
        void load();
      }}
    />
  );
}

export function PackAudioClips({ bundle }: { bundle: LoadedBundle }) {
  const muted = useSyncExternalStore(subscribeMasterMute, masterMuted, masterMuted);
  const [requested, setRequested] = useState("");
  const rows = bundle.members.flatMap((loaded) => [
    ...(loaded.pack.clips ?? []).map(({ id, name, sound, phase, gag }) => ({
      loaded,
      id: "clip/" + id,
      name,
      sound,
      use: phase ?? (gag ? loaded.pack.entries.find((entry) => entry.id === gag)?.name : undefined),
    })),
    ...loaded.pack.entries.flatMap((entry) =>
      entry.sound
        ? [
            {
              loaded,
              id: "entry/" + entry.id,
              name: entry.name,
              sound: entry.sound,
              use: "Effect sound",
            },
          ]
        : [],
    ),
  ]);
  if (rows.length === 0) return null;
  return (
    <section className="creator-catalog creator-pack-audio" aria-label="Pack audio">
      <h2>Audio clips</h2>
      {muted && <p role="status">Game audio is muted.</p>}
      {rows.map(({ loaded, id, name, sound, use }) => {
        const key = loaded.pack.id + "/" + id;
        const shown = !muted && requested === key;
        return (
          <div className="creator-pack-audio-clip" key={key}>
            <div className="creator-pack-audio-row">
              <div>
                <strong>{name}</strong>
                {use && <small>{use}</small>}
              </div>
              <button
                type="button"
                disabled={muted}
                onClick={() => {
                  setRequested(shown ? "" : key);
                }}
              >
                {shown ? "Close player" : "Open player"}
              </button>
            </div>
            {shown && <IsolatedAudio loaded={loaded} path={sound} />}
          </div>
        );
      })}
    </section>
  );
}
