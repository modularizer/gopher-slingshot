/** On the last round, default to the whole course as soon as the scores are known. */
import type { RoomReviewProps } from "../RoomResults";
import { gameChallengeFor } from "./gameChallengeCourse";
import { challengeForReview } from "./shotChallenge";

export function reviewChallengeLinks(props: RoomReviewProps) {
  const { state, me, readMatchShots } = props;
  const shot = challengeForReview(props);
  if (state.round + 1 !== state.rounds || !me || !readMatchShots) return { challenge: shot };
  const game = gameChallengeFor(state, me.id, readMatchShots());
  return game ? { challenge: game, finalShot: shot } : { challenge: shot };
}
