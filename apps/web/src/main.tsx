/** React entry point: room-first URLs, and Animation Studio. */
import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Multiplayer } from "./Multiplayer";
import { usesDeviceOrigin } from "./lobbyDevicePolicy";
import { PhoneControllerProvider } from "./PhoneControllerSession";
import { newCode } from "./peer";
import { setRoomStartingMode } from "./CompassToggle";
import { startingMode } from "./compassPolicy";
import { urlCalibrationStep } from "./calibrationUrl";
import { formatSeed, seedParam } from "./courseSeed";
import { readRoute, roomAddress, type AppRoute } from "./roomRouting";
import { DailyContext } from "./dailyContext";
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
import { RoomEntrance } from "./RoomEntrance";
import { HomeButton } from "./HomeButton";
import { DesktopCorners } from "./DesktopCorners";
import "./styles.css";
import { LaunchSceneProvider } from "./gopher/LaunchScenePicker";
import { CostumeProvider } from "./gopher/CostumePicker";
import { urlCostume } from "./gopher/costumeUrl";

const PhoneController = lazy(() => import("./PhoneController"));
const AnimationStudio = lazy(() => import("./animation/AnimationStudio"));
const RecapPage = lazy(() => import("./RecapPage"));
const base = import.meta.env.BASE_URL;
function identifyScreen(): Screen {
  const initialURL = new URL(location.href);
  const route = readRoute(initialURL, base, newCode);
  const guess = route.screen === "invalid" ? guessRoom(initialURL, base) : undefined;
  const launch =
    route.screen === "room"
      ? (takeLaunch(sessionStorage, route.code, Date.now()) ?? undefined)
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
  setRoomStartingMode(startingMode(route.game?.compass));
  const params = new URLSearchParams(watchOnly ? { watch: "1" } : {});
  if (route.solo) params.set("solo", "1");
  if (route.seed !== undefined) params.set(seedParam, formatSeed(route.seed));
  const costume = urlCostume(location.search);
  if (costume) params.set("c", costume);
  const calibration = urlCalibrationStep(location.search);
  if (calibration) params.set("cal", calibration);
  const canonical =
    roomAddress(base, route.code, route.game) + (params.size ? "?" + params.toString() : "");
  if (location.pathname + location.search !== canonical || location.hash)
    history.replaceState(null, "", canonical);
}

const initialScreen = identifyScreen();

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

function AppScreen({ route, guess, launch, watchOnly }: Screen): React.JSX.Element {
  if (route.screen === "room")
    return (
      <SoloContext.Provider value={route.solo === true}>
        <DailyContext.Provider value={route.daily}>
          <SessionProvider solo={route.solo === true}>
            <HomeButton home={base} />
            <Multiplayer
              key={route.code}
              code={roomIdentity(route.code, route.game)}
              game={route.game}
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
/**
 * A new build replaces the cached files this page was loaded from, so an already-open page
 * must reload onto the new build instead of requesting assets that no longer exist.
 */
function App(): React.JSX.Element {
  const [screen, setScreen] = useState(initialScreen);
  const current = screen.route.screen;
  const gameEntry = current === "home" || current === "room";
  useEntryWarmup(gameEntry);
  useEffect(() => {
    function restore(): void {
      setScreen(identifyScreen());
    }
    window.addEventListener("popstate", restore);
    return () => {
      window.removeEventListener("popstate", restore);
    };
  }, []);

  function navigate(address: string): void {
    history.pushState(null, "", address);
    setScreen(identifyScreen());
  }
  return (
    <RoomNavigation.Provider value={navigate}>
      {current !== "controller" && <DesktopCorners home={base} />}
      <GuideHost autoOpen={gameEntry}>
        <AppScreen {...screen} />
      </GuideHost>
    </RoomNavigation.Provider>
  );
}

function keepBuildFresh(registration: ServiceWorkerRegistration): void {
  const checkForUpdate = (): void => {
    void registration.update().catch((error: unknown) => {
      console.warn("Update check failed", error);
    });
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForUpdate();
  });
  window.addEventListener("online", checkForUpdate);
}
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  const hadController = navigator.serviceWorker.controller !== null;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    // The first install also claims the page; only a replacement of a running build reloads.
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });
  const registerOfflineCache = (): void => {
    void navigator.serviceWorker
      .register(base + "sw.js", { updateViaCache: "none" })
      .then(keepBuildFresh)
      .catch((error: unknown) => {
        console.warn("Offline cache unavailable", error);
      });
  };
  if (hadController) registerOfflineCache();
  else {
    window.addEventListener(
      "load",
      () => {
        // The first install queues the complete offline cache. Let the interactive lobby and
        // its selected poster ask for their own files before that background download begins.
        window.setTimeout(registerOfflineCache, 2_000);
      },
      { once: true },
    );
  }
}
const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");
createRoot(root).render(
  <CostumeProvider>
    <LaunchSceneProvider>
      <App />
    </LaunchSceneProvider>
  </CostumeProvider>,
);
