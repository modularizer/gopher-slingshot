/**
 * A picture of the round's destination, shown instead of its name and place so that working out
 * where it is becomes part of the game. It prefers a panorama of the spot (bundled, saved, or a
 * live lookup when enabled), then an aerial view, and says so plainly when it has neither.
 */
import { useEffect, useState } from "react";
import type { Place } from "./locations";
import { gamePhoto, photoPoint, stagePhotoBytes, type ScenePhoto } from "./mapillaryPhotos";
import { useOfflinePlay } from "./offlinePlay";
import { satelliteTileUrl, visibleTiles, type VisibleTile } from "./slippyMap";

const aerialZoom = 16;
/** Tiles are fetched for a box larger than the view is ever drawn, and centred in it. */
const viewWidth = 512;
const viewHeight = 342;
/** A panorama is shown about a quarter of the way round at a time; the buttons turn the view. */
const panSteps = 8;

type View =
  | { kind: "loading" }
  | { kind: "pano"; url: string; photo: ScenePhoto }
  | { kind: "aerial"; tiles: VisibleTile[] }
  | { kind: "none" };

/** Find the best picture of a place; each step falls back to the next, never to an error. */
function useDestinationView(target: Place): View {
  const [view, setView] = useState<View>({ kind: "loading" });
  useEffect(() => {
    const made: string[] = [];
    const live = { current: true };
    setView({ kind: "loading" });
    const point = photoPoint(target.point);
    void (async () => {
      const photo = await gamePhoto(point, false, 350);
      const blob = photo ? await stagePhotoBytes(photo).catch(() => undefined) : undefined;
      if (!live.current) return;
      if (photo && blob) {
        const url = URL.createObjectURL(blob);
        made.push(url);
        setView({ kind: "pano", url, photo });
        return;
      }
      setView({
        kind: "aerial",
        tiles: visibleTiles(target.point, aerialZoom, viewWidth, viewHeight),
      });
    })();
    return () => {
      live.current = false;
      made.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, [target]);
  return view;
}

function Panorama({ url, photo }: { url: string; photo: ScenePhoto }): React.JSX.Element {
  const [step, setStep] = useState(0);
  const turn = (by: number): void => {
    setStep((value) => (value + by + panSteps) % panSteps);
  };
  return (
    <>
      <div
        className="dest-view-pano"
        role="img"
        aria-label="Panorama of the destination. Where in the world is it?"
        style={{
          backgroundImage: `url("${url}")`,
          backgroundPositionX: `${((step / (panSteps - 1)) * 100).toString()}%`,
        }}
      />
      <button
        type="button"
        aria-label="Look left"
        className="dest-view-left"
        onClick={() => {
          turn(-1);
        }}
      >
        ‹
      </button>
      <button
        type="button"
        aria-label="Look right"
        className="dest-view-right"
        onClick={() => {
          turn(1);
        }}
      >
        ›
      </button>
      <small className="dest-view-credit">{photo.attribution}</small>
    </>
  );
}

function Aerial({
  tiles,
  onFailed,
}: {
  tiles: VisibleTile[];
  onFailed: () => void;
}): React.JSX.Element {
  const [failed, setFailed] = useState(0);
  useEffect(() => {
    if (failed >= tiles.length) onFailed();
  }, [failed, tiles.length, onFailed]);
  return (
    <div
      className="dest-view-aerial"
      role="img"
      aria-label="Aerial view of the destination. Where in the world is it?"
    >
      <div className="dest-view-mosaic">
        {tiles.map(({ x, y, left, top }) => (
          <img
            key={`${x.toString()},${y.toString()}`}
            src={satelliteTileUrl(aerialZoom, x, y)}
            alt=""
            referrerPolicy="no-referrer"
            style={{ left, top }}
            onError={() => {
              setFailed((count) => count + 1);
            }}
          />
        ))}
      </div>
      <small className="dest-view-credit">Aerial view, Esri</small>
    </div>
  );
}

export function DestinationView({ target }: { target: Place }): React.JSX.Element {
  const { offline } = useOfflinePlay();
  const found = useDestinationView(target);
  const [aerialFailed, setAerialFailed] = useState(false);
  useEffect(() => {
    setAerialFailed(false);
  }, [target]);
  const view: View =
    found.kind === "aerial" && (aerialFailed || offline) ? { kind: "none" } : found;
  return (
    <div className="dest-view" data-kind={view.kind}>
      {view.kind === "loading" && <p role="status">Finding a view of the destination…</p>}
      {view.kind === "pano" && <Panorama url={view.url} photo={view.photo} />}
      {view.kind === "aerial" && (
        <Aerial
          tiles={view.tiles}
          onFailed={() => {
            setAerialFailed(true);
          }}
        />
      )}
      {view.kind === "none" && (
        <p role="status">
          No picture is available offline, so here it is: <strong>{target.name}</strong>
          {target.locale ? `, ${target.locale}` : ""}
        </p>
      )}
    </div>
  );
}
