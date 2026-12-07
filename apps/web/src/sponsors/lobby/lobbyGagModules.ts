/** Plan the approved optional lobby gag without fetching assets or constructing meshes. */
export const approvedLobbyGags = [
  "lobby-stampede",
  "lobby-pit-stop",
  "lobby-bad-lid",
  "lobby-whirlwind",
  "lobby-cloudburst",
] as const;
export type ApprovedLobbyGag = (typeof approvedLobbyGags)[number];

export function plannedLobbyGags(): readonly ApprovedLobbyGag[] {
  return approvedLobbyGags.slice(0, 2);
}

export function loadLobbyStampede() {
  return import("../optional/lobby-stampede/effect");
}

export function loadLobbyPitStop() {
  return import("../optional/lobby-pit-stop/effect");
}

export function loadLobbyBadLid() {
  return import("../optional/lobby-bad-lid/effect");
}
export function loadLobbyWhirlwind() {
  return import("../optional/lobby-whirlwind/effect");
}
export function loadLobbyCloudburst() {
  return import("../optional/lobby-cloudburst/effect");
}

const prepare = {
  "lobby-stampede": loadLobbyStampede,
  "lobby-pit-stop": loadLobbyPitStop,
  "lobby-bad-lid": loadLobbyBadLid,
  "lobby-whirlwind": loadLobbyWhirlwind,
  "lobby-cloudburst": loadLobbyCloudburst,
};

export async function prepareLobbyGag(id: ApprovedLobbyGag): Promise<void> {
  await prepare[id]();
}
