/** Render untrusted art only after a click, in a sandbox with no game-origin access. */
import { useEffect, useMemo, useRef, useState } from "react";
import viewerScript from "virtual:gopher-sandbox-viewer";
import type { PackEntry } from "../../../../packages/asset-packs/format";
import { replayRigPath } from "../replayRigPath";
import type { LoadedPack } from "./readPack";
import { boundedPublicGet } from "./boundedFetch";

function documentForViewer(): string {
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
  const agent = viewerScript.replace(/<\/script/giu, "<\\/script");
  return `<!doctype html><html lang="en"><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}' 'wasm-unsafe-eval'; style-src 'nonce-${nonce}'; connect-src blob:; img-src blob:; base-uri 'none'; form-action 'none'; object-src 'none'">
  <meta name="referrer" content="no-referrer">
  <style nonce="${nonce}">html,body,canvas{width:100%;height:100%;margin:0;display:block;overflow:hidden;background:#213829}</style>
  <canvas aria-label="3D asset model"></canvas><script nonce="${nonce}">${agent}</script></html>`;
}

export default function IsolatedPreview({
  loaded,
  entry,
}: {
  loaded: LoadedPack;
  entry: PackEntry;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const sent = useRef(false);
  const cleanup = useRef<() => void>(undefined);
  useEffect(
    () => () => {
      cleanup.current?.();
    },
    [],
  );
  const doc = useMemo(documentForViewer, []);
  const [status, setStatus] = useState<"checking" | "ready" | "failed">("checking");

  async function mount(): Promise<void> {
    const target = frame.current?.contentWindow;
    if (!target || sent.current) return;
    sent.current = true;
    const channel = new MessageChannel();
    const lease = new AbortController();
    const timer = window.setTimeout(() => {
      close();
      setStatus("failed");
    }, 20_000);
    function close(): void {
      window.clearTimeout(timer);
      channel.port1.close();
      lease.abort();
    }
    cleanup.current = close;
    function finish(result: "ready" | "failed"): void {
      if (lease.signal.aborted) return;
      close();
      setStatus(result);
    }
    channel.port1.onmessage = (event: MessageEvent<unknown>) => {
      if (event.data === "ready" || event.data === "failed") finish(event.data);
    };
    try {
      const asset = await loaded.asset(entry.model).arrayBuffer();
      const standalone = loaded.pack.id.startsWith("glb-");
      const rig = standalone
        ? undefined
        : await boundedPublicGet(
            new URL(import.meta.env.BASE_URL + replayRigPath, location.origin).href,
            8 * 1024 * 1024,
            lease.signal,
          );
      if (lease.signal.aborted) return;
      target.postMessage({ asset, entry, rig }, "*", [channel.port2, asset, ...(rig ? [rig] : [])]);
    } catch {
      finish("failed");
    }
  }

  return (
    <>
      {status !== "failed" && (
        <iframe
          title="3D pack preview"
          ref={frame}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          srcDoc={doc}
          onLoad={() => {
            void mount();
          }}
          data-viewer-state={status}
        />
      )}
      {status !== "ready" && (
        <p role="status">
          {status === "failed"
            ? "This model couldn’t be displayed on this device."
            : "Opening 3D preview…"}
        </p>
      )}
    </>
  );
}
