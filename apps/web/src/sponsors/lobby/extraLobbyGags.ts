/** Deferred casting and attachment for the three additional physical lobby props. */
import type { GopherModel } from "../../gopher/gopherModel";
import type { LobbyCast } from "./idleLobbyCameos";
import { loadLobbyBadLid, loadLobbyCloudburst, loadLobbyWhirlwind } from "./lobbyGagModules";

export type ExtraLobbyGag = "lobby-bad-lid" | "lobby-whirlwind" | "lobby-cloudburst";
export type LobbyPerformance = {
  seconds: number;
  draw(seconds: number): void;
  dispose(): void;
};
type Attach = (cast: LobbyCast, star: GopherModel) => LobbyPerformance | undefined;

export function nextExtraLobbyGag(
  cast: LobbyCast,
  seen: ReadonlySet<ExtraLobbyGag>,
): ExtraLobbyGag | undefined {
  if (cast.pilot && !seen.has("lobby-bad-lid")) return "lobby-bad-lid";
  if (cast.actors.length >= 4 && !seen.has("lobby-whirlwind")) return "lobby-whirlwind";
  if (cast.actors.length >= 4 && cast.pilot && cast.pitActor && !seen.has("lobby-cloudburst"))
    return "lobby-cloudburst";
  return undefined;
}
export async function loadExtraLobbyGag(id: ExtraLobbyGag): Promise<Attach> {
  if (id === "lobby-bad-lid") {
    const { lobbyBadLid, badLidSeconds } = await loadLobbyBadLid();
    return (cast) =>
      cast.pilot ? { ...lobbyBadLid(cast.pilot), seconds: badLidSeconds } : undefined;
  }
  if (id === "lobby-whirlwind") {
    const { lobbyTornadoAct, tornadoSeconds } = await loadLobbyWhirlwind();
    return (cast, star) =>
      cast.stage.parent
        ? { ...lobbyTornadoAct(star, cast.stage, cast.stage.parent), seconds: tornadoSeconds }
        : undefined;
  }
  const { mountLiveCloudburst } = await loadLobbyCloudburst();
  return mountLiveCloudburst;
}
