/** Store bounded, verified route candidates and apply the direct-or-disjoint-pair rule. */
import { meshLimits } from "./wire";
type Seen = { hash: string; routes: string[][]; delivered: boolean; conflicted: boolean };
export type RouteDecision = Readonly<{
  status: "pending" | "accepted" | "duplicate" | "conflict" | "capacity";
  forward?: true;
}>;

export class RouteLedger {
  private events = new Map<string, Seen>();

  record(key: string, hash: string, relays: string[]): RouteDecision {
    let entry = this.events.get(key);
    if (!entry) {
      entry = { hash, routes: [], delivered: false, conflicted: false };
      this.events.set(key, entry);
    }
    if (entry.conflicted || entry.hash !== hash) {
      entry.conflicted = true;
      return { status: "conflict" };
    }
    return this.decide(entry, relays);
  }

  private decide(entry: Seen, relays: string[]): RouteDecision {
    const independent = relays.length === 0 || entry.routes.some((path) => disjoint(path, relays));
    const added = this.addPath(entry, relays);
    if (added.status === "capacity" && independent && !entry.delivered) {
      entry.routes.shift();
      entry.routes.push(relays);
      entry.delivered = true;
      return { status: "accepted", forward: true };
    }
    if (added.status !== "pending") return added;
    if (entry.delivered) return { status: "duplicate", forward: true };
    if (!independent) return added;
    entry.delivered = true;
    return { status: "accepted", forward: true };
  }

  private addPath(entry: Seen, relays: string[]): RouteDecision {
    // A strict superset cannot corroborate anything the shorter relay set cannot corroborate.
    const incoming = new Set(relays);
    if (entry.routes.some((path) => path.every((seat) => incoming.has(seat))))
      return { status: "duplicate" };
    entry.routes = entry.routes.filter((path) => !relays.every((seat) => path.includes(seat)));
    if (entry.routes.length >= meshLimits.proofsPerEvent) return { status: "capacity" };
    entry.routes.push(relays);
    return { status: "pending", forward: true };
  }
}

function disjoint(a: string[], b: string[]): boolean {
  return a.every((seat) => !b.includes(seat));
}
