/** The only action that commits a loaded shot. */
export function ShotFireButton({
  digging,
  planning,
  power,
  onFire,
  distance,
  compact = false,
  needsLoad = !digging,
}: {
  digging: boolean;
  planning: boolean;
  power: number;
  onFire: (value: number) => void;
  /** Formatted launch distance shown inside the button. */
  distance?: string | undefined;
  needsLoad?: boolean;
  compact?: boolean;
}): React.JSX.Element | null {
  if (needsLoad && power <= 0) return null;
  return (
    <button
      type="button"
      disabled={planning}
      className={compact ? "vacation-launch" : undefined}
      onClick={() => {
        onFire(power);
      }}
    >
      {planning ? (
        "Planning flight…"
      ) : compact ? (
        <span>Launch</span>
      ) : (
        <>
          {digging ? "Dig" : "Launch"}
          {distance && <span className="fire-distance">{distance}</span>}
        </>
      )}
    </button>
  );
}
