/** The game recommendation points to a new room, not the lobby a player is in. */
import { gameShareUrl } from "./gameShareUrl";
import { LinkShare } from "./LinkShare";

export function GameShare({ base }: { base: string }): React.JSX.Element {
  return <LinkShare kind="game" url={gameShareUrl(base, window.location.origin)} />;
}
