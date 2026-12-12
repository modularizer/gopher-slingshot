/** The actual first-turntable frame with editable owner plaques over the raster backdrop. */
import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { costumes, standardCostumes } from "./costumes";
import { gameStageAsset } from "./stageAssets";
import { compactWardrobeQuery, wrapStop } from "./turntableMotion";
import { compactPosterAspect, compactPosterFraming, wardrobeFraming } from "./turntableView";

// Exported from the five real seat anchors with the 360 × 230 mobile camera at rest.
const mobileAnchors = [
  [69, 89],
  [104, 93],
  [161, 68],
  [221, 94],
  [261, 89],
] as const;
const desktopAnchors = [
  [124, 175],
  [165, 184],
  [248, 190],
  [360, 193],
  [475, 190],
  [566, 184],
  [618, 175],
] as const;

function subscribe(change: () => void): () => void {
  const media = matchMedia(compactWardrobeQuery);
  media.addEventListener("change", change);
  return () => {
    media.removeEventListener("change", change);
  };
}
const small = (): boolean => matchMedia(compactWardrobeQuery).matches;
const server = (): boolean => false;

export function useCompactWardrobe(): boolean {
  return useSyncExternalStore(subscribe, small, server);
}

function displayName(value: string, limit: number): string {
  const chars = Array.from(value);
  return chars.length > limit ? chars.slice(0, limit - 1).join("") + "…" : value;
}

function usePosterAspect(compact: boolean) {
  const poster = useRef<SVGSVGElement>(null);
  const [aspect, setAspect] = useState(compactPosterAspect);
  useLayoutEffect(() => {
    const element = poster.current;
    if (!element || !compact) return;
    function update(): void {
      if (!element || !element.clientWidth || !element.clientHeight) return;
      setAspect(element.clientWidth / element.clientHeight);
    }
    const resize = new ResizeObserver(update);
    resize.observe(element);
    update();
    return () => {
      resize.disconnect();
    };
  }, [compact]);
  return { poster, aspect };
}

export function WardrobePoster({
  index,
  claims,
  onSettled,
}: {
  index: number;
  claims?: ReadonlyMap<string, string> | undefined;
  onSettled?: (() => void) | undefined;
}): React.JSX.Element | null {
  const compact = useCompactWardrobe();
  const { poster, aspect } = usePosterAspect(compact);
  const framing = compact ? compactPosterFraming(aspect) : wardrobeFraming(false);
  const anchors = compact ? mobileAnchors : desktopAnchors;
  const nameLimit = compact ? 12 : 15;
  const width = compact ? 360 : 820;
  const height = compact ? 230 : 450;
  const path = "wardrobe-posters/" + (compact ? "" : "desktop/");
  const costume = costumes[index];
  if (!costume) return null;
  if ("unlock" in costume) {
    return (
      <svg
        ref={poster}
        className="wardrobe-poster"
        viewBox={`0 0 ${String(width)} ${String(height)}`}
        aria-hidden="true"
      >
        <image
          href={gameStageAsset(costume.src)}
          x={(width - height) / 2}
          width={height}
          height={height}
          onLoad={onSettled}
          onError={onSettled}
        />
      </svg>
    );
  }
  return (
    <svg
      ref={poster}
      className="wardrobe-poster"
      style={{ "--wardrobe-framing": framing } as CSSProperties}
      viewBox={`0 0 ${width.toString()} ${height.toString()}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <image
        href={gameStageAsset(path + costume.id + ".webp")}
        width={width}
        height={height}
        onLoad={onSettled}
        onError={onSettled}
      />
      {anchors.map(([x, y], slot) => {
        const neighbor =
          standardCostumes[
            wrapStop(index + slot - Math.floor(anchors.length / 2), standardCostumes.length)
          ];
        const owner = neighbor && claims?.get(neighbor.id);
        if (!owner) return null;
        return (
          <g
            key={neighbor.id}
            data-claimed-costume={neighbor.id}
            transform={`translate(${x.toString()} ${y.toString()})`}
          >
            <rect
              x={compact ? -26 : -41}
              y={compact ? -5.5 : -9}
              width={compact ? 52 : 82}
              height={compact ? 11 : 18}
              rx={compact ? 4 : 6}
              fill="#132526"
              stroke="#ffd998"
            />
            <text
              x="0"
              y="0"
              fill="#fff2ca"
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={compact ? 7.2 : 11}
              fontWeight="700"
            >
              {displayName(owner, nameLimit)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
