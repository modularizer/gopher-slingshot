/** Switch between an existing place, a one-shot location fix, and entered coordinates. */
import { featuredOrigin } from "./featuredOrigins";
import { ChoiceStrip } from "./ChoiceStrip";
import { lazy, Suspense, useState } from "react";
import { LaunchPrivacyChoices } from "./LaunchPrivacySettings";
import { readDeviceOrigin } from "./deviceOrigin";
import { resolvePrivateInstallArea } from "./telemetry/installArea";
import { notePrivateFailure } from "./telemetry/privateHistory";
import { coordinateOrigin, resolveCoordinateOrigin } from "./launchOrigins";
import type { Place } from "./locations";
import { PlaceOptions } from "./PlaceOptions";
import "./launchOrigin.css";

const OriginMap = lazy(async () => ({ default: (await import("./OriginMap")).OriginMap }));

interface Props {
  id: string;
  available: readonly Place[];
  onChange: (id: string) => void;
  sharing?: "room" | "shot" | undefined;
  compactSummary?: boolean;
  inlinePresets?: boolean;
  allowDeviceLocation?: boolean;
}

function coordinates(id: string): { lat: string; lon: string; height: string } {
  const point = resolveCoordinateOrigin(id)?.point;
  return {
    lat: point?.latitudeDeg.toString() ?? "",
    lon: point?.longitudeDeg.toString() ?? "",
    height: point?.heightMeters.toString() ?? "0",
  };
}

function VirtualOrigin({
  id,
  onApply,
}: {
  id: string;
  onApply: (id: string) => void;
}): React.JSX.Element {
  const [draft, setDraft] = useState(() => coordinates(id));
  const [mapOpen, setMapOpen] = useState(false);
  const [error, setError] = useState("");
  const lat = Number(draft.lat);
  const lon = Number(draft.lon);
  const pin =
    draft.lat.trim() && draft.lon.trim() && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
      ? { lat, lon }
      : undefined;
  function apply(): void {
    if (draft.lat.trim() === "" || draft.lon.trim() === "") {
      setError("Enter both latitude and longitude.");
      return;
    }
    const place = coordinateOrigin("virtual", {
      latitudeDeg: Number(draft.lat),
      longitudeDeg: Number(draft.lon),
      heightMeters: Number(draft.height),
    });
    if (!place) {
      setError("Use latitude −90 to 90, longitude −180 to 180, and height −500 to 10,000 m.");
      return;
    }
    setError("");
    onApply(place.id);
  }
  return (
    <div className="launch-origin-fields">
      <details
        className="launch-origin-map-panel"
        onToggle={(event) => {
          setMapOpen(event.currentTarget.open);
        }}
      >
        <summary>Pick a point on the map</summary>
        {mapOpen && (
          <Suspense fallback={<p role="status">Opening coordinate map…</p>}>
            <OriginMap
              pin={pin}
              choose={(point) => {
                setDraft({
                  ...draft,
                  lat: point.lat.toFixed(2),
                  lon: point.lon.toFixed(2),
                });
              }}
            />
          </Suspense>
        )}
      </details>
      <label>
        Latitude
        <input
          type="number"
          min={-90}
          max={90}
          step="any"
          value={draft.lat}
          onChange={(e) => {
            setDraft({ ...draft, lat: e.target.value });
          }}
        />
      </label>
      <label>
        Longitude
        <input
          type="number"
          min={-180}
          max={180}
          step="any"
          value={draft.lon}
          onChange={(e) => {
            setDraft({ ...draft, lon: e.target.value });
          }}
        />
      </label>
      <label>
        Height (m, optional)
        <input
          type="number"
          min={-500}
          max={10000}
          step="any"
          value={draft.height}
          onChange={(e) => {
            setDraft({ ...draft, height: e.target.value });
          }}
        />
      </label>
      <button type="button" className="secondary" onClick={apply}>
        Set virtual origin
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function OriginPresetSummary({
  name,
  compact,
}: {
  name: string;
  compact: boolean | undefined;
}): React.JSX.Element {
  const label = "Launch origin: " + name;
  return <summary aria-label={label}>{compact ? name : label}</summary>;
}

/** More presets than this are a grouped drop-down rather than a row of buttons. */
const maxPresetButtons = 12;

function presetName(id: string, measured: Place | undefined, available: readonly Place[]): string {
  return (
    featuredOrigin(id)?.name ??
    measured?.name ??
    available.find((place) => place.id === id)?.name ??
    "Choose a starting point"
  );
}

function OriginPresets({
  id,
  available,
  onChange,
  originName,
  inline,
  compact,
}: Pick<Props, "id" | "available" | "onChange"> & {
  originName: string;
  inline: boolean;
  compact: boolean | undefined;
}): React.JSX.Element {
  const presetLabel = inline ? "Launch origin" : "Preset locations";
  const chosen = available.some((place) => place.id === id);
  const options =
    available.length > maxPresetButtons ? (
      <label className="room-destination">
        <strong>{presetLabel}</strong>
        <select
          value={chosen ? id : ""}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        >
          <option value="" disabled>
            {inline ? originName : "Choose a starting point"}
          </option>
          <PlaceOptions places={available} />
        </select>
      </label>
    ) : (
      <ChoiceStrip
        label={presetLabel}
        value={id}
        options={available.map(({ id, name }) => ({ id, label: name }))}
        onChange={onChange}
      />
    );
  return inline ? (
    <>
      {options}
      {!chosen && available.length <= maxPresetButtons && <small>Current: {originName}</small>}
    </>
  ) : (
    <details className="launch-origin-presets">
      <OriginPresetSummary name={originName} compact={compact} />
      {options}
    </details>
  );
}

export function LaunchOriginPicker({
  id,
  available,
  onChange,
  sharing,
  compactSummary,
  allowDeviceLocation = true,
  inlinePresets = false,
}: Props): React.JSX.Element {
  const measured = resolveCoordinateOrigin(id);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  async function useDevice(): Promise<void> {
    setPending(true);
    setStatus("Getting a location fix…");
    try {
      const { place, accuracyMeters } = await readDeviceOrigin();
      const { latitudeDeg, longitudeDeg } = place.point;
      void resolvePrivateInstallArea(latitudeDeg, longitudeDeg, accuracyMeters).then((changed) => {
        if (changed && !document.hidden) notePrivateFailure("session.visible");
      });
      onChange(place.id);
      setEditing(false);
      setStatus(`Device estimates accuracy within ${accuracyMeters.toString()} m.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not get location.");
    } finally {
      setPending(false);
    }
  }
  function changeOrigin(origin: string): void {
    setEditing(false);
    setStatus("");
    onChange(origin);
  }
  const originName = presetName(id, measured, available);
  return (
    <div className="launch-origin-picker">
      <OriginPresets
        id={id}
        available={available}
        onChange={changeOrigin}
        originName={originName}
        inline={inlinePresets}
        compact={compactSummary}
      />
      {allowDeviceLocation && <LaunchPrivacyChoices />}
      <div className="controls">
        {allowDeviceLocation && (
          <button
            type="button"
            className="secondary"
            disabled={pending}
            onClick={() => void useDevice()}
          >
            Use current location
          </button>
        )}
        <button
          type="button"
          className="secondary"
          aria-expanded={editing}
          onClick={() => {
            setEditing((open) => !open);
          }}
        >
          Coordinates and map
        </button>
      </div>
      {sharing && (
        <small>
          {sharing === "room"
            ? "Room members can see the selected launch origin."
            : "Your selected location is shared with the room when you fire."}
        </small>
      )}
      {measured && (
        <small className="launch-origin-point">
          {measured.point.latitudeDeg.toFixed(5)}°, {measured.point.longitudeDeg.toFixed(5)}°
        </small>
      )}
      {editing && <VirtualOrigin key={id} id={id} onApply={changeOrigin} />}
      {status && <small role="status">{status}</small>}
    </div>
  );
}
