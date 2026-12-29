/** Manage a bounded old-lobby connection while players separately choose and accept a move. */
import { newCode } from "./peer";
import { readRoute, roomAddress, roomQuery, type AppRoute } from "./roomRouting";
import { defaultGame } from "./games";
import { publicRoomId } from "./publicLobby";
import { migrationLifetimeMs } from "./roomMigrationWire";
import type { MigrationInvitation } from "./roomMigrationChannel";
import type { RoomConnection } from "./roomConnection";

type Navigate = (address: string, freshCode?: string, create?: boolean) => void;
type MigrationConnection = Pick<
  RoomConnection,
  "migration" | "parkForMigration" | "pageHidden" | "close"
>;

interface Session {
  room: MigrationConnection;
  unsubscribe: () => void;
  released?: boolean;
}

interface Proposal {
  session: Session;
  address: string;
  commit: () => void;
  code: string;
  count: number;
}

interface Incoming {
  session: Session;
  invitation: MigrationInvitation;
}

export interface MigrationView {
  proposal?: Proposal;
  incoming?: Incoming;
  flock?: MigrationInvitation;
}

export class LobbyMigrationCoordinator {
  private active: Session | undefined;
  private retained: Session | undefined;
  private releaseTimer: number | undefined;
  private incomingTimer: number | undefined;
  private flockTimer: number | undefined;
  private view: MigrationView = {};
  private seen = new Map<string, number>();
  private listeners = new Set<() => void>();

  current = (): MigrationView => this.view;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private update(view: MigrationView): void {
    this.view = view;
    for (const listener of this.listeners) listener();
  }

  register(room: MigrationConnection): () => void {
    const session: Session = {
      room,
      unsubscribe: room.migration.subscribe((invitation) => {
        this.received(session, invitation);
      }),
    };
    this.active = session;
    return () => {
      if (this.active === session) this.active = undefined;
      if (this.retained !== session) this.release(session, false);
    };
  }

  private release(session: Session, depart = true): void {
    if (session.released) return;
    session.released = true;
    session.unsubscribe();
    if (depart) session.room.pageHidden();
    session.room.close();
  }

  private releaseRetained(): void {
    if (this.releaseTimer !== undefined) window.clearTimeout(this.releaseTimer);
    this.releaseTimer = undefined;
    if (this.retained) this.release(this.retained);
    this.retained = undefined;
  }

  private retain(session: Session, ms: number): void {
    if (this.retained !== session) this.releaseRetained();
    if (this.releaseTimer !== undefined) window.clearTimeout(this.releaseTimer);
    this.retained = session;
    session.room.parkForMigration();
    this.releaseTimer = window.setTimeout(() => {
      this.releaseRetained();
      if (this.view.flock) {
        const token = this.view.flock.offer.token;
        this.flockTimer = window.setTimeout(() => {
          if (this.view.flock?.offer.token === token) this.update({});
        }, 8_000);
      }
    }, ms);
  }

  private source(): Session | undefined {
    const activeMembers = this.active?.room.migration.members();
    if (activeMembers && activeMembers.length > 1) return this.active;
    const retainedMembers = this.retained?.room.migration.members();
    return retainedMembers && retainedMembers.length > 1 ? this.retained : undefined;
  }

  navigate(address: string, commit: Navigate, create = false): void {
    let target: URL;
    try {
      target = new URL(address, location.href);
    } catch {
      return;
    }
    const base = import.meta.env.BASE_URL;
    if (target.origin !== location.origin || !target.pathname.startsWith(base)) {
      location.assign(address);
      return;
    }
    const route = readRoute(target, base, newCode);
    const source = this.source();
    if (!source) {
      this.active?.room.pageHidden();
      if (!this.view.flock) this.releaseRetained();
      commit(address, undefined, create);
      return;
    }
    if (route.screen !== "room") {
      this.intermediate(source, route);
      commit(address);
      return;
    }
    this.planRoom(source, route, address, commit, create);
  }

  private planRoom(
    source: Session,
    route: Extract<AppRoute, { screen: "room" }>,
    address: string,
    commit: Navigate,
    create: boolean,
  ): void {
    if (
      route.solo ||
      publicRoomId(route.code, route.game ?? defaultGame) === source.room.migration.sourceCode()
    ) {
      this.releaseRetained();
      if (route.solo) source.room.pageHidden();
      commit(address, route.code, create);
      return;
    }
    this.propose(source, route, address, commit, create);
  }

  private intermediate(source: Session, route: AppRoute): void {
    // Home and the public-room directory are intermediate stops, not destinations.
    if (route.screen === "home" || route.screen === "public") this.retain(source, 60_000);
    else {
      source.room.pageHidden();
      this.releaseRetained();
    }
  }

  private propose(
    source: Session,
    route: Extract<AppRoute, { screen: "room" }>,
    address: string,
    commit: Navigate,
    create: boolean,
  ): void {
    const base = import.meta.env.BASE_URL;
    const canonical = roomAddress(base, route.code, route.game) + roomQuery(route);
    const proposal = {
      session: source,
      address: canonical,
      code: route.code,
      count: source.room.migration.members().length - 1,
      commit: () => {
        commit(address, route.code, create);
      },
    };
    this.update({ proposal });
  }

  answerProposal(invite: boolean): void {
    const proposal = this.view.proposal;
    if (!proposal) return;
    const invitation = invite
      ? proposal.session.room.migration.invite(proposal.address)
      : undefined;
    if (invitation) {
      this.retain(proposal.session, migrationLifetimeMs);
      this.update({ flock: invitation });
      proposal.session.room.pageHidden();
    } else {
      proposal.session.room.pageHidden();
      this.releaseRetained();
      this.update({});
    }
    proposal.commit();
  }

  cancelProposal(): void {
    this.update({});
  }

  private updateKnown(session: Session, invitation: MigrationInvitation): boolean {
    if (this.view.flock?.offer.token === invitation.offer.token) {
      this.update({ flock: invitation });
      return true;
    }
    if (this.view.incoming?.invitation.offer.token === invitation.offer.token) {
      this.update({ incoming: { session, invitation } });
      return true;
    }
    return false;
  }

  private received(session: Session, invitation: MigrationInvitation): void {
    if (this.updateKnown(session, invitation)) return;
    if (session !== this.active || this.view.proposal || this.view.incoming || this.view.flock)
      return;
    const { token, from, expires } = invitation.offer;
    for (const [prior, until] of this.seen) if (until < Date.now()) this.seen.delete(prior);
    if (from === session.room.migration.localId || this.seen.has(token)) return;
    this.seen.set(token, expires);
    this.update({ incoming: { session, invitation } });
    this.incomingTimer = window.setTimeout(
      () => {
        if (this.view.incoming?.invitation.offer.token === invitation.offer.token) this.update({});
      },
      Math.max(0, invitation.offer.expires - Date.now()),
    );
  }

  answerInvitation(accept: boolean, commit: Navigate): void {
    const received = this.view.incoming;
    if (!received) return;
    if (this.incomingTimer !== undefined) window.clearTimeout(this.incomingTimer);
    const { session, invitation } = received;
    this.update({});
    if (!accept || !session.room.migration.accept(invitation.offer.token)) return;
    this.retain(session, Math.max(1000, invitation.offer.expires - Date.now()));
    this.update({
      flock: {
        ...invitation,
        accepted: [...new Set([...invitation.accepted, session.room.migration.localId])],
      },
    });
    session.room.pageHidden();
    commit(invitation.offer.address);
  }

  dispose(): void {
    this.releaseRetained();
    if (this.incomingTimer !== undefined) window.clearTimeout(this.incomingTimer);
    if (this.flockTimer !== undefined) window.clearTimeout(this.flockTimer);
  }

  dismissFlock(): void {
    this.update({});
  }
}
