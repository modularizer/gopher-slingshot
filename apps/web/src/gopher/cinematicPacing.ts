/** Redistribute screen time along a fixed flight path; never rewrite its source samples. */
interface FlightClockOptions {
  contact: number;
  movement: number;
  originalHold: number;
  total: number;
  apex: number;
  upperAir: number;
  altitude: (time: number) => number;
}

const steps = 144;

function smooth(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Keep the same landing and end times; give low climb and weather more of the flight budget. */
export function flightClock(options: FlightClockOptions) {
  const { contact, movement, originalHold, total, apex, upperAir, altitude } = options;
  const peak = altitude(apex);
  const hold = originalHold * (0.76 - 0.28 * smooth(upperAir * 0.48, upperAir, peak));
  // An extreme orbital track can physically spend almost all of its time above the
  // weather. Fast-forward that plateau further so its climb doesn't flash past.
  const cruiseScale = 1 / Math.max(1, peak / (upperAir * 3.3));
  const travel = movement + originalHold - hold;
  const pathStep = contact / steps;
  const knots = new Float64Array(steps + 1);
  const launchHeight = altitude(0);
  let accumulated = 0;
  for (let i = 1; i <= steps; i++) {
    const time = (i - 0.5) * pathStep;
    const height = altitude(time);
    const cruise = smooth(upperAir * 0.58, upperAir, height);
    const ascent = time < apex;
    const low = 1 - smooth(2, 17, height - launchHeight);
    const surfaceLead = 1 - smooth(0.12, 0.86, time);
    const weight = ascent ? 2.1 + 2.0 * low + 1.6 * surfaceLead : 1.12 + 0.63 * low;
    accumulated += weight * (1 - cruise) + cruise * (ascent ? 0.28 : 0.38) * cruiseScale;
    knots[i] = accumulated;
  }

  function movingAt(path: number): number {
    const bucket = Math.max(0, Math.min(steps, path / pathStep));
    const index = Math.min(Math.floor(bucket), steps - 1);
    const lower = knots[index] ?? 0;
    const upper = knots[index + 1] ?? accumulated;
    return ((lower + (upper - lower) * (bucket - index)) / accumulated) * travel;
  }

  const holdStart = movingAt(apex);
  const holdEnd = holdStart + hold;
  const landing = movement + originalHold;

  function pathAt(moving: number): number {
    const target = (moving / travel) * accumulated;
    let low = 0;
    let high = steps;
    while (high - low > 1) {
      const middle = (low + high) >>> 1;
      if ((knots[middle] ?? 0) <= target) low = middle;
      else high = middle;
    }
    const a = knots[low] ?? 0;
    const b = knots[high] ?? accumulated;
    return Math.max(0, Math.min(contact, (low + (target - a) / (b - a)) * pathStep));
  }

  return {
    playbackTime(path: number): number {
      if (path >= contact) return landing + Math.min(total - landing, path - contact);
      return movingAt(path) + (path > apex ? hold : 0);
    },
    frame(seconds: number) {
      if (seconds >= holdStart && seconds < holdEnd)
        return { time: apex, hold: (seconds - holdStart) / hold, hovering: true };
      const time =
        seconds >= landing
          ? contact + Math.min(total - landing, seconds - landing)
          : pathAt(seconds >= holdEnd ? seconds - hold : seconds);
      return { time, hold: 0, hovering: false };
    },
  };
}
