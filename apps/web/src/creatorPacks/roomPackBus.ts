/** Connects room consent UI and its existing private peer transport. */
import type { PackProgress } from "./DownloadProgress";
import type { PackOffer } from "./roomWire";

export interface IncomingPack {
  offer: PackOffer;
  sender: string;
  status: "offered" | "receiving" | "received" | "declined" | "failed";
  detail?: string;
  progress?: PackProgress;
}
export interface RoomPackSender {
  offer(
    peer: string,
    offer: Omit<PackOffer, "t" | "token">,
    file?: Blob,
    original?: string,
  ): boolean;
  answer(token: string, accepted: boolean): void;
}
const empty: readonly IncomingPack[] = [];
export function roomPackBus() {
  let bound: RoomPackSender | undefined;
  let rows: readonly IncomingPack[] = empty;
  const listeners = new Set<() => void>();
  function emit(): void {
    for (const listener of listeners) listener();
  }
  return {
    current: () => rows,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    bind(port: RoomPackSender) {
      bound = port;
      return () => {
        if (bound === port) {
          bound = undefined;
          rows = empty;
          emit();
        }
      };
    },
    offer(
      peer: string,
      proposal: Omit<PackOffer, "t" | "token">,
      file?: Blob,
      original?: string,
    ): boolean {
      return bound?.offer(peer, proposal, file, original) ?? false;
    },
    answer(token: string, accepted: boolean): void {
      bound?.answer(token, accepted);
    },
    record(row: IncomingPack): void {
      rows = [...rows.filter((item) => item.offer.token !== row.offer.token), row].slice(-24);
      emit();
    },
    remove(token: string): void {
      rows = rows.filter((item) => item.offer.token !== token);
      emit();
    },
  };
}
export type RoomPackBus = ReturnType<typeof roomPackBus>;
