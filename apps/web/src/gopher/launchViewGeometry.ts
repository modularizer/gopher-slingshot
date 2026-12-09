/** Device screen inclination and orthogonal cameras for a window onto the launcher. */
const halfTurn = Math.PI / 2;
const radians = Math.PI / 180;

/** Camera elevation in radians: zero for an upright screen, π/2 for a flat screen. */
export function launchViewElevation(beta: number | null, gamma: number | null): number | undefined {
  if (beta === null || !Number.isFinite(beta) || (gamma !== null && !Number.isFinite(gamma)))
    return undefined;
  // The vertical component of the screen normal after the intrinsic X and Y
  // rotations. Neither compass heading nor rotation around the screen normal matters.
  const vertical = Math.abs(Math.cos(beta * radians) * Math.cos((gamma ?? 0) * radians));
  return Math.asin(Math.min(1, vertical));
}

/** Keep the viewport upright while still showing sideways phone lean. */
export function launchViewRoll(beta: number, gamma: number, screenAngle: number): number {
  const x = -Math.cos(beta * radians) * Math.sin(gamma * radians);
  const y = Math.sin(beta * radians);
  const screen = screenAngle * radians;
  const inclination = Math.hypot(x, y);
  // Gravity's projection vanishes at the flat endpoint: return to the stable overhead composition.
  const weight = Math.min(1, Math.max(0, (inclination - 0.06) / 0.32));
  const sideways = x * Math.cos(screen) - y * Math.sin(screen);
  const vertical = x * Math.sin(screen) + y * Math.cos(screen);
  // Crossing flat reverses gravity's screen-Y sign. That is pitch, not a real roll
  // of the viewport. Using the other gravity pole here used to turn north into
  // south on screen when the player pointed the top edge down to dig.
  return weight * Math.atan2(sideways, Math.abs(vertical));
}

export function launchViewBasis(elevation: number, other = false) {
  // Straight behind the launcher, which points toward -z: its axis draws as one vertical line up
  // the screen, and both tines are visible. A flat phone looks straight down, forward is up.
  const x = 0;
  const z = 1;
  const angle = other ? halfTurn - elevation : elevation;
  const sign = other ? -1 : 1;
  const h = Math.cos(angle) * sign;
  const v = Math.sin(angle);
  return {
    eye: [x * h, v, z * h] as const,
    // Use the derivative in elevation as screen-up. This remains well-defined
    // at the zenith and is exactly world-up with an upright phone.
    up: [-x * v * sign, Math.cos(angle), -z * v * sign] as const,
  };
}

export const launchViewLabel = (angle: number): string =>
  angle < 0.08
    ? "Side"
    : angle > halfTurn - 0.08
      ? "Top"
      : `${Math.round(angle / radians).toString()}°`;
