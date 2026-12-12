/** A short, optional game survey. Radios work with taps and arrow keys. */
import { useId } from "react";
import {
  ratingAreas,
  ratingCommentLength,
  scoreOptions,
  type RatingAnswers,
  type RatingArea,
  type RatingScore,
} from "./ratingReport";

function RatingRow({
  area,
  label,
  selected,
  choose,
}: {
  area: RatingArea;
  label: string;
  selected: RatingScore;
  choose: (score: RatingScore) => void;
}): React.JSX.Element {
  const id = useId();
  return (
    <fieldset className="feedback-rating-row">
      <legend>
        {label}
        {area === "bugs" && (
          <small className="feedback-rating-direction">1 = no bugs · 5 = very buggy</small>
        )}
      </legend>
      <div className="feedback-rating-options">
        {scoreOptions.map((score) => (
          <label key={score}>
            <input
              type="radio"
              name={id + area}
              aria-label={score === 0 ? `Skip ${label}` : `${label}: ${score.toString()} out of 5`}
              checked={selected === score}
              onChange={() => {
                choose(score);
              }}
            />
            <span>{score === 0 ? "Skip" : score}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function FeedbackRatings({
  ratings,
  comments,
  change,
}: {
  ratings: RatingAnswers;
  comments: string;
  change: (ratings: RatingAnswers, comments: string) => void;
}): React.JSX.Element {
  return (
    <>
      <p>Rate what you’ve tried. 5 is best except for bugginess.</p>
      <div className="feedback-ratings">
        {ratingAreas.map(([key, label]) => (
          <RatingRow
            key={key}
            area={key}
            label={label}
            selected={ratings[key] ?? 0}
            choose={(score) => {
              change({ ...ratings, [key]: score }, comments);
            }}
          />
        ))}
      </div>
      <label>
        Comments (optional)
        <textarea
          rows={3}
          maxLength={ratingCommentLength}
          placeholder="What worked? What could be better?"
          value={comments}
          onChange={(event) => {
            change(ratings, event.currentTarget.value);
          }}
        />
      </label>
    </>
  );
}
