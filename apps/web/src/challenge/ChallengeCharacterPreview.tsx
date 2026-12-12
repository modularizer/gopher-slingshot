/** Show the chosen challenge character using the game's rig and authored wave. */
import { useCallback } from "react";
import { loadGopher } from "../gopher/gopherModel";
import RewardPreview from "../gopher/RewardPreview";
import { replayStageAsset } from "../gopher/stageAssets";

export default function ChallengeCharacterPreview({ costume }: { costume: string }) {
  // Do not replace unavailable outfits with Classic: the preview is this exact player.
  const loadModel = useCallback(() => loadGopher(costume, replayStageAsset), [costume]);
  return <RewardPreview costume={costume} accent={0xa9df7d} challenge loadModel={loadModel} />;
}
