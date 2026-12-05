/** Room compass rules (heading and map, each allowed or not) and what a player may then show. */
export interface CompassRules {
  /** The launch-heading compass. */
  heading: boolean;
  /** The flat-map direction compass. */
  map: boolean;
}

/** Heading compass only: the map compass is a room option the host turns on. */
export const defaultCompassRules: CompassRules = { heading: true, map: false };

/**
 * Compass rules as an address segment: `nc` none, `hc` heading, `hmc` heading and map. `mc` allows
 * the same compasses as `hmc` but starts players on the map compass alone; the heading compass is
 * never unavailable where the map compass is.
 */
export const compassCodes = ["nc", "mc", "hc", "hmc"] as const;
export type CompassCode = (typeof compassCodes)[number];
export const defaultCompassCode: CompassCode = "hc";

export function isCompassCode(value: unknown): value is CompassCode {
  return compassCodes.some((code) => code === value);
}

/** Rules with the invariant applied: wherever the map compass is allowed, so is the heading one. */
export function normalizeRules(rules: CompassRules): CompassRules {
  return rules.map && !rules.heading ? { heading: true, map: true } : rules;
}

export function compassCodeOf(rules: CompassRules): CompassCode {
  const { heading, map } = normalizeRules(rules);
  if (map) return "hmc";
  return heading ? "hc" : "nc";
}

export function compassRulesOf(code: CompassCode): CompassRules {
  return { heading: code !== "nc", map: code === "mc" || code === "hmc" };
}

/** What a player sees until they choose: `mc` starts on the map compass, the rest as before. */
export function startingMode(code: CompassCode | undefined): CompassMode {
  return code === "mc" ? "map" : defaultCompassMode;
}

export function isCompassRules(value: unknown): value is CompassRules {
  return (
    typeof value === "object" &&
    value !== null &&
    "heading" in value &&
    typeof value.heading === "boolean" &&
    "map" in value &&
    typeof value.map === "boolean"
  );
}

/** What the ground compass shows: nothing, the launch heading, the flat-map direction, or both. */
export const compassModes = [
  { id: "none", label: "None" },
  { id: "heading", label: "Heading" },
  { id: "map", label: "Map" },
  { id: "both", label: "Both" },
] as const;

export type CompassMode = (typeof compassModes)[number]["id"];
export const defaultCompassMode: CompassMode = "both";

export function isCompassMode(value: unknown): value is CompassMode {
  return compassModes.some(({ id }) => id === value);
}

/** The modes the room's rules leave open to a player. */
export function allowedCompassModes(rules: CompassRules): readonly CompassMode[] {
  const open: CompassMode[] = ["none"];
  if (rules.heading) open.push("heading");
  if (rules.map) open.push("map");
  if (rules.heading && rules.map) open.push("both");
  return open;
}

/** A player's preference, held to what the room allows: a forbidden needle is simply not drawn. */
export function effectiveCompassMode(rules: CompassRules, preferred: CompassMode): CompassMode {
  const heading = rules.heading && (preferred === "heading" || preferred === "both");
  const map = rules.map && (preferred === "map" || preferred === "both");
  if (heading && map) return "both";
  if (heading) return "heading";
  return map ? "map" : "none";
}
