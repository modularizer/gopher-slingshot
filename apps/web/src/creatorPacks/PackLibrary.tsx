/** Private-session Creator Packs page; nothing imported here enters a real room. */
import {
  useCallback,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from "react";
import { readLocalPack, readPackFile, readStarterPack, type LoadedBundle } from "./readPack";
import { CopyPackPrompt } from "./CopyPackPrompt";
import { BundleEntries } from "./BundlePreview";
import { LocalPacks } from "./LocalPacks";
import { GeoPackContent } from "./GeoPackContent";
import { PackAudioClips } from "./PackAudio";
import { importPackFile } from "./importDownload";
import { RemoteImport } from "./RemoteImport";
import type { SavedPack } from "./library";
import "./page.css";

const folderPicker = { webkitdirectory: "" };
function usePackLibrary() {
  const [opened, setOpened] = useState<{
    loaded: LoadedBundle;
    revision: number;
    isolate?: boolean;
    justDownloaded?: boolean;
    source: SavedPack["source"];
    link?: NonNullable<SavedPack["download"]>;
  }>();
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef(0);
  async function open(
    read: () => Promise<LoadedBundle>,
    source: SavedPack["source"] = "mine",
    isolate = false,
  ) {
    const token = ++active.current;
    setBusy(true);
    setNotice("");
    try {
      const next = await read();
      if (active.current !== token) return;
      setOpened({ loaded: next, revision: token, source, isolate });
      setAdding(false);
    } catch (error) {
      if (active.current === token)
        setNotice(error instanceof Error ? error.message : "Pack could not be opened.");
    } finally {
      if (active.current === token) setBusy(false);
    }
  }
  const showDownload = useCallback(
    (loaded: LoadedBundle, link: NonNullable<SavedPack["download"]>) => {
      const revision = ++active.current;
      setBusy(false);
      setNotice("");
      setOpened({ loaded, revision, source: "download", link, justDownloaded: true });
      setAdding(false);
    },
    [],
  );
  function choose(event: ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.currentTarget.files ?? []);
    if (files.length) void open(() => readLocalPack(files));
    event.currentTarget.value = "";
  }
  function files(items: readonly File[]): void {
    const item = items.at(0);
    if (!item) return;
    if (items.length !== 1) {
      setNotice("Add one .gopherpack or .glb file at a time.");
      return;
    }
    void open(() => importPackFile(item), "mine", true);
  }
  function filePicker(event: ChangeEvent<HTMLInputElement>): void {
    files(Array.from(event.currentTarget.files ?? []));
    event.currentTarget.value = "";
  }
  function drop(event: DragEvent<HTMLElement>): void {
    event.preventDefault();
    files(Array.from(event.dataTransfer.files));
  }
  return { opened, notice, adding, setAdding, busy, open, choose, filePicker, drop, showDownload };
}

export default function PackLibrary({
  standalone = false,
  actions,
}: {
  standalone?: boolean;
  actions?: ReactNode;
}) {
  const { opened, notice, adding, setAdding, busy, open, choose, filePicker, drop, showDownload } =
    usePackLibrary();
  return (
    <section
      className="creator-page"
      data-standalone={standalone}
      onDragOver={allowDrop}
      onDrop={drop}
    >
      {standalone && (
        <a className="creator-back" href={import.meta.env.BASE_URL}>
          ‹ Gopher Slingshot
        </a>
      )}
      <div className="creator-workbench">
        <header className="creator-library-header">
          <PackBadge />
          <div>
            <h1>{standalone ? "My Packs" : "Your packs"}</h1>
            <small>Extra gophers, gags &amp; courses</small>
          </div>
          <button
            className="creator-add"
            type="button"
            aria-expanded={adding}
            onClick={() => {
              setAdding(!adding);
            }}
          >
            {adding ? "Done" : "+ Add pack"}
          </button>
        </header>
        {adding && <AddPackFiles chooseFolder={choose} chooseFile={filePicker} starter={open} />}
        <RemoteImport loaded={showDownload} showTrigger={adding} />
        {busy && <p role="status">Checking pack…</p>}
        {notice && <p role="alert">{notice}</p>}
        <LibrarySaved opened={opened} open={open} />
        <div className="creator-library-footer">
          <CopyPackPrompt />
          {actions}
        </div>
      </div>
      {opened && <OpenedPack pack={opened} />}
    </section>
  );
}

function LibrarySaved({
  opened,
  open,
}: Pick<ReturnType<typeof usePackLibrary>, "opened" | "open">) {
  return (
    <LocalPacks
      bundle={opened?.source === "room" ? undefined : opened?.loaded}
      download={opened?.source === "download"}
      link={opened?.link}
      isolate={opened?.isolate ?? false}
      open={(pack) => {
        void open(() => readPackFile(pack.file), pack.source, pack.isolate);
      }}
    />
  );
}

function OpenedPack({ pack }: { pack: NonNullable<ReturnType<typeof usePackLibrary>["opened"]> }) {
  if (pack.justDownloaded) return null;
  return (
    <>
      <BundleEntries
        key={"bundle:" + pack.revision.toString()}
        bundle={pack.loaded}
        isolated={pack.source !== "mine" || !!pack.isolate}
      />
      <GeoPackContent bundle={pack.loaded} />
      <PackAudioClips key={"audio:" + pack.revision.toString()} bundle={pack.loaded} />
    </>
  );
}

function allowDrop(event: DragEvent<HTMLElement>): void {
  if (event.dataTransfer.types.includes("Files")) event.preventDefault();
}

export function PackBadge() {
  return (
    <svg className="creator-pack-badge" aria-hidden="true" viewBox="0 0 44 44" fill="none">
      <path fill="#243529" stroke="#b3c785" d="M22 2 40 12v20L22 42 4 32V12Z" />
      <path fill="#b67b44" d="m11 16 11-6 11 6v13l-11 6-11-6Z" />
      <path fill="#e5ac53" d="m11 16 11-6 11 6-11 6Z" />
      <path fill="#92582f" d="M22 22v13l11-6V16Z" />
      <path stroke="#fff0aa" strokeWidth="2.2" d="m17 13 11 6v6" />
      <path stroke="#f6e6ac" strokeWidth="1.7" d="m14 25 4 2" />
    </svg>
  );
}

function AddPackFiles({
  chooseFolder,
  chooseFile,
  starter,
}: {
  chooseFolder: (event: ChangeEvent<HTMLInputElement>) => void;
  chooseFile: (event: ChangeEvent<HTMLInputElement>) => void;
  starter: (read: () => Promise<LoadedBundle>) => Promise<void>;
}) {
  return (
    <div className="creator-import-choices">
      <label className="creator-open creator-drop">
        <b>Choose a file or drop it here</b>
        <small>.gopherpack or .glb</small>
        <input
          aria-label="Choose pack file"
          type="file"
          accept=".gopherpack,.glb"
          onChange={chooseFile}
        />
      </label>
      <label className="creator-open creator-folder">
        Open a pack folder
        <input
          aria-label="Open pack folder"
          type="file"
          {...folderPicker}
          multiple
          onChange={chooseFolder}
        />
      </label>
      <details className="creator-starters">
        <summary>Try an example</summary>
        <div>
          <button
            type="button"
            onClick={() => {
              void starter(readStarterPack);
            }}
          >
            Try starter bundle
          </button>
          <button
            type="button"
            onClick={() => {
              void starter(() => readStarterPack("geography-starter"));
            }}
          >
            Try geography pack
          </button>
        </div>
      </details>
    </div>
  );
}
