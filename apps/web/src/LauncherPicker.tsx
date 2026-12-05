/** Shared slingshot picker with an offline SVG preview and explicit imperial range tiers. */
import { launchers } from "./locations";

interface Props {
  value: string;
  onChange: (launcherId: string) => void;
}

export function LauncherPicker({ value, onChange }: Props): React.JSX.Element {
  const selected = launchers.find((launcher) => launcher.id === value) ?? launchers[0];
  return (
    <div className="launcher-picker">
      <label>
        Slingshot
        <select
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        >
          {launchers.map((launcher) => (
            <option key={launcher.id} value={launcher.id}>
              {launcher.name} · {launcher.rangeLabel}
            </option>
          ))}
        </select>
      </label>
      <figure className="launcher-picker-art">
        <img
          src={import.meta.env.BASE_URL + selected.asset}
          alt={selected.name + " slingshot illustration"}
          width="100"
          height="100"
          decoding="async"
        />
        <figcaption>
          {selected.name} · {selected.rangeLabel} tier
        </figcaption>
      </figure>
    </div>
  );
}
