/** Optional headless collector tab: move opaque request/response bytes between RTChat and Node. */
import { useEffect, useState } from "react";
import { ownerKey } from "./ownerEnvelope";
import { connectOwnerPeer } from "./ownerRelay";

type OwnerBinding = (data: string, sender: string) => Promise<object | undefined>;
function ownerHost(): OwnerBinding | undefined {
  const found: unknown = Reflect.get(window, "__gopherOwnerRelay");
  if (typeof found === "function") return found as OwnerBinding;
  return undefined;
}

export function OwnerCollectorBridge(): React.JSX.Element | null {
  const [linked, setLinked] = useState(false);
  const [fingerprint, setFingerprint] = useState("");
  const [online, setOnline] = useState(false);
  useEffect(() => {
    const deliver = ownerHost();
    if (!deliver) return;
    const life = new AbortController();
    const isClosed = (): boolean => life.signal.aborted;
    let disconnect: (() => void) | undefined;
    const connect = async (): Promise<void> => {
      const owner = await ownerKey();
      if (life.signal.aborted || !owner) return;
      setFingerprint(owner.id);
      let waiting = 0;
      const peer = await connectOwnerPeer(
        "owner",
        owner.id,
        (data, sender) => {
          if (
            life.signal.aborted ||
            waiting >= 48 ||
            typeof data !== "string" ||
            data.length > 12_320
          )
            return;
          waiting += 1;
          void deliver(data, sender)
            .then((response) => {
              if (!life.signal.aborted && response) peer.send(response, sender);
            })
            .catch(() => undefined)
            .finally(() => {
              waiting -= 1;
            });
        },
        (_, ready) => {
          if (!life.signal.aborted && ready) setLinked(true);
        },
        () => {
          if (!isClosed()) setOnline(true);
        },
      );
      if (isClosed()) peer.close();
      else disconnect = peer.close;
    };
    void connect().catch(() => undefined);
    return () => {
      life.abort();
      disconnect?.();
    };
  }, []);
  if (!fingerprint) return null;
  const state = linked ? "linked" : online ? "ready" : "starting";
  return (
    <p data-owner-key={fingerprint} data-owner-relay={state}>
      {online ? "Collector relay ready" : "Connecting collector relay…"}
    </p>
  );
}
