/** Limited hedges for missing inventory pages; receipts cancel retries without rebroadcasting data. */
type Attempt = { peers: string[]; nextAt: number };
const maxRepairPages = 128;

export interface RepairOffer {
  readonly seat: string;
  readonly rttMs: number;
}

export type RepairChoice =
  | { readonly status: "request"; readonly seat: string }
  | { readonly status: "waiting" | "no-peer" | "exhausted" | "full" };

export class MeshRepairWindow {
  private readonly active = new Map<string, Attempt>();

  /** The caller should offer only authenticated neighbors that advertise the missing page. */
  request(page: string, offers: readonly RepairOffer[], now: number): RepairChoice {
    if (!/^[a-zA-Z0-9_:-]{1,128}$/u.test(page) || !Number.isFinite(now))
      throw new TypeError("Invalid repair page or time");
    const prior = this.active.get(page);
    const status = this.barrier(prior, now);
    if (status) return status;
    const available = best(offers, prior?.peers ?? []);
    if (!available) return { status: "no-peer" };
    this.active.set(page, {
      peers: [...(prior?.peers ?? []), available.seat],
      nextAt: now + Math.min(1500, Math.max(150, 2 * available.rttMs)),
    });
    return { status: "request", seat: available.seat };
  }

  private barrier(prior: Attempt | undefined, now: number): RepairChoice | undefined {
    if (!prior && this.active.size >= maxRepairPages) return { status: "full" };
    if (prior && now < prior.nextAt) return { status: "waiting" };
    if (prior && prior.peers.length >= 2) return { status: "exhausted" };
    return undefined;
  }

  /** A verified receipt ends this page's repair. The caller must stop scheduling completed pages. */
  received(page: string): void {
    this.active.delete(page);
  }

  /** Start a fresh inventory/repair window; old score data does not get re-broadcast. */
  reset(): void {
    this.active.clear();
  }
}

function best(offers: readonly RepairOffer[], tried: readonly string[]): RepairOffer | undefined {
  return offers
    .filter(
      (offer) => !tried.includes(offer.seat) && Number.isFinite(offer.rttMs) && offer.rttMs >= 0,
    )
    .sort((a, b) => a.rttMs - b.rttMs || a.seat.localeCompare(b.seat))[0];
}
