/** One dialog for scores in the lobby and standings. The owner's private pages never mount for peers. */
import {
  lazy,
  Suspense,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { playProfileCue, useProfileAudio } from "../audio/profileAudio";
import type { RoomState } from "../room";
import { WardrobeRoomCharacter } from "../gopher/CostumePicker";
import { SoloContext } from "../soloContext";
import type { ChooseSpecial } from "./BadgeShelf";
import { LeagueHeading } from "./LeagueHeading";
import type { LocalLeague } from "./leagueHistory";
import { progressTabs, type Page } from "./progressPages";
import { RoomProfiles } from "./profileScore";
import "./roomProfile.css";

const LeagueDetails = lazy(async () => ({
  default: (await import("./LeaguePanel")).LeagueDetails,
}));
const PeerProfile = lazy(() => import("./PeerProfile"));
const AdventureProgress = lazy(async () => ({
  default: (await import("./AdventureProgress")).AdventureProgress,
}));

function ProfileHeading({
  id,
  name,
  section,
  league,
  localId,
  onBack,
  onClose,
}: {
  id: string;
  name: string;
  section?: string | undefined;
  league: LocalLeague | undefined;
  localId?: string | undefined;
  onBack: () => void;
  onClose: () => void;
}) {
  return (
    <header>
      {league ? (
        <LeagueHeading league={league} localId={localId} id={id} onBack={onBack} />
      ) : (
        <h3 className="profile-heading" id={id}>
          {name}
          {section && (
            <small>
              <span aria-hidden="true"> / </span>
              {section}
            </small>
          )}
        </h3>
      )}
      <button
        className="secondary"
        type="button"
        autoFocus
        aria-label={league ? "Close league" : "Close profile"}
        onClick={onClose}
      >
        ×
      </button>
    </header>
  );
}

function ProfileContent({
  player,
  page,
  setPage,
  localId,
  solo,
  chooseSpecial,
  league,
  onLeagueOpen,
  state,
}: {
  player: RoomState["players"][number] | undefined;
  page: Page;
  setPage: (page: Page) => void;
  localId?: string | undefined;
  solo: boolean;
  chooseSpecial?: ChooseSpecial | undefined;
  league: LocalLeague | undefined;
  onLeagueOpen: (next: LocalLeague, from: HTMLButtonElement) => void;
  state: RoomState;
}) {
  if (!player) return null;
  return (
    <Suspense fallback={<p role="status">Opening profile…</p>}>
      {player.id === localId ? (
        <WardrobeRoomCharacter.Provider value={player.costumeId}>
          <AdventureProgress
            page={page}
            setPage={setPage}
            solo={solo}
            room={state}
            chooseSpecial={chooseSpecial}
            localId={localId}
            leagueOpen={!!league}
            onLeagueOpen={onLeagueOpen}
          />
          {league && <LeagueDetails league={league} localId={localId} />}
        </WardrobeRoomCharacter.Provider>
      ) : (
        <PeerProfile code={state.code} player={player} phase={state.phase} />
      )}
    </Suspense>
  );
}

function profileSection(own: boolean, page: Page): string | undefined {
  return own && page !== "trail" ? progressTabs.find(([id]) => id === page)?.[1] : undefined;
}

function syncProfileDialog(element: HTMLDialogElement | null, open: boolean): void {
  if (!element || element.open === open) return;
  if (open) element.showModal();
  else element.close();
}

export function RoomProfileProvider({
  state,
  localId,
  chooseSpecial,
  children,
}: {
  state: RoomState;
  localId?: string | undefined;
  chooseSpecial?: ChooseSpecial | undefined;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const label = useId();
  const solo = useContext(SoloContext);
  const [selected, setSelected] = useState<string>();
  const [league, setLeague] = useState<LocalLeague>();
  const [page, setPage] = useState<Page>("trail");
  const leagueTrigger = useRef<HTMLButtonElement>(null);
  const roster = useMemo(
    () => new Map(state.players.map((player) => [player.id, player])),
    [state.players],
  );
  const value = useMemo(
    () => ({
      localId,
      canOpen: (id: string) => roster.has(id),
      open: (id: string, from: HTMLButtonElement) => {
        if (!roster.has(id)) return;
        trigger.current = from;
        setSelected(id);
      },
    }),
    [localId, roster],
  );
  const player = selected ? roster.get(selected) : undefined;
  const own = player !== undefined && player.id === localId;
  const viewable = state.phase !== "aim";
  useProfileAudio(!!player, state.phase);
  useLayoutEffect(() => {
    const element = dialog.current;
    syncProfileDialog(element, !!player && viewable);
  }, [player, viewable]);
  useLayoutEffect(() => {
    if (!league && leagueTrigger.current) {
      leagueTrigger.current.focus({ preventScroll: true });
      leagueTrigger.current = null;
    }
  }, [league]);
  return (
    <RoomProfiles.Provider value={value}>
      {children}
      <dialog
        className="settings-dialog"
        data-journey="true"
        data-league-detail={league ? "true" : undefined}
        data-room-profile={own ? "own" : "peer"}
        aria-labelledby={label}
        ref={dialog}
        onClose={(event) => {
          if (event.currentTarget !== event.target) return;
          leagueTrigger.current = null;
          setLeague(undefined);
          setPage("trail");
          setSelected(undefined);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.currentTarget === event.target) dialog.current?.close();
        }}
      >
        <ProfileHeading
          id={label}
          name={own ? "My Gopher" : (player?.name ?? "")}
          section={profileSection(own, page)}
          league={league}
          localId={localId}
          onBack={() => {
            playProfileCue("tab");
            setLeague(undefined);
          }}
          onClose={() => {
            dialog.current?.close();
          }}
        />
        <ProfileContent
          player={player}
          page={page}
          setPage={setPage}
          localId={localId}
          solo={solo}
          chooseSpecial={chooseSpecial}
          league={league}
          state={state}
          onLeagueOpen={(next, from) => {
            playProfileCue("tab");
            leagueTrigger.current = from;
            setLeague(next);
            dialog.current?.scrollTo(0, 0);
          }}
        />
      </dialog>
    </RoomProfiles.Provider>
  );
}
