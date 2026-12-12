/** Pack offers are addressed to one player. A required course is shown to the whole lobby. */
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { DownloadProgress } from "./DownloadProgress";
import type { RoomState } from "../room";
import type { RoomEventBody } from "../roomLog";
import { coursePackReady } from "../roomPackRequirement";
import type { IncomingPack, RoomPackBus } from "./roomPackBus";
import { packEnabled, savedPacks, watchPackLibrary } from "./library";
import { roomPackSyncEnabled } from "./syncPreference";
import "./roomPackControls.css";

export interface PackRoomProps {
  state: RoomState;
  self: string;
  bus: RoomPackBus;
  send: (body: RoomEventBody) => void;
}
export const RoomPackUi = createContext<Omit<PackRoomProps, "state"> | undefined>(undefined);
export function RoomAux({
  bus,
  id,
  send,
  solo,
  children,
}: {
  bus: RoomPackBus;
  id: string;
  send: PackRoomProps["send"];
  solo?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <RoomPackUi.Provider value={solo ? undefined : { bus, self: id, send }}>
      {children}
    </RoomPackUi.Provider>
  );
}
export function LobbyPackControls({ state }: { state: RoomState }) {
  const props = useContext(RoomPackUi);
  return props && <RoomPackControls state={state} {...props} />;
}

function recipientText(row: IncomingPack): string {
  return row.offer.purpose === "course"
    ? "a required course pack"
    : row.offer.purpose === "gag"
      ? "a Gag-o-Gram pack"
      : "a pack";
}
function IncomingDialog({
  row,
  bus,
  send,
  state,
}: Pick<PackRoomProps, "bus" | "send" | "state"> & { row: IncomingPack }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => {
      el?.close();
    };
  }, []);
  function decide(accepted: boolean): void {
    if (
      !accepted &&
      row.offer.purpose === "course" &&
      row.offer.hash !== undefined &&
      row.offer.hash === state.courseRequirement?.hash
    )
      send({
        kind: "ready",
        ready: false,
        courseReceipt: { hash: row.offer.hash, accepted: false },
      });
    bus.answer(row.offer.token, accepted);
  }
  const progress = row.status === "receiving" ? row.progress : undefined;
  return (
    <dialog
      ref={ref}
      className="room-pack-dialog"
      aria-label="Pack offer"
      onCancel={(event) => {
        event.preventDefault();
        if (!progress) decide(false);
      }}
    >
      <h2>{row.offer.label}</h2>
      <p>
        <strong>{row.sender}</strong> sent you {recipientText(row)}.
      </p>
      {"url" in row.offer.source && (
        <small>Download from {new URL(row.offer.source.url).hostname}</small>
      )}
      {row.detail && <small role="status">{row.detail}</small>}
      {progress ? (
        <DownloadProgress progress={progress} />
      ) : (
        <div className="room-pack-options">
          <button
            type="button"
            onClick={() => {
              decide(false);
            }}
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => {
              decide(true);
            }}
          >
            Accept &amp; download
          </button>
        </div>
      )}
    </dialog>
  );
}

export function RoomPackControls(props: PackRoomProps) {
  const { state, self, bus, send } = props;
  const inbox = useSyncExternalStore(bus.subscribe, bus.current, bus.current);
  const first =
    inbox.find((row) => row.status === "receiving" && row.offer.purpose !== "gag") ??
    inbox.find((row) => row.status === "offered" && row.offer.purpose !== "gag");

  const required = state.courseRequirement;
  useCourseReceipt(inbox, required, send);
  useWithdrawUnavailableCourse(props);
  const allowed = roomPackSyncEnabled() && state.players.some((p) => p.id === self && !p.spectator);
  return (
    <>
      {allowed && first && (
        <IncomingDialog key={first.offer.token} row={first} state={state} bus={bus} send={send} />
      )}
      {required && <CoursePackStatus state={state} self={self} send={send} />}
      <TransferStatus inbox={inbox} />
    </>
  );
}

function useWithdrawUnavailableCourse({ state, self, send }: PackRoomProps): void {
  const hash = state.courseRequirement?.hash;
  const accepted = state.courseReceipts?.[self] === true;
  useEffect(() => {
    if (!hash || !accepted || state.phase !== "lobby") return;
    let active = true;
    const refresh = () => {
      void savedPacks().then(
        (rows) => {
          if (active && !rows.some((row) => row.hash === hash && packEnabled(row))) {
            active = false;
            send({ kind: "ready", ready: false, courseReceipt: { hash, accepted: false } });
          }
        },
        () => undefined,
      );
    };
    refresh();
    const release = watchPackLibrary(refresh);
    return () => {
      active = false;
      release();
    };
  }, [hash, accepted, send, state.phase]);
}

function useCourseReceipt(
  inbox: readonly IncomingPack[],
  required: RoomState["courseRequirement"],
  send: PackRoomProps["send"],
) {
  const seen = useRef(new Set<string>());
  useEffect(() => {
    if (!required) return;
    for (const row of inbox) {
      if (
        row.status !== "received" ||
        row.offer.purpose !== "course" ||
        row.offer.hash !== required.hash ||
        seen.current.has(row.offer.token)
      )
        continue;
      seen.current.add(row.offer.token);
      send({ kind: "ready", ready: false, courseReceipt: { hash: required.hash, accepted: true } });
    }
  }, [inbox, required, send]);
}

function CoursePackStatus({ state, self, send }: Pick<PackRoomProps, "state" | "self" | "send">) {
  const players = state.players.filter((p) => !p.spectator);
  const ready = players.filter((p) => state.courseReceipts?.[p.id]).length;
  return (
    <small className="room-pack-ready" title={state.courseRequirement?.title}>
      {coursePackReady(state)
        ? "Course ready"
        : `Waiting for course approval · ${ready.toString()}/${players.length.toString()}`}
      {state.hostId === self && (
        <button
          type="button"
          onClick={() => {
            send({ kind: "ready", ready: false, coursePack: null });
          }}
        >
          Remove
        </button>
      )}
    </small>
  );
}

function TransferStatus({ inbox }: { inbox: readonly IncomingPack[] }) {
  const row = inbox
    .filter((item) => item.status !== "offered" && item.offer.purpose !== "gag")
    .at(-1);
  if (!row) return null;
  const labels = {
    offered: "",
    receiving: "Downloading accepted pack…",
    received: "Pack saved on this device.",
    declined: "Pack declined.",
    failed: "Download failed.",
  };
  return (
    <small
      className={
        row.status === "failed" || row.status === "received" ? "room-pack-ready" : "visually-hidden"
      }
      role="status"
    >
      {row.detail ?? labels[row.status]}
    </small>
  );
}
