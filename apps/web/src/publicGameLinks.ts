/** Join links for reported public lobbies and the built-in queues, never private rooms. */
import { destinations, originSets, targetSets } from "./games";
import { publicDirectoryPath } from "./publicActivityWire";
import { parsePublicRoom, publicRoomCode, publicRoomPresets } from "./publicLobby";
import { roomAddress, roomPath } from "./roomRouting";

interface PublicGameLink {
  href: string;
  name: string;
  details: string;
  waiting: number;
}

function playerLabel(min: number, max: number): string {
  return (min === max ? max.toString() : `${min.toString()}–${max.toString()}`) + " players";
}

function courseLabel(path: string): string {
  const [origins, targets] = path.split("/");
  const from = originSets.find(({ id }) => id === origins)?.name;
  const to = (origins === "each" ? destinations : targetSets).find(
    ({ id }) => id === targets,
  )?.name;
  return [from, to?.replace(" (classic)", "")].filter(Boolean).join(" · ");
}

function reportedLink(base: string, path: string, waiting: number): PublicGameLink | undefined {
  if (!publicDirectoryPath(path) || waiting <= 0) return;
  const code = path.split("/").at(-1);
  if (!code) return;
  const href = base + path;
  const rules = parsePublicRoom(code);
  return {
    href,
    name: rules ? playerLabel(rules.min, rules.max) : code,
    details: rules && roomAddress(base, code) === href ? "Standard lobby" : courseLabel(path),
    waiting,
  };
}

export function publicGameLinks(
  base: string,
  active: ReadonlyArray<{ path: string; count: number }>,
): PublicGameLink[] {
  const occupied = new Map<string, PublicGameLink>();
  for (const { path, count } of active) {
    const link = reportedLink(base, path, count);
    if (link && !occupied.has(link.href)) occupied.set(link.href, link);
  }
  for (const rules of publicRoomPresets) {
    const code = publicRoomCode(rules);
    if (occupied.has(roomAddress(base, code))) continue;
    const href = roomPath(base, code.toLowerCase());
    occupied.set(href, {
      href,
      name: playerLabel(rules.min, rules.max),
      details: "Standard lobby",
      waiting: 0,
    });
  }
  return [...occupied.values()];
}
