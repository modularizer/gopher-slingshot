/** Sharing starts from the owner's Packs page, never from a separate lobby shortcut. */
import { useContext, useState } from "react";
import type { RoomState } from "../room";
import PackLibrary from "./PackLibrary";
import { RoomPackUi } from "./RoomPackControls";
import { OfferDialog } from "./RoomPackOfferDialog";
import { roomPackSyncEnabled } from "./syncPreference";

export default function ProfilePacks({ state }: { state: RoomState }) {
  const room = useContext(RoomPackUi);
  const [share, setShare] = useState(false);
  const available =
    room &&
    state.phase === "lobby" &&
    state.players.some((p) => p.id !== room.self && !p.spectator && p.supportsGagConsent);
  const actions = available && (
    <button
      type="button"
      aria-label="Share a creator pack"
      onClick={() => {
        setShare(true);
      }}
    >
      Share with room
    </button>
  );
  return (
    <>
      <PackLibrary actions={actions} />
      {share && room && roomPackSyncEnabled() && (
        <OfferDialog
          {...room}
          state={state}
          close={() => {
            setShare(false);
          }}
        />
      )}
      {share && !roomPackSyncEnabled() && (
        <p role="status">Turn on pack offers to share with this room.</p>
      )}
    </>
  );
}
