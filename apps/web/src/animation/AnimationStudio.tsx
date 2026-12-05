/** A score-free film set. Only the shared character, scenery, and animation renderer are used. */
import { lazy, Suspense, useState } from "react";
import { launchers } from "../locations";
import { costumes } from "../gopher/costumes";
import { TurntableButton } from "../gopher/TurntableButton";
import {
  cinematicCameraAngles,
  type CinematicAngle,
  type CinematicImpact,
  type CinematicRoute,
} from "../gopher/cinematicFlight";
import { defaultLaunchScene, launchScene, launchScenes } from "../gopher/launchScenes";
import type { LaunchPresentation } from "../gopher/launchPresentation";
import type { WildTerrain } from "../gopher/wildLandingTerrain";
import { StudioStage, type StudioAvailability } from "./StudioStage";
import "./studio.css";

const FlightOverview = lazy(() => import("./FlightOverview"));
const rescueSets = [
  ["ocean", "Ocean rescue"],
  ["forest", "Forest ranger rescue"],
  ["dry", "Desert medic rescue"],
  ["open", "Farm rescue"],
  ["mountain", "Mountain rescue"],
  ["snow", "Ski patrol rescue"],
] as const satisfies ReadonlyArray<readonly [WildTerrain, string]>;

function selectedAngle(value: string): CinematicAngle {
  return cinematicCameraAngles.find((angle) => angle === value) ?? "Auto";
}

interface TransportProps {
  canLaunch: boolean;
  playing: boolean;
  paused: boolean;
  finished: boolean;
  canExplore: boolean;
  onLaunch: () => void;
  onPause: () => void;
  onAim: () => void;
  onExplore: () => void;
}

function StudioTransport(props: TransportProps): React.JSX.Element {
  return (
    <div className="studio-transport">
      <button disabled={!props.canLaunch} onClick={props.onLaunch}>
        {props.playing ? "Replay" : "Launch gopher"}
      </button>
      <button
        className="secondary"
        disabled={!props.playing || props.finished}
        onClick={props.onPause}
      >
        {props.paused ? "Resume" : "Pause"}
      </button>
      <button className="secondary" disabled={!props.playing} onClick={props.onAim}>
        Back to set
      </button>
      {props.canExplore && (
        <button className="studio-explore" onClick={props.onExplore}>
          Explore flight in 3D
        </button>
      )}
    </div>
  );
}

export default function AnimationStudio(): React.JSX.Element {
  const [scenery, setScenery] = useState(defaultLaunchScene);
  const [costume, setCostume] = useState("classic");
  const [launcher, setLauncher] = useState("neighborhood");
  const [elevation, setElevation] = useState(48);
  const [power, setPower] = useState(62);
  const [angle, setAngle] = useState<CinematicAngle>("Auto");
  const [impact, setImpact] = useState<CinematicImpact | WildTerrain>("ground");
  const [rate, setRate] = useState(1);
  const [status, setStatus] = useState<StudioAvailability>("loading");
  const [shot, setShot] = useState<LaunchPresentation>();
  const [paused, setPaused] = useState(false);
  const [finished, setFinished] = useState(false);
  const [route, setRoute] = useState<CinematicRoute>();
  const [exploring, setExploring] = useState(false);

  function backToSet(): void {
    setExploring(false);
    setRoute(undefined);
    setShot(undefined);
    setPaused(false);
    setFinished(false);
  }

  function launch(): void {
    setExploring(false);
    setRoute(undefined);
    setPaused(false);
    setFinished(false);
    const rescue = rescueSets.find(([id]) => id === impact);
    setShot({
      launcher,
      scenery,
      power: power / 100,
      elevation,
      mode: elevation < 0 ? "tunnel" : "flight",
      cinematic: { impact: impact === "building" ? "building" : "ground", angle: "Auto" },
      ...(rescue ? { arrivalTerrain: rescue[0], rescuePreview: true } : {}),
    });
  }

  const canLaunch = status === "ready";
  const showOverview = exploring && route !== undefined && shot !== undefined;
  const canExplore = finished && route !== undefined;
  return (
    <main className="animation-studio">
      <header className="studio-heading">
        <p className="studio-kicker">Gopher Slingshot / Creative mode</p>
        <h1>Animation Studio</h1>
        <p className="muted">
          Cast a gopher, pick a set, and direct the replay. No rounds, coordinates, or scores.
        </p>
      </header>
      <div className="studio-layout">
        <section className="studio-preview" aria-label="Replay preview">
          {showOverview && (
            <Suspense fallback={<p role="status">Building the flight model…</p>}>
              <FlightOverview
                route={route}
                scenery={shot.scenery ?? scenery}
                launcher={shot.launcher}
                onClose={() => {
                  setExploring(false);
                }}
              />
            </Suspense>
          )}
          <div hidden={showOverview}>
            <StudioStage
              key={`${scenery}:${costume}:${launcher}`}
              input={{
                launcher,
                scenery,
                costume,
                elevation,
                power: power / 100,
                holding: power > 0,
                presentation: shot,
                reducedMotion: false,
              }}
              angle={angle}
              speed={paused ? 0 : rate}
              status={status}
              onStatus={setStatus}
              onPower={setPower}
              onFlightRoute={setRoute}
              onFinish={() => {
                setFinished(true);
              }}
            />
            <StudioTransport
              canLaunch={canLaunch}
              playing={shot !== undefined}
              paused={paused}
              finished={finished}
              canExplore={canExplore}
              onLaunch={() => {
                launch();
              }}
              onPause={() => {
                setPaused(!paused);
              }}
              onAim={backToSet}
              onExplore={() => {
                setExploring(true);
              }}
            />
            <p className="studio-footnote muted">
              Drag the gopher or pouch to load, then press Launch gopher. Drag empty space to orbit
              the set. The directed camera takes over in flight.
            </p>
          </div>
        </section>
        <section className="studio-controls" aria-label="Set and camera controls">
          <div className="studio-card">
            <h2>Set and cast</h2>
            <label>
              Scene
              <select
                id="studio-scene"
                value={scenery}
                onChange={(e) => {
                  backToSet();
                  setScenery(launchScene(e.target.value));
                }}
              >
                {launchScenes.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <TurntableButton
              value={costume}
              onChoose={(id) => {
                backToSet();
                setCostume(id);
              }}
            />
            <label>
              Costume
              <select
                id="studio-costume"
                value={costume}
                onChange={(e) => {
                  backToSet();
                  setCostume(e.target.value);
                }}
              >
                {costumes.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Slingshot
              <select
                id="studio-launcher"
                value={launcher}
                onChange={(e) => {
                  backToSet();
                  setLauncher(e.target.value);
                }}
              >
                {launchers.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="studio-card">
            <h2>Shot direction</h2>
            <div className="studio-presets" aria-label="Aim presets">
              {[
                [0, "Level"],
                [62, "High"],
                [-42, "Dig"],
              ].map(([value, title]) => (
                <button
                  key={title}
                  type="button"
                  className="secondary"
                  onClick={() => {
                    backToSet();
                    setElevation(Number(value));
                  }}
                >
                  {title}
                </button>
              ))}
            </div>
            <label>
              Elevation <output>{elevation}°</output>
              <input
                type="range"
                min={-85}
                max={85}
                value={elevation}
                onChange={(e) => {
                  backToSet();
                  setElevation(e.target.valueAsNumber);
                }}
              />
            </label>
            <label>
              Pull power <output>{power}%</output>
              <input
                type="range"
                min={5}
                max={100}
                value={power}
                onChange={(e) => {
                  backToSet();
                  setPower(e.target.valueAsNumber);
                }}
              />
            </label>
            <label>
              Camera
              <select
                id="studio-angle"
                disabled={elevation < 0}
                value={angle}
                onChange={(e) => {
                  setAngle(selectedAngle(e.target.value));
                }}
              >
                {cinematicCameraAngles.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              Landing
              <select
                id="studio-impact"
                value={impact}
                onChange={(e) => {
                  const value = e.target.value;
                  const terrain = rescueSets.find(([id]) => id === value);
                  backToSet();
                  setImpact(terrain?.[0] ?? (value === "building" ? "building" : "ground"));
                }}
              >
                <option value="ground">Ground impact</option>
                <option value="building" disabled={elevation < 0}>
                  Rooftop crash
                </option>
                <optgroup label="Rescues">
                  {rescueSets.map(([id, title]) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label>
              Playback speed
              <select
                value={rate}
                onChange={(e) => {
                  setRate(Number(e.target.value));
                }}
              >
                <option value="0.5">Half speed</option>
                <option value="1">Normal</option>
                <option value="2">Double speed</option>
              </select>
            </label>
          </div>
        </section>
      </div>
    </main>
  );
}
