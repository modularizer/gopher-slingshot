/** The spotlighted character lives in the address as `c=<costume id>` so reloads and links keep it. */
import { costumes } from "./costumes";

const param = "c";

export function urlCostume(search: string = location.search): string | undefined {
  const id = new URLSearchParams(search).get(param);
  return costumes.find((costume) => costume.id === id)?.id;
}

/** Return `search` with the character parameter set, leaving every other parameter intact. */
export function withCostume(search: string, id: string): string {
  const params = new URLSearchParams(search);
  params.set(param, id);
  return "?" + params.toString();
}

export function writeUrlCostume(id: string): void {
  const search = withCostume(location.search, id);
  if (search !== location.search)
    history.replaceState(null, "", location.pathname + search + location.hash);
}
