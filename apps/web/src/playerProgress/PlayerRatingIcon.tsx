/** Small compass medal beside a player; no extra roster row or large label. */
import { establishedShots } from "./summarize";
import "./playerRatingIcon.css";

export function PlayerRatingIcon({
  rating,
  shots,
  starting = false,
}: {
  rating: number | null;
  shots: number;
  starting?: boolean;
}) {
  const provisional = shots < establishedShots;
  const title =
    rating === null
      ? "No skill rating yet"
      : (starting
          ? "Starting skill rating "
          : provisional
            ? "Provisional skill rating "
            : "Skill rating ") +
        String(rating) +
        " out of 1000";
  const finish =
    rating === null || provisional
      ? "pale"
      : rating >= 750
        ? "gold"
        : rating >= 500
          ? "jade"
          : "bronze";
  return (
    <span
      className="player-rating-icon"
      title={title}
      aria-label={title}
      role="img"
      data-finish={finish}
    >
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="7.6" stroke="currentColor" strokeWidth="1.35" />
        <path
          d="M10 4.8l1.6 3.6 3.6 1.6-3.6 1.6-1.6 3.6-1.6-3.6L4.8 10l3.6-1.6z"
          fill="currentColor"
        />
        <circle cx="10" cy="10" r="1.05" fill="#26352b" />
      </svg>
      <span aria-hidden="true">{rating ?? "—"}</span>
    </span>
  );
}
