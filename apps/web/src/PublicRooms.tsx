/** Directory of public stranger lobbies; each is an ordinary addressable room URL. */
import { RoomNavigationLink } from "./roomNavigation";
import { publicRoomCode, publicRoomPresets } from "./publicLobby";
import { RoomBuilder } from "./RoomBuilder";
import { roomPath } from "./roomRouting";

function label(min: number, max: number): string {
  return min === max ? `${max.toString()} players` : `${min.toString()}–${max.toString()} players`;
}
/** Lists lobby sizes; the lobby starts when full, or when anyone starts it at the minimum. */
export function PublicRooms({ base }: { base: string }): React.JSX.Element {
  return (
    <main>
      <h1>Play with strangers</h1>
      <p className="muted">
        Pick a lobby size. It fills with whoever joins next, starts by itself when full, then moves
        everyone to a private room so the lobby opens again. Casual and unmoderated: your display
        name is visible to the other players and to the public MQTT broker. Never enter private
        information.
      </p>
      <div className="controls">
        {publicRoomPresets.map((rules) => (
          <RoomNavigationLink
            key={publicRoomCode(rules)}
            className="link-button secondary"
            href={roomPath(base, publicRoomCode(rules).toLowerCase())}
          >
            {label(rules.min, rules.max)}
          </RoomNavigationLink>
        ))}
      </div>
      <h2>Or build your own</h2>
      <RoomBuilder base={base} />
    </main>
  );
}
