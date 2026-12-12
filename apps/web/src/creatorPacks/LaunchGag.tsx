/** A custom delivery is activated only on its own recipient's launch screen. */
import { lazy, Suspense, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { RoomState } from "../room";
import { audioPrefs } from "../audio/gameAudio";
import { masterMuted, subscribeMasterMute } from "../audio/masterMutePreference";
import { subscribeAudioStatus } from "../audio/audioStatusEvents";
import { RoomPackUi } from "./RoomPackControls";
import { DownloadProgress } from "./DownloadProgress";
import { installedGag } from "./customGagChoices";
import { singleGag } from "./roomGagPolicy";
import { packEnabled, savedPacks } from "./library";
import { readPackFile, type LoadedPack } from "./readPack";
import type { IncomingPack, RoomPackBus } from "./roomPackBus";
import type { PackEntry } from "../../../../packages/asset-packs/format";
import "./launchGag.css";

const IsolatedPreview = lazy(() => import("./IsolatedPreview"));
const IsolatedAudio = lazy(async () => ({ default: (await import("./PackAudio")).IsolatedAudio }));

export function LaunchGag({ state }: { state: RoomState }) {
  const room = useContext(RoomPackUi);
  if (!room) return null;
  return <LaunchDelivery state={state} bus={room.bus} />;
}

function LaunchDelivery({ state, bus }: { state: RoomState; bus: RoomPackBus }) {
  const inbox = useSyncExternalStore(bus.subscribe, bus.current, bus.current);
  const row = inbox.find(
    ({ offer, status }) =>
      offer.purpose === "gag" &&
      offer.match === state.matchId &&
      offer.round === state.round &&
      status !== "declined",
  );
  return row ? <OneLaunchGag key={row.offer.token} row={row} bus={bus} /> : null;
}

function OneLaunchGag({ row, bus }: { row: IncomingPack; bus: RoomPackBus }) {
  const [missing, setMissing] = useState(false);
  const [effect, setEffect] = useState<{ pack: LoadedPack; entry: PackEntry }>();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (row.status !== "offered" || !row.offer.hash) return;
    const active = new AbortController();
    void (async () => {
      const local = await installedGag(row.offer.hash ?? "", row.offer.label);
      if (active.signal.aborted) return;
      if (local === "disabled") bus.answer(row.offer.token, false);
      else if (local) {
        const ready = await effectFrom(local.file);
        active.signal.throwIfAborted();
        if (ready) setEffect(ready);
      } else setMissing(true);
    })().catch(() => {
      if (!active.signal.aborted) setMissing(true);
    });
    return () => {
      active.abort();
    };
  }, [row.status, row.offer.hash, row.offer.label, row.offer.token, bus]);
  useEffect(() => {
    if (row.status !== "received") return;
    const active = new AbortController();
    void (async () => {
      const item = (await savedPacks()).find(
        (saved) => saved.hash === row.offer.hash && packEnabled(saved),
      );
      if (!item) return;
      const ready = await effectFrom(item.file);
      if (!active.signal.aborted && ready) setEffect(ready);
    })().catch(() => undefined);
    return () => {
      active.abort();
    };
  }, [row.status, row.offer.hash]);
  if (effect && !done)
    return (
      <GagEffect
        row={row}
        {...effect}
        dismiss={() => {
          setDone(true);
        }}
      />
    );
  if (row.status === "offered" && missing) return <GagDownloadPrompt row={row} bus={bus} />;
  if (row.status === "receiving" && row.progress)
    return (
      <div className="launch-gag-status">
        <DownloadProgress progress={row.progress} />
      </div>
    );
  if (row.status === "failed")
    return (
      <p className="launch-gag-status" role="status">
        {row.detail ?? "Gag‑o‑Gram couldn’t download."}
      </p>
    );
  return null;
}

async function effectFrom(file: Blob) {
  const bundle = await readPackFile(file);
  if (!singleGag(bundle)) return undefined;
  const pack = bundle.members.at(0);
  const entry = pack?.pack.entries.at(0);
  return pack && entry ? { pack, entry } : undefined;
}

function GagDownloadPrompt({ row, bus }: { row: IncomingPack; bus: RoomPackBus }) {
  return (
    <div className="launch-gag-prompt" role="dialog" aria-label="Download Gag-o-Gram">
      <strong>{row.offer.label}</strong>
      <p>{row.sender} sent you this Gag‑o‑Gram. Download it for this shot?</p>
      <div>
        <button
          type="button"
          onClick={() => {
            bus.answer(row.offer.token, false);
          }}
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => {
            bus.answer(row.offer.token, true);
          }}
        >
          Accept
        </button>
      </div>
    </div>
  );
}

function GagEffect({
  row,
  pack,
  entry,
  dismiss,
}: {
  row: IncomingPack;
  pack: LoadedPack;
  entry: PackEntry;
  dismiss: () => void;
}) {
  const muted = useSyncExternalStore(subscribeMasterMute, masterMuted);
  const effects = useSyncExternalStore(subscribeAudioStatus, () => audioPrefs().effects);
  const duration = "durationMs" in entry ? entry.durationMs : 3000;
  const path = pack.pack.clips?.find((clip) => clip.gag === entry.id)?.sound ?? entry.sound;
  useEffect(() => {
    const timer = window.setTimeout(dismiss, Math.min(duration + 1900, 9000));
    return () => {
      window.clearTimeout(timer);
    };
  }, [dismiss, duration]);
  return (
    <aside aria-label="Received Gag-o-Gram" className="launch-gag-effect">
      <header>
        <strong>{entry.name}</strong>
        <small>From {row.sender}</small>
      </header>
      <Suspense fallback={null}>
        <IsolatedPreview loaded={pack} entry={entry} />
        {!muted && effects && path && <IsolatedAudio loaded={pack} path={path} cue />}
      </Suspense>
    </aside>
  );
}
