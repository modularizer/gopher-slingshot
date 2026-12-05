/** RTC pairing owned by a display, independent of its room roster membership. */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { connectPhoneController, type PhoneControllerPeer } from "./phoneControllerPeer";
import {
  newControllerId,
  newControllerToken,
  type ControllerInput,
  type ControllerEnvelope,
} from "./phoneControllerWire";

export type PairStatus = "waiting" | "paired" | "disconnected" | "unavailable";
interface PairSession {
  token: string | null;
  status: PairStatus;
  start: () => void;
  reset: () => void;
  setReceiver: (receive: ((input: ControllerInput) => void) | null) => void;
}
const ControllerContext = createContext<PairSession | null>(null);

export function PhoneControllerProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<PairStatus>("waiting");
  const receiver = useRef<((input: ControllerInput) => void) | null>(null);

  useEffect(() => {
    if (!token) return;
    let abandoned = false;
    let phone: string | undefined;
    let peer: PhoneControllerPeer | undefined;
    function receive({ id, message }: ControllerEnvelope): void {
      if (abandoned) return;
      if (message.kind === "hello" && (!phone || phone === id)) {
        phone = id;
        peer?.send({ kind: "paired", to: id });
        setStatus("paired");
      } else if (phone === id && (message.kind === "aim" || message.kind === "origin")) {
        receiver.current?.(message);
      }
    }
    void connectPhoneController({
      role: "screen",
      token,
      id: newControllerId(),
      receive,
      connected: () => undefined,
      disconnected: () => {
        phone = undefined;
        if (!abandoned) setStatus("disconnected");
      },
    })
      .then((session) => {
        if (abandoned) session.close();
        else peer = session;
      })
      .catch(() => {
        if (!abandoned) setStatus("unavailable");
      });
    return () => {
      abandoned = true;
      peer?.close();
    };
  }, [token]);

  const value: PairSession = {
    token,
    status,
    start() {
      if (!token) setToken(newControllerToken());
    },
    reset() {
      setStatus("waiting");
      setToken(newControllerToken());
    },
    setReceiver(next) {
      receiver.current = next;
    },
  };
  return <ControllerContext.Provider value={value}>{children}</ControllerContext.Provider>;
}
export function usePhoneControllerPairing(): PairSession | null {
  return useContext(ControllerContext);
}
export function useControllerReceiver(receive: (input: ControllerInput) => void): void {
  const session = usePhoneControllerPairing();
  const handler = useRef(receive);
  handler.current = receive;
  useEffect(() => {
    if (!session) return;
    session.setReceiver((input) => {
      handler.current(input);
    });
    return () => {
      session.setReceiver(null);
    };
  }, [session]);
}
