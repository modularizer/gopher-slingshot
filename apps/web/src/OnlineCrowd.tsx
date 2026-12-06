/** Draw the online headcount from one rendered Jerry without a second WebGL scene. */
import type { CSSProperties } from "react";
import "./onlineCrowd.css";

const jerry = import.meta.env.BASE_URL + "guide/welcome.webp";

const positions = [
  [50],
  [30, 70, 14, 86],
  [41, 59, 24, 76, 9, 91, 50],
  [46, 54, 37, 63, 28, 72, 19, 81, 10, 90, 4, 96],
];

export function OnlineCrowd({ count }: { count: number }): React.JSX.Element {
  let remaining = Math.max(0, Math.floor(count));
  return (
    <div
      className="online-crowd"
      style={{ "--crowd-jerry": `url("${jerry}")` } as CSSProperties}
      aria-hidden="true"
    >
      {positions.map((positionsAtDepth, depth) => {
        const visible = positionsAtDepth.slice(0, remaining);
        remaining -= visible.length;
        return visible.map((left) => (
          <span
            key={`${String(depth)}-${String(left)}`}
            className="online-crowd-gopher"
            data-depth={depth}
            style={{ left: `${String(left)}%` }}
          />
        ));
      })}
      {remaining > 0 && <span className="online-crowd-extra">+{remaining.toLocaleString()}</span>}
    </div>
  );
}
