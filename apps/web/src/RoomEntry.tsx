/** Guest name, share code and spectator intent for peer-to-peer rooms. */
import { roomCodeLength } from "./peer";
interface Props {
  name: string;
  code: string;
  watchOnly: boolean;
  onName: (name: string) => void;
  onCode: (code: string) => void;
  onWatch: (spectator: boolean) => void;
  onConnect: (host: boolean) => void;
}
export function RoomEntry(props: Props): React.JSX.Element {
  return (
    <section className="panel">
      <h2>Play with friends</h2>
      <p className="muted">
        Casual peer-to-peer play through RTChat. Room names and peer metadata can be visible to the
        public MQTT broker. Never enter private information.
      </p>
      <label>
        Your display name
        <input
          maxLength={40}
          value={props.name}
          onChange={(event) => {
            props.onName(event.target.value);
          }}
          placeholder="Defaults to your character"
        />
      </label>
      <label>
        Room code
        <input
          value={props.code}
          maxLength={9}
          onChange={(event) => {
            props.onCode(event.target.value.toUpperCase());
          }}
          placeholder={`${String(roomCodeLength)}-character code`}
        />
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={props.watchOnly}
          onChange={(event) => {
            props.onWatch(event.target.checked);
          }}
        />{" "}
        Join as spectator
      </label>
      <div className="controls">
        <button
          onClick={() => {
            props.onConnect(true);
          }}
        >
          Create room
        </button>
        <button
          className="secondary"
          onClick={() => {
            props.onConnect(false);
          }}
        >
          Join room
        </button>
      </div>
    </section>
  );
}
