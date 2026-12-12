/** Import links propose files; only a build-trusted signature enables automatic fetching. */
import { useCallback, useEffect, useRef, useState, type SubmitEvent } from "react";
import { DownloadProgress, type PackProgress } from "./DownloadProgress";
import { lookupRelease } from "./catalog";
import {
  parsePackLink,
  remoteInput,
  type SignedRelease,
  type RemotePackSource,
} from "./downloadPolicy";
import { verifyPackDownload } from "./importDownload";
import type { LoadedBundle } from "./readPack";

type ConfirmedFile = RemotePackSource & Partial<Pick<SignedRelease, "kind" | "bytes">>;

export function RemoteImport({
  loaded,
  showTrigger,
}: {
  showTrigger: boolean;
  loaded: (bundle: LoadedBundle, link: { url: string; sha256: string }) => void;
}) {
  const [url, setUrl] = useState("");
  const [catalog, setCatalog] = useState<string>();
  const [linkPrompt, setLinkPrompt] = useState(false);
  const [digest, setDigest] = useState("");
  const [expanded, expand] = useState(false);
  const [source, setSource] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<PackProgress>();
  const next = useRef<AbortController>(undefined);
  const disabled = import.meta.env.VITE_PACK_URL_IMPORT === "0";

  const run = useCallback(
    async (claim: (signal: AbortSignal) => ConfirmedFile | Promise<ConfirmedFile>) => {
      next.current?.abort();
      const job = new AbortController();
      next.current = job;
      setNotice("");
      setBusy(true);
      setProgress({ stage: "download", loaded: 0 });
      try {
        const file = await claim(job.signal);
        const host = new URL(file.url).hostname;
        setSource(host === location.hostname ? "Gopher catalog" : host);
        const { bundle, sha256 } = await verifyPackDownload(file, job.signal, (progress) => {
          if (!job.signal.aborted) setProgress(progress);
        });
        if (!job.signal.aborted) {
          loaded(bundle, { url: file.url, sha256 });
          setNotice("Verified and downloaded. Not shared with other players.");
          expand(false);
        }
      } catch (error) {
        if (!job.signal.aborted)
          setNotice(error instanceof Error ? error.message : "Download was discarded.");
      } finally {
        if (next.current === job) {
          next.current = undefined;
          setBusy(false);
          setProgress(undefined);
        }
      }
    },
    [loaded],
  );

  useEffect(() => {
    if (disabled) return;
    function consumeLink(): void {
      if (!location.hash) return;
      const fragment = location.hash;
      try {
        const link = parsePackLink(fragment);
        if (!link) return;
        history.replaceState(null, "", location.pathname + location.search);
        expand(true);
        setLinkPrompt(true);
        if ("catalog" in link) {
          setCatalog(link.catalog);
          setUrl("");
          setDigest("");
          setSource("Gopher catalog");
          setNotice(
            "Review this signed release, then choose Download. Nothing has been downloaded.",
          );
        } else {
          setCatalog(undefined);
          next.current?.abort();
          setUrl(link.url);
          setDigest(link.sha256 ?? "");
          setSource(new URL(link.url).hostname);
          setNotice("Review this host, then choose Download. No request has been sent.");
        }
      } catch (error) {
        history.replaceState(null, "", location.pathname + location.search);
        expand(true);
        setNotice(error instanceof Error ? error.message : "Invalid pack link.");
      }
    }
    consumeLink();
    window.addEventListener("hashchange", consumeLink);
    return () => {
      window.removeEventListener("hashchange", consumeLink);
      next.current?.abort();
    };
  }, [disabled, run]);

  if (disabled) return null;
  function request(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    try {
      if (catalog) {
        void run((signal) => lookupRelease(catalog, signal));
      } else {
        const file = remoteInput(url, digest);
        void run(() => file);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Invalid pack URL.");
    }
  }
  if (!showTrigger && !expanded && !notice) return null;
  const cancel = () => {
    next.current?.abort();
    setNotice("Download canceled.");
    setLinkPrompt(false);
    setCatalog(undefined);
    setUrl("");
    setDigest("");
    expand(false);
  };
  const fields = {
    catalog,
    url,
    digest,
    changeUrl: (value: string) => {
      setUrl(value);
      setSource("");
    },
    changeDigest: setDigest,
  };
  return (
    <section className="creator-remote" aria-label="Pack downloads">
      {showTrigger && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => {
            expand(!expanded);
          }}
        >
          Add from link
        </button>
      )}
      {!expanded && notice && <p role="status">{notice}</p>}
      {expanded && (
        <DownloadForm
          {...{ request, linkPrompt, source, fields, busy, notice, cancel, progress }}
        />
      )}
    </section>
  );
}

function DownloadForm({
  request,
  linkPrompt,
  source,
  fields,
  busy,
  notice,
  cancel,
  progress,
}: {
  request: (event: SubmitEvent<HTMLFormElement>) => void;
  linkPrompt: boolean;
  source: string;
  fields: Parameters<typeof ImportFields>[0];
  busy: boolean;
  notice: string;
  cancel: () => void;
  progress: PackProgress | undefined;
}) {
  return (
    <form onSubmit={request}>
      <strong>{linkPrompt ? "Download this pack?" : "Add from a link"}</strong>
      {source && <span className="creator-download-source">{source}</span>}
      {busy && progress ? (
        <DownloadProgress progress={progress} />
      ) : (
        <DownloadFields {...{ linkPrompt, fields }} />
      )}
      <div className="creator-actions">
        {!busy && <button type="submit">Download</button>}
        <button type="button" onClick={cancel}>
          Cancel
        </button>
      </div>
      {!busy && notice && <p role="status">{notice}</p>}
    </form>
  );
}

function DownloadFields({
  linkPrompt,
  fields,
}: {
  linkPrompt: boolean;
  fields: Parameters<typeof ImportFields>[0];
}) {
  return linkPrompt ? (
    <details>
      <summary>Download details</summary>
      <ImportFields {...fields} />
    </details>
  ) : (
    <ImportFields {...fields} />
  );
}

function ImportFields({
  catalog,
  url,
  digest,
  changeUrl,
  changeDigest,
}: {
  catalog: string | undefined;
  url: string;
  digest: string;
  changeUrl: (value: string) => void;
  changeDigest: (value: string) => void;
}) {
  if (catalog) return <small>Signed catalog release: {catalog}</small>;
  return (
    <>
      <label>
        Public HTTPS file
        <input
          type="url"
          value={url}
          placeholder="https://…"
          onChange={(e) => {
            changeUrl(e.currentTarget.value);
          }}
        />
      </label>
      <details className="creator-checksum">
        <summary>Checksum (optional)</summary>
        <label>
          SHA-256
          <input
            value={digest}
            spellCheck={false}
            autoCapitalize="none"
            onChange={(e) => {
              changeDigest(e.currentTarget.value);
            }}
          />
        </label>
      </details>
    </>
  );
}
