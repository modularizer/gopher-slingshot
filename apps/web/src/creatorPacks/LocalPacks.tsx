/** Local saves and passive received packs. Opening a preview is a separate action. */
import { useEffect, useState } from "react";
import { roomPackSyncEnabled, setRoomPackSync } from "./syncPreference";
import type { LoadedBundle } from "./readPack";
import {
  deleteSavedPack,
  packEnabled,
  savePack,
  savedPacks,
  setPackEnabled,
  watchPackLibrary,
  type SavedPack,
} from "./library";

export function LocalPacks({
  bundle,
  download,
  link,
  isolate,
  open,
}: {
  bundle: LoadedBundle | undefined;
  download: boolean;
  isolate: boolean;
  link?: SavedPack["download"];
  open: (pack: SavedPack) => void;
}) {
  const [sync, setSync] = useState(roomPackSyncEnabled);
  const [rows, setRows] = useState<SavedPack[]>([]);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void savedPacks().then(
        (next) => {
          if (alive) setRows(next);
        },
        () => {
          if (alive) setNotice("This browser’s local pack library is unavailable.");
        },
      );
    };
    refresh();
    const unlisten = watchPackLibrary(refresh);
    return () => {
      alive = false;
      unlisten();
    };
  }, []);
  async function save(next: LoadedBundle): Promise<void> {
    try {
      const { id, version, name } = next.root;
      await savePack({
        hash: next.fingerprint,
        id,
        version,
        name,
        source: download ? "download" : "mine",
        ...(link ? { download: link } : {}),
        savedAt: Date.now(),
        ...(isolate ? { isolate } : {}),
        file: next.file(),
      });
      setNotice("Saved on this device.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save this pack.");
    }
  }
  const current = rows.find((row) => row.hash === bundle?.fingerprint);
  return (
    <section className="creator-library" aria-label="Saved packs">
      {bundle && !current && (
        <div className="creator-save-card">
          <strong>{bundle.root.name}</strong>
          <button
            type="button"
            onClick={() => {
              void save(bundle);
            }}
          >
            Save on this device
          </button>
        </div>
      )}
      {notice && (
        <p className="creator-notice" role="status">
          {notice}
        </p>
      )}
      {rows.length === 0 && !bundle && (
        <p className="creator-empty">No packs yet. Add one to get started.</p>
      )}
      {rows.map((row) => (
        <SavedPackRow key={row.hash} row={row} open={open} report={setNotice} />
      ))}
      <label className="creator-sync">
        <input
          type="checkbox"
          checked={sync}
          disabled={import.meta.env.VITE_ROOM_PACK_SYNC === "0"}
          onChange={(event) => {
            setRoomPackSync(event.currentTarget.checked);
            setSync(roomPackSyncEnabled());
          }}
        />
        Allow pack offers in rooms
      </label>
    </section>
  );
}

function packSource(row: SavedPack): string {
  return row.source === "room"
    ? " · From a room"
    : row.source === "download"
      ? " · From a URL"
      : "";
}

function SavedPackRow({
  row,
  open,
  report,
}: {
  row: SavedPack;
  open: (pack: SavedPack) => void;
  report: (message: string) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const enabled = packEnabled(row);
  function change(): void {
    void setPackEnabled(row.hash, !enabled).then(
      () => {
        report(enabled ? "Pack disabled." : "Pack enabled.");
      },
      () => {
        report("Could not update this pack.");
      },
    );
  }
  function remove(): void {
    void deleteSavedPack(row.hash).then(
      () => {
        report("Deleted from this device.");
      },
      () => {
        report("Could not delete this pack.");
      },
    );
  }
  return (
    <div className="creator-saved-row" data-pack-enabled={enabled}>
      <button
        className="creator-pack-title"
        type="button"
        onClick={() => {
          open(row);
        }}
      >
        <span aria-hidden="true" className="creator-pack-tile">
          ⬢
        </span>
        <span>
          {row.name}
          <small>
            v{row.version}
            {packSource(row)}
            {enabled ? "" : " · Disabled"}
          </small>
        </span>
      </button>
      <button
        type="button"
        className="creator-pack-toggle"
        aria-pressed={enabled}
        aria-label={(enabled ? "Disable " : "Enable ") + row.name}
        onClick={change}
      >
        {enabled ? "On" : "Off"}
      </button>
      <button
        type="button"
        className="creator-pack-delete"
        aria-label={"Delete " + row.name}
        onClick={() => {
          setConfirm(true);
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 7h16m-11 0V4h6v3M6 7l1 13h10l1-13m-8 4v5m4-5v5" />
        </svg>
      </button>
      {confirm && (
        <div
          className="creator-delete-confirm"
          role="group"
          aria-label={"Delete " + row.name + " from this device?"}
        >
          <small>Remove from this device?</small>
          <button
            type="button"
            onClick={() => {
              setConfirm(false);
            }}
          >
            Cancel
          </button>
          <button type="button" onClick={remove}>
            Delete
          </button>
        </div>
      )}
    </div>
  );
}
