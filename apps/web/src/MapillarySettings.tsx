/** Private photo lookup, named launch presets, and explicit offline saves. */
import { offlineOnly } from "./offlinePlay";
import { useEffect, useState } from "react";
import type { GeoPoint } from "@gopher/engine";
import { GoogleArrivalSettings } from "./GoogleArrivalSettings";
import { LaunchPrivacyChoices } from "./LaunchPrivacySettings";
import { readDeviceOrigin } from "./deviceOrigin";
import {
  hasDefaultMapillaryToken,
  lookupMapillary,
  panoramaApi,
  photoFavoritesChanged,
  photoPoint,
  setMapillaryLive,
  useMapillaryAccess,
  type ScenePhoto,
} from "./mapillaryPhotos";
import { SettingsWell } from "./SettingsWell";
import "./mapillaryPhotos.css";

function canEnableLiveMapillary(): boolean {
  return hasDefaultMapillaryToken && !offlineOnly();
}

function GoogleComparison(): React.JSX.Element | null {
  if (offlineOnly()) return null;
  return (
    <SettingsWell title="Compare with Google" icon="lab">
      <GoogleArrivalSettings />
    </SettingsWell>
  );
}

function Credit({ photo }: { photo: ScenePhoto }): React.JSX.Element {
  return (
    <>
      <a href={photo.sourceUrl} target="_blank" rel="noreferrer">
        {photo.attribution}
      </a>
      {" · "}
      <a href={photo.licenseUrl} target="_blank" rel="noreferrer">
        License
      </a>
    </>
  );
}
export function PhotoCredit({
  photo,
  distance,
  reportUrl,
}: {
  photo: ScenePhoto | undefined;
  distance?: number | undefined;
  reportUrl?: string | undefined;
}): React.JSX.Element | null {
  if (!photo) return null;
  const offset = distance === undefined ? "" : " · photo " + distance.toString() + " m away";
  if (reportUrl)
    return (
      <>
        <small className="mapillary-credit google-arrival-credit">
          <img
            alt="Google Maps"
            src={import.meta.env.BASE_URL + "street-view-lab/google-maps.svg"}
          />
          {photo.attribution}
          {offset}
        </small>
        <a className="google-arrival-report" href={reportUrl} target="_blank" rel="noreferrer">
          Report a problem with this image
        </a>
      </>
    );
  return (
    <small className="mapillary-credit">
      <Credit photo={photo} />
      {offset}
    </small>
  );
}

export function MapillarySettings({
  onLaunchFrom,
}: {
  onLaunchFrom?: ((photo: ScenePhoto) => void) | undefined;
}): React.JSX.Element {
  const access = useMapillaryAccess();
  const [featured, setFeatured] = useState<ScenePhoto[]>([]);
  const [favorites, setFavorites] = useState<ScenePhoto[]>([]);
  const [match, setMatch] = useState<ScenePhoto | null>(null);
  const [launchStatus, setLaunchStatus] = useState("");
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let current = true;
    void panoramaApi()
      .then(async (service) => {
        const [scenes, saved] = await Promise.all([
          service.readFeatured(),
          service.readFavorites().catch(() => []),
        ]);
        if (current) {
          setFeatured(scenes);
          setFavorites(saved);
        }
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [access.generation]);
  async function nearMe(): Promise<void> {
    setPending(true);
    setStatus("Getting your location…");
    setMatch(null);
    try {
      const { place, accuracyMeters } = await readDeviceOrigin();
      if (accuracyMeters > 100) {
        setStatus("Location is too imprecise to match a photo. Try outdoors.");
        return;
      }
      setStatus("Looking for a 360° photo…");
      const point = photoPoint(place.point);
      const photo = await lookupMapillary(point, AbortSignal.timeout(12000));
      if (!photo) {
        setStatus("No full 360° photo within 50 m. Bundled scenery stays available.");
        return;
      }
      const distance = Math.round((await panoramaApi()).separation(photo, point));
      setMatch(photo);
      setStatus("Photo taken " + distance.toString() + " m from this location reading.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not find a photo.");
    } finally {
      setPending(false);
    }
  }
  async function save(photo: ScenePhoto): Promise<void> {
    try {
      await (await panoramaApi()).saveFavorite(photo);
      photoFavoritesChanged();
      setStatus("Saved on this device for offline use.");
    } catch {
      setStatus("Could not save this panorama on this device.");
    }
  }
  async function remove(id: string): Promise<void> {
    try {
      await (await panoramaApi()).removeFavorite(id);
      photoFavoritesChanged();
      setStatus("Favorite removed.");
    } catch {
      setStatus("Could not remove this favorite.");
    }
  }
  return (
    <>
      <SettingsWell title="Launch locations" icon="pin">
        {onLaunchFrom && featured.length > 0 && (
          <div className="settings-photo-locations" aria-label="Featured launch locations">
            {featured.map((photo) => (
              <button
                key={photo.id}
                type="button"
                className="secondary"
                onClick={() => {
                  onLaunchFrom(photo);
                  setLaunchStatus("Launch location: " + photo.label);
                }}
              >
                {photo.label}
              </button>
            ))}
          </div>
        )}
        <SavedPhotos photos={favorites} onLaunchFrom={onLaunchFrom} onRemove={remove} />
        {launchStatus && <p role="status">{launchStatus}</p>}
        {!featured.length && !favorites.length && (
          <p className="settings-summary">No featured or saved locations on this device.</p>
        )}
      </SettingsWell>
      <SettingsWell title="Mapillary photos" icon="photo">
        <p className="settings-summary">
          Find 360° views near launch and landing points. Search coordinates go to Mapillary and are
          not affected by your public launch settings.
        </p>
        {access.enabled ? (
          <>
            <LaunchPrivacyChoices />
            <div className="controls">
              <button
                type="button"
                className="secondary"
                disabled={pending}
                onClick={() => void nearMe()}
              >
                Use my location
              </button>
              <button
                type="button"
                className="secondary"
                disabled={pending}
                onClick={() => {
                  setMapillaryLive(false);
                  setMatch(null);
                  setStatus("Live Mapillary lookup off.");
                }}
              >
                Turn off live lookup
              </button>
            </div>
          </>
        ) : canEnableLiveMapillary() ? (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setMapillaryLive(true);
              setStatus("Live Mapillary lookup on.");
            }}
          >
            Turn on live lookup
          </button>
        ) : (
          <small>
            Live lookup isn’t available right now. Featured and saved photos still work.
          </small>
        )}
        {status && <p role="status">{status}</p>}
        {match && (
          <p>
            <Credit photo={match} />{" "}
            <button type="button" className="secondary" onClick={() => void save(match)}>
              Save to favorites
            </button>
          </p>
        )}
      </SettingsWell>
      <GoogleComparison />
    </>
  );
}

function SavedPhotos({
  photos,
  onLaunchFrom,
  onRemove,
}: {
  photos: readonly ScenePhoto[];
  onLaunchFrom: ((photo: ScenePhoto) => void) | undefined;
  onRemove: (id: string) => Promise<void>;
}): React.JSX.Element | null {
  if (photos.length === 0) return null;
  return (
    <ul className="settings-saved-photos" aria-label="Saved offline panoramas">
      {photos.map((photo) => (
        <li key={photo.id}>
          <strong>
            {photo.latitude.toFixed(4)}, {photo.longitude.toFixed(4)}
          </strong>
          {" · "}
          <Credit photo={photo} />{" "}
          {onLaunchFrom && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                onLaunchFrom(photo);
              }}
            >
              Launch here
            </button>
          )}{" "}
          <button type="button" className="secondary" onClick={() => void onRemove(photo.id)}>
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
}

export function LandingPhoto({ point }: { point: GeoPoint }): React.JSX.Element | null {
  const { generation } = useMapillaryAccess();
  const [photo, setPhoto] = useState<ScenePhoto | null>(null);
  const [image, setImage] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const lifetime = new AbortController();
    let url = "";
    setPhoto(null);
    setImage("");
    setSaved(false);
    void gameLandingPhoto(point)
      .then(async (picked) => {
        if (lifetime.signal.aborted || !picked) return;
        const bytes = await (await panoramaApi()).photoBytes(picked, lifetime.signal);
        lifetime.signal.throwIfAborted();
        url = URL.createObjectURL(bytes);
        setImage(url);
        setPhoto(picked);
      })
      .catch(() => {});
    return () => {
      lifetime.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [point, generation]);
  if (!photo || !image) return null;
  return (
    <details className="photo-settings">
      <summary>Photo near your landing</summary>
      <img
        className="mapillary-landing-preview"
        src={image}
        alt="360° panorama photographed near the landing point"
      />
      <p>
        <Credit photo={photo} />{" "}
        <a href={photo.sourceUrl} target="_blank" rel="noreferrer">
          Explore 360°
        </a>
      </p>
      {!saved && photo.sourceUrl.startsWith("https://www.mapillary.com/") && (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            void panoramaApi()
              .then((service) => service.saveFavorite(photo))
              .then(() => {
                setSaved(true);
              })
              .catch(() => {});
          }}
        >
          Save to favorites
        </button>
      )}
      {saved && <p role="status">Saved for offline use.</p>}
    </details>
  );
}

import { gamePhoto } from "./mapillaryPhotos";
function gameLandingPhoto(point: GeoPoint) {
  return gamePhoto(photoPoint(point), true);
}
