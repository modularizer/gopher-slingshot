/** React entry point: room-first URLs, and Animation Studio. */
import { ChallengeShareHost } from "./challenge/ChallengeShare";
import { ReplayExportHost } from "./replayExport/ReplayExportHost";
import { tabStorage } from "./tabStorage";
import { preserveFreshRoomIntent } from "./freshRoomIntent";
import { safeErrorClass } from "./diagnostics/diagnosticErrors";
import { AudioUi } from "./audio/AudioUi";
import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Multiplayer } from "./Multiplayer";
import { usesDeviceOrigin } from "./lobbyDevicePolicy";
import { PhoneControllerProvider } from "./PhoneControllerSession";
import { newCode } from "./peer";
import { urlCalibrationStep } from "./calibrationUrl";
import { formatSeed, seedParam } from "./courseSeed";
import { readRoute, roomAddress, type AppRoute } from "./roomRouting";
import { writeRoomRules } from "./roomRuleQuery";
import { DailyContext } from "./dailyContext";
import { offlineOnly, useOfflinePlay } from "./offlinePlay";
import { localRoomRoute } from "./offlineRoom";
import { SoloContext } from "./soloContext";
import { defaultGame, withDefaults, type Game } from "./games";
import { parsePublicRoom, publicRoomId } from "./publicLobby";
import { takeLaunch } from "./matchLaunch";
import { PublicRooms } from "./PublicRooms";
import { RoomBuilderPanel } from "./RoomBuilder";
import { guessRoom } from "./roomGuess";
import { GuideHost, GuidePage } from "./onboarding/GuideEntry";
import { useEntryWarmup } from "./useEntryWarmup";
import { RoomNavigation } from "./roomNavigation";
import { LobbyMigration, LobbyMigrationOverlay } from "./LobbyMigration";
import { LobbyMigrationCoordinator } from "./lobbyMigrationCoordinator";
import { PrivateHistoryInvite } from "./telemetry/PrivateHistoryInvite";
import { TelemetryObserver } from "./telemetry/TelemetryObserver";
import { installRuntimeFailureTelemetry } from "./telemetry/runtimeFailureTelemetry";
import { OnlinePresence } from "./GameOnlineCount";
import { RoomEntrance } from "./RoomEntrance";
import { DesktopCorners } from "./DesktopCorners";
import "./styles.css";
import { registerGameWorker } from "./gameWorker";
import { LaunchSceneProvider } from "./gopher/LaunchScenePicker";
import { CostumeProvider } from "./gopher/CostumePicker";
import { urlCostume } from "./gopher/costumeUrl";

const PhoneController = lazy(() => import("./PhoneController"));
const AnimationStudio = lazy(() => import("./animation/AnimationStudio"));
const ChallengePage = lazy(() => import("./challenge/ChallengePage"));
const RecapPage = lazy(() => import("./RecapPage"));
const TelemetryPage = lazy(async () => ({
  default: (await import("./telemetry/TelemetryPage")).TelemetryPage,
}));
const base = import.meta.env.BASE_URL;
// Clear legacy counters are available only to the local QA fixture.
const legacyTelemetryFixture =
  import.meta.env.DEV && import.meta.env.VITE_TEST_LEGACY_TELEMETRY === "1";
function identifyScreen(makeCode: () => string, explicitCreate: boolean): Screen {
  const initialURL = new URL(location.href);
  const parsed = readRoute(initialURL, base, makeCode);
  const route = preserveFreshRoomIntent(
    offlineOnly() ? localRoomRoute(parsed, makeCode) : parsed,
    explicitCreate,
    Date.now(),
    tabStorage,
  );
  const guess = route.screen === "invalid" ? guessRoom(initialURL, base) : undefined;
  const launch =
    route.screen === "room"
      ? (takeLaunch(tabStorage, route.code, Date.now()) ?? undefined)
      : undefined;
  const watchOnly =
    route.screen === "room" &&
    !route.fresh &&
    !route.solo &&
    initialURL.searchParams.get("watch") === "1";
  if (route.screen === "room") writeRoomAddress(route, watchOnly);
  return { route, guess, launch, watchOnly };
}

interface Screen {
  route: AppRoute;
  guess: ReturnType<typeof guessRoom> | undefined;
  launch: NonNullable<ReturnType<typeof takeLaunch>> | undefined;
  watchOnly: boolean;
}

function writeRoomAddress(route: Extract<AppRoute, { screen: "room" }>, watchOnly: boolean): void {
  const params = new URLSearchParams(watchOnly ? { watch: "1" } : {});
  if (route.solo) params.set("solo", "1");
  if (route.seed !== undefined) params.set(seedParam, formatSeed(route.seed));
  writeRoomRules(params, route.rules);
  const costume = urlCostume(location.search);
  if (costume) params.set("c", costume);
  const calibration = urlCalibrationStep(location.search);
  if (calibration) params.set("cal", calibration);
  const canonical =
    roomAddress(base, route.code, route.game) + (params.size ? "?" + params.toString() : "");
  if (location.pathname + location.search !== canonical || location.hash)
    history.replaceState(null, "", canonical);
}

const initialScreen = identifyScreen(newCode, false);

/**
 * What peers meet at. A public room's game is part of its identity; an ordinary room's is not, so
 * its code is used as written.
 */
function roomIdentity(code: string, game: Game | undefined): string {
  return parsePublicRoom(code) ? publicRoomId(code, withDefaults(game ?? defaultGame)) : code;
}

function StudioPage(): React.JSX.Element {
  return (
    <>
      <nav className="topbar">
        <strong>Gopher Slingshot</strong>
        <div className="screen-nav">
          <a href={base}>Rooms</a>
        </div>
      </nav>
      <Suspense
        fallback={
          <main>
            <p role="status">Opening Animation Studio…</p>
          </main>
        }
      >
        <AnimationStudio />
      </Suspense>
    </>
  );
}

/** Phone pairing needs signalling, so a solo room has none of it. */
function SessionProvider({
  solo,
  children,
}: {
  solo: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  return solo ? <>{children}</> : <PhoneControllerProvider>{children}</PhoneControllerProvider>;
}

function LinkedGameScreen(route: AppRoute): React.JSX.Element | undefined {
  if (route.screen === "challenge")
    return (
      <Suspense
        fallback={
          <main className="challenge-loading">
            <p role="status">Opening challenge…</p>
          </main>
        }
      >
        <ChallengePage challenge={route.challenge} base={base} />
      </Suspense>
    );
  if (route.screen === "recap")
    return (
      <Suspense
        fallback={
          <main>
            <p role="status">Scoring the recap…</p>
          </main>
        }
      >
        <RecapPage recap={route.recap} />
      </Suspense>
    );
  return undefined;
}

function AppScreen({ route, guess, launch, watchOnly }: Screen): React.JSX.Element {
  if (route.screen === "room")
    return (
      <SoloContext.Provider value={route.solo === true}>
        <DailyContext.Provider value={route.daily}>
          <SessionProvider solo={route.solo === true}>
            <Multiplayer
              key={route.code}
              home={base}
              code={roomIdentity(route.code, route.game)}
              game={route.game}
              rules={route.rules}
              launch={launch}
              watchOnly={watchOnly}
              seed={route.seed}
              solo={route.solo}
              fresh={route.fresh}
            />
          </SessionProvider>
        </DailyContext.Provider>
      </SoloContext.Provider>
    );
  if (route.screen === "controller")
    return (
      <Suspense
        fallback={
          <main>
            <p role="status">Opening phone controller…</p>
          </main>
        }
      >
        <PhoneController
          token={route.token}
          code={route.code}
          allowLocation={usesDeviceOrigin(route.originSet ?? "")}
        />
      </Suspense>
    );
  const linked = LinkedGameScreen(route);
  if (linked) return linked;
  if (route.screen === "home") return <RoomEntrance base={base} />;
  if (route.screen === "studio") return <StudioPage />;
  if (route.screen === "guide") return <GuidePage home={base} />;
  if (route.screen === "invalid")
    return (
      <main>
        <h1>That room link isn’t valid</h1>
        <p className="muted">
          Room codes are 1–40 letters, digits or hyphens, starting with a letter or number.{" "}
          {guess
            ? "We filled in the settings we could read from the link; check them and create the room."
            : "Set up a room here instead."}
        </p>
        <RoomBuilderPanel base={base} guess={guess} />
      </main>
    );
  return <PublicRooms base={base} />;
}
function canUseRatingGrid(route: AppRoute): boolean {
  if (route.screen === "room") return route.solo !== true;
  return route.screen === "home" || route.screen === "public";
}

function useConnectivity(route: AppRoute): {
  broadcast: boolean;
  ratings: boolean;
  telemetry: boolean;
  history: boolean;
} {
  const { offline } = useOfflinePlay();
  if (offline) return { broadcast: false, ratings: false, telemetry: false, history: false };
  const entry = route.screen === "home" || route.screen === "room";
  const telemetryScreen = entry || route.screen === "guide" || route.screen === "controller";
  return {
    broadcast: entry,
    ratings: canUseRatingGrid(route),
    telemetry:
      legacyTelemetryFixture && telemetryScreen && !(route.screen === "room" && route.solo),
    history: entry,
  };
}

/** The room chooser and lobby share one document so warmed assets stay in memory. */
function App(): React.JSX.Element {
  const [screen, setScreen] = useState(initialScreen);
  const [migration] = useState(() => new LobbyMigrationCoordinator());
  const current = screen.route.screen;
  const connectivity = useConnectivity(screen.route);
  const gameEntry = current === "home" || current === "room";
  useEntryWarmup(current);
  useEffect(() => {
    function releaseMigration(event: PageTransitionEvent): void {
      if (!event.persisted) migration.dispose();
    }
    window.addEventListener("pagehide", releaseMigration);
    return () => {
      window.removeEventListener("pagehide", releaseMigration);
    };
  }, [migration]);
  useEffect(() => {
    if (import.meta.env.PROD) registerGameWorker(base);
  }, []);
  useEffect(() => {
    function restore(): void {
      setScreen(identifyScreen(newCode, false));
    }
    window.addEventListener("popstate", restore);
    return () => {
      window.removeEventListener("popstate", restore);
    };
  }, []);

  function commitNavigation(address: string, freshCode?: string, create = false): void {
    history.pushState(null, "", address);
    setScreen(identifyScreen(freshCode ? () => freshCode : newCode, create));
  }
  function navigate(address: string, create = false): void {
    migration.navigate(address, commitNavigation, create);
  }
  return (
    <LobbyMigration.Provider value={migration}>
      <RoomNavigation.Provider value={navigate}>
        {gameEntry && <AudioUi />}
        <ReplayExportHost />
        <ChallengeShareHost />
        {connectivity.history && <PrivateHistoryInvite />}
        <TelemetryObserver enabled={connectivity.telemetry} privateEnabled={connectivity.history} />
        {current !== "controller" && <DesktopCorners home={base} />}
        <GuideHost autoOpen={gameEntry}>
          <OnlinePresence
            enabled={connectivity.broadcast}
            ratingEnabled={connectivity.ratings}
            waitForRoom={current === "room"}
          >
            {current === "telemetry" ? (
              <Suspense
                fallback={
                  <main>
                    <p role="status">Opening telemetry…</p>
                  </main>
                }
              >
                <TelemetryPage />
              </Suspense>
            ) : (
              <AppScreen {...screen} />
            )}
          </OnlinePresence>
        </GuideHost>
        <LobbyMigrationOverlay coordinator={migration} navigate={commitNavigation} />
      </RoomNavigation.Provider>
    </LobbyMigration.Provider>
  );
}

const stopListeningForFailures = installRuntimeFailureTelemetry();
import.meta.hot?.dispose(stopListeningForFailures);
const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");
createRoot(root, {
  onUncaughtError(error: unknown) {
    // The boot screen accepts only fixed categories, never error messages or URLs.
    const kind = safeErrorClass(error);
    root.dataset.crashDetail =
      kind === "QuotaExceededError"
        ? "storage-full"
        : kind === "SecurityError" || kind === "NotAllowedError"
          ? "access-blocked"
          : kind === "Unknown error"
            ? "runtime"
            : "code";
    if (typeof globalThis.reportError === "function") globalThis.reportError(error);
    else console.error(error);
  },
}).render(
  <CostumeProvider>
    <LaunchSceneProvider>
      <App />
    </LaunchSceneProvider>
  </CostumeProvider>,
);
