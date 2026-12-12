/** Shared physical beats for the attendant, hand crank, and the three cone landings. */
const unit = (t: number): number => Math.min(1, Math.max(0, t));
const ease = (t: number): number => {
  const f = unit(t);
  return f * f * (3 - 2 * f);
};

export const freePointsEnd = 3.94;
export const coneDepartures = [1.12, 1.55, 1.98] as const;
export const coneFinish = 0.65;

export function attendantFrame(time: number) {
  const reach = ease((time - 0.13) / 0.26) * (1 - ease((time - 0.93) / 0.22));
  const crank = Math.PI * 2 * ease((time - 0.38) / 0.58);
  const last = coneDepartures[2] + coneFinish;
  const cheer = ease((time - last - 0.1) / 0.24) * (1 - 0.56 * ease((time - last - 0.55) / 0.55));
  const counting = coneDepartures.reduce(
    (total, start) => total + Math.max(0, 1 - Math.abs(time - start - coneFinish) / 0.21),
    0,
  );
  return { reach, crank, cheer, counting };
}

export function coneFrame(time: number, departure: number, endX: number) {
  const elapsed = time - departure;
  const flight = unit(elapsed / 0.47);
  const bounce = unit((elapsed - 0.47) / 0.18);
  const height = 0.02 + 0.42 * (1 - flight) + 0.48 * Math.sin(flight * Math.PI);
  return {
    visible: elapsed >= 0,
    x: 0.08 + (endX - 0.08) * flight,
    y: height + 0.117 * Math.sin(bounce * Math.PI),
    z: 0.4 + 0.06 * flight,
    rotation: -1.31 * (1 - flight) + 0.28 * Math.sin(bounce * Math.PI * 1.8) * (1 - bounce),
    landed: time >= departure + coneFinish,
  };
}
