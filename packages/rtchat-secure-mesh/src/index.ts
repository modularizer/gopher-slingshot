/** Entry point for the portable, dependency-free signed RTChat mesh add-on. */
export { generateMeshIdentity, type MeshIdentity } from "./identity";
export {
  SecureMesh,
  type Authored,
  type MeshDecision,
  type MeshConfig,
  type MeshAcceptance,
  type VerifiedRoute,
} from "./secureMesh";
export {
  attachRtchatMesh,
  type RtchatClient,
  type RtchatMeshOptions,
  type RtchatMeshPort,
} from "./rtchatPort";
export { meshLimits } from "./wire";
export { fourWayNeighbors, intactFourWayRoute, type MeshNeighbors } from "./layout";
export { type MeshBackpressure, type MeshSendBudget } from "./pacing";
export { MeshRepairWindow, type RepairOffer, type RepairChoice } from "./repair";
export { ScoreRound, type ScoreRoundOptions, type ScoreRoundStatus } from "./scoreRound";
export { attachDirectedRtchatSignaling, type DirectedRtchatClient } from "./directedSignaling";
export { voiceTree } from "./voiceTree";
export { RtchatVoiceMesh } from "./voiceMesh";
export { type VoiceMeshOptions } from "./voiceConfig";
export { BrowserVoiceOutput, VoiceOpusEncoder, captureVoice } from "./browserVoice";
export {
  emptyLeaderboardSummary,
  leaderboardRank,
  leaderboardRootSpan,
  leaderboardWinner,
  mergeLeaderboardSummaries,
  summarizeShard,
  validLeaderboardSummary,
  type LeaderboardConfig,
  type LeaderboardEntry,
  type LeaderboardRank,
  type LeaderboardResult,
  type LeaderboardSummary,
} from "./globalLeaderboard";
export {
  attachLeaderboardRtchat,
  leaderboardPeerLimit,
  type LeaderboardRtchat,
  type LeaderboardRtchatOptions,
  type LeaderboardTreePlacement,
} from "./leaderboardRtchat";
export {
  certifiedLeaderboardWinner,
  signLeaderboardReceipt,
  type LeaderboardReceipt,
  type LeaderboardFinalityPolicy,
} from "./leaderboardFinality";
export {
  leaderboardRelayRole,
  leaderboardViewerRole,
  type LeaderboardRelayRole,
} from "./leaderboardTopology";
