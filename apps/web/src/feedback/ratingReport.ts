/** Fixed survey labels and scores for the existing private report format. */
import { descriptionLength } from "./feedbackReceiver";

export const ratingAreas = [
  ["art", "Artwork"],
  ["game", "Gameplay"],
  ["text", "Text chat"],
  ["voice", "Voice chat"],
  ["performance", "App performance"],
  ["bugs", "Bugginess"],
] as const;

export const scoreOptions = [1, 2, 3, 4, 5, 0] as const;
export type RatingArea = (typeof ratingAreas)[number][0];
export type RatingScore = (typeof scoreOptions)[number];
export type RatingAnswers = Partial<Record<RatingArea, RatingScore>>;

// Leave ample space for the fixed rating lines within the existing wire limit.
export const ratingCommentLength = descriptionLength - 400;

export function ratingReportText(ratings: RatingAnswers, comment: string): string {
  const lines = ratingAreas.flatMap(([key, label]) => {
    const score = ratings[key];
    return score ? [`${label}: ${score.toString()}/5`] : [];
  });
  const detail = comment.trim().slice(0, ratingCommentLength);
  return [lines.join("\n"), detail].filter(Boolean).join("\n\n");
}
