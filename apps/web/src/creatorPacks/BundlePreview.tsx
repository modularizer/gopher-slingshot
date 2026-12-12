/** Built-in and isolated previews for pack entries. */
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { PackEntry } from "../../../../packages/asset-packs/format";
import { masterMuted, subscribeMasterMute } from "../audio/masterMutePreference";
import RewardPreview from "../gopher/RewardPreview";
import { loadEntryModel } from "./modelPreview";
import type { LoadedBundle, LoadedPack } from "./readPack";
const labels = {
  costume: "Costume",
  character: "Character",
  gear: "Gear",
  gag: "Replay gag",
  "gag-o-gram": "Gag‑o‑Gram",
};

const IsolatedPreview = lazy(() =>
  import("./IsolatedPreview").catch(() => ({
    default: () => <p role="status">3D preview isn’t available on this device.</p>,
  })),
);

function ExternalPreview({ loaded, entry }: { loaded: LoadedPack; entry: PackEntry }) {
  return (
    <div className="creator-preview creator-external-preview">
      <Suspense fallback={<p role="status">Opening 3D preview…</p>}>
        <IsolatedPreview loaded={loaded} entry={entry} />
      </Suspense>
    </div>
  );
}

function effectButtonBlocked(playing: boolean, animated: boolean, ready: boolean, muted: boolean) {
  return playing || (animated ? !ready : muted);
}

function EntryPreview({ loaded, entry }: { loaded: LoadedPack; entry: PackEntry }) {
  const [playing, setPlaying] = useState(false);
  const timer = useRef<number>(undefined);
  const sound = useRef<{ element: HTMLAudioElement; url: string }>(undefined);
  const draw = useRef<() => void>(undefined);
  const showProp = useRef<(visible: boolean) => void>(undefined);
  const [ready, setReady] = useState(false);
  const duration = "durationMs" in entry ? entry.durationMs : undefined;
  const muted = useSyncExternalStore(subscribeMasterMute, masterMuted, masterMuted);
  const soundPath = loaded.pack.clips?.find((clip) => clip.gag === entry.id)?.sound ?? entry.sound;
  const stopSound = useCallback(() => {
    if (!sound.current) return;
    sound.current.element.pause();
    URL.revokeObjectURL(sound.current.url);
    sound.current = undefined;
  }, []);
  const model = useCallback(
    () =>
      loadEntryModel(loaded, entry, (show) => {
        showProp.current = show;
        setReady(true);
      }),
    [loaded, entry],
  );
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      stopSound();
    },
    [stopSound],
  );
  useEffect(() => {
    if (muted) stopSound();
  }, [muted, stopSound]);
  function play(): void {
    if (duration) {
      showProp.current?.(true);
      draw.current?.();
      setPlaying(true);
      timer.current = window.setTimeout(() => {
        showProp.current?.(false);
        draw.current?.();
        stopSound();
        setPlaying(false);
      }, duration);
    }
    if (soundPath && !masterMuted()) {
      const url = URL.createObjectURL(loaded.asset(soundPath));
      const element = new Audio(url);
      stopSound();
      sound.current = { element, url };
      element.onended = stopSound;
      void element.play().catch(stopSound);
    }
  }
  return (
    <div className="creator-preview">
      <RewardPreview costume="classic" loadModel={model} drawHandle={draw} />
      <div className="creator-preview-caption">
        <div>
          <strong>{entry.name}</strong>
          <small>
            {labels[entry.kind]}
            {"phase" in entry ? " · " + entry.phase : ""}
          </small>
        </div>
        {(duration || soundPath) && (
          <button
            type="button"
            disabled={effectButtonBlocked(playing, !!duration, ready, muted)}
            onClick={play}
          >
            {playing ? "Playing…" : duration ? "Play effect" : "Play sound"}
          </button>
        )}
      </div>
    </div>
  );
}

function EntryIcon({ loaded, path }: { loaded: LoadedPack; path: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    const url = URL.createObjectURL(loaded.asset(path));
    setSrc(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [loaded, path]);
  return src ? <img src={src} alt="" /> : null;
}

export function BundleEntries({ bundle, isolated }: { bundle: LoadedBundle; isolated: boolean }) {
  const [memberId, setMember] = useState("");
  const [entryId, setEntry] = useState("");
  const choices = bundle.members.filter(({ pack }) => pack.entries.length > 0);
  const loaded = choices.find(({ pack }) => pack.id === memberId) ?? choices[0];
  const entry = loaded?.pack.entries.find((item) => item.id === entryId) ?? loaded?.pack.entries[0];
  if (!loaded || !entry) return null;
  const nested = bundle.members.length > 1;
  return (
    <section className="creator-content">
      {nested && (
        <div className="creator-pack-switcher">
          <h2>
            {bundle.root.name} <small>{bundle.members.length - 1} included</small>
          </h2>
          <div role="group" aria-label="Included packs" tabIndex={0}>
            {choices.map(({ pack }) => (
              <button
                type="button"
                key={pack.id}
                aria-pressed={pack.id === loaded.pack.id}
                onClick={() => {
                  setMember(pack.id);
                  setEntry("");
                }}
              >
                {pack.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {isolated ? (
        <ExternalPreview key={loaded.pack.id + "/" + entry.id} loaded={loaded} entry={entry} />
      ) : (
        <EntryPreview key={loaded.pack.id + "/" + entry.id} loaded={loaded} entry={entry} />
      )}
      <div className="creator-catalog">
        <h2>
          {loaded.pack.name}
          <small>v{loaded.pack.version}</small>
        </h2>
        <div role="group" aria-label="Pack entries">
          {loaded.pack.entries.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={entry.id === item.id}
              onClick={() => {
                setEntry(item.id);
              }}
            >
              {!isolated && item.icon && <EntryIcon loaded={loaded} path={item.icon} />}
              <span>
                {item.name}
                <small>{labels[item.kind]}</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
