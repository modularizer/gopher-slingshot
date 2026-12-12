/** Inspect the same 3D reward and rig used during the shot, directly in the badge shelf. */
import { useContext, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  SpotLight,
  DirectionalLight,
  WebGLRenderer,
} from "three";
import { playProfileCue } from "../audio/profileAudio";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { useCostume, WardrobeRoomCharacter } from "./CostumePicker";
import { goalDiorama } from "./goalDiorama";
import { loadReplayGopher, loadStarterGopher, type GopherModel } from "./gopherModel";
import { type WardrobeSlot } from "./wardrobeChoreography";
import { mountWardrobeTricks } from "./wardrobeTricks";
import { rewardPlinth } from "./rewardStageArt";
import { attachOutfit } from "./rewardGear";
import { outfitItems, type Outfit } from "../playerProgress/rewards";

export default function RewardPreview(props: PreviewProps) {
  const preference = useCostume();
  const active = useContext(WardrobeRoomCharacter);
  const costume = props.costume ?? active ?? preference;
  return <RewardView key={costume} {...props} costume={costume} />;
}

interface PreviewProps {
  outfit?: Outfit | undefined;
  costume?: string | undefined;
  accent?: number | undefined;
  portrait?: boolean;
  challenge?: boolean;
  wardrobe?: WardrobeSlot | undefined;
  celebration?: number | undefined;
  loadModel?: (() => Promise<GopherModel>) | undefined;
  drawHandle?: RefObject<(() => void) | undefined> | undefined;
}

/** One quick wave, then a still frame until the user moves the camera. */
function waveAtGoal(model: GopherModel, paint: () => void): () => void {
  const hold = 0.47;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) {
    model.pose("Wave", hold);
    return () => undefined;
  }
  const started = performance.now();
  let frame = 0;
  const wave = (now: number): void => {
    const progress = Math.min(1, (now - started) / 850);
    model.pose("Wave", hold * progress);
    paint();
    if (progress < 1 && !document.hidden) frame = requestAnimationFrame(wave);
  };
  frame = requestAnimationFrame(wave);
  return () => {
    cancelAnimationFrame(frame);
  };
}

function loadPreviewModel(animated: boolean, costume: string) {
  return animated ? loadReplayGopher(costume) : loadStarterGopher(costume);
}

function previewLabel(wardrobe: boolean, gear: string): string {
  if (wardrobe) return "Gopher fitting room. Tap or press Enter for a trick; drag to turn.";
  return gear
    ? "3D gopher with badge reward. Drag to turn it."
    : "Your 3D gopher. Drag to turn it.";
}

function RewardCanvas({
  canvas,
  wardrobe,
  status,
  gear,
  costume,
}: {
  canvas: RefObject<HTMLCanvasElement | null>;
  wardrobe: boolean;
  status: "loading" | "ready" | "unavailable";
  gear: string;
  costume: string;
}) {
  return (
    <canvas
      ref={canvas}
      role={wardrobe ? "button" : "img"}
      tabIndex={wardrobe && status === "ready" ? 0 : undefined}
      title={wardrobe ? "Tap for a trick. Drag to turn." : undefined}
      data-outfit={gear}
      data-character={costume}
      aria-label={previewLabel(wardrobe, gear)}
    />
  );
}

function setDrawHandle(handle: PreviewProps["drawHandle"], paint: (() => void) | undefined): void {
  if (handle) handle.current = paint;
}

function previewCamera(
  challenge: boolean,
  fittingRoom: boolean,
  portrait: boolean,
): [number, number, number] {
  if (challenge) return [0.65, 0.96, 2.15];
  if (fittingRoom) return [0.48, 0.92, 2.12];
  return portrait ? [0.43, 0.81, 1.76] : [0.61, 0.81, 1.91];
}

function RewardView({
  outfit,
  costume,
  accent = 0xefb95e,
  portrait = false,
  challenge = false,
  wardrobe,
  celebration,
  loadModel,
  drawHandle,
}: PreviewProps & { costume: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fittingRoom = wardrobe !== undefined;
  const animated = challenge || fittingRoom;
  const acquireModel = useMemo(
    () => loadModel ?? (() => loadPreviewModel(animated, costume)),
    [loadModel, animated, costume],
  );
  const slotRef = useRef(wardrobe);
  slotRef.current = wardrobe;
  const fit = useRef<ReturnType<typeof mountWardrobeTricks>>(undefined);
  const accentRef = useRef(accent);
  accentRef.current = accent;
  const tint = useRef<() => void>(undefined);
  const outfitRef = useRef(outfit);
  outfitRef.current = outfit;
  const renderOutfit = useRef<() => void>(undefined);
  const gearKey = outfit ? outfitItems(outfit).join(" ") : "";
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ canvas: target, antialias: true, alpha: true });
    } catch {
      setStatus("unavailable");
      return;
    }
    const scene = new Scene();
    const plinth = challenge ? goalDiorama(accentRef.current) : rewardPlinth(accentRef.current);
    scene.add(plinth.root);
    scene.add(new HemisphereLight(0xffe3be, 0x718ca8, 2.15), new AmbientLight(0xd3ebff, 0.6));
    const key = new SpotLight(0xffe6bb, 9, 9, 1.05, 0.8);
    key.position.set(1.5, 2.6, 2.8);
    key.target.position.set(0, 0.55, 0);
    const rim = new DirectionalLight(0x82bcff, 2.35);
    rim.position.set(-1.2, 1.8, -1);
    scene.add(key, key.target, rim);
    const camera = new PerspectiveCamera(35, 1, 0.01, 10);
    camera.position.set(...previewCamera(challenge, fittingRoom, portrait));
    const controls = new OrbitControls(camera, target);
    controls.target.set(0, challenge ? 0.48 : 0.52, 0);
    controls.enableZoom = !challenge;
    controls.enablePan = false;
    controls.enableDamping = false;
    controls.minDistance = 0.85;
    controls.maxDistance = 2.7;
    controls.update();
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.23;
    renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio || 1));
    const paint = () => {
      renderer.render(scene, camera);
    };
    setDrawHandle(drawHandle, paint);
    tint.current = () => {
      plinth.tint(accentRef.current);
      paint();
    };
    const resize = new ResizeObserver(() => {
      const w = target.clientWidth,
        h = target.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      paint();
    });
    resize.observe(target);
    controls.addEventListener("change", paint);
    let cancel = false;
    setStatus("loading");
    let dispose: (() => void) | undefined;
    void acquireModel()
      .then((model) => {
        if (cancel) {
          model.dispose();
          return;
        }
        let removeReward: (() => void) | undefined;
        renderOutfit.current = () => {
          removeReward?.();
          const next = outfitRef.current;
          removeReward = next && attachOutfit(model.root, next);
          paint();
        };
        const stopWave = challenge ? waveAtGoal(model, paint) : undefined;
        if (fittingRoom) {
          fit.current = mountWardrobeTricks({
            scene,
            model,
            target,
            paint,
            accent: () => accentRef.current,
            slot: () => slotRef.current ?? "chest",
            cue: () => {
              playProfileCue("catch");
            },
          });
        }
        scene.add(model.root);
        renderOutfit.current();
        fit.current?.run("fit");
        setStatus("ready");
        dispose = () => {
          stopWave?.();
          fit.current?.dispose();
          fit.current = undefined;
          removeReward?.();
          model.dispose();
        };
      })
      .catch(() => {
        if (!cancel) setStatus("unavailable");
      });
    return () => {
      cancel = true;
      setDrawHandle(drawHandle, undefined);
      tint.current = undefined;
      renderOutfit.current = undefined;
      resize.disconnect();
      controls.dispose();
      dispose?.();
      plinth.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [portrait, challenge, fittingRoom, acquireModel, drawHandle]);
  useEffect(() => {
    tint.current?.();
  }, [accent]);
  useEffect(() => {
    renderOutfit.current?.();
    fit.current?.run("fit");
  }, [gearKey, wardrobe]);
  useEffect(() => {
    if (celebration) fit.current?.run("celebrate");
  }, [celebration]);
  return (
    <div
      className="reward-preview"
      data-reward-preview={status}
      data-goal-scene={challenge || undefined}
    >
      <RewardCanvas
        canvas={canvas}
        wardrobe={fittingRoom}
        status={status}
        gear={gearKey}
        costume={costume}
      />
      {status !== "ready" && (
        <small role="status">
          {status === "loading"
            ? "Loading your 3D gopher…"
            : "3D preview unavailable on this device."}
        </small>
      )}
    </div>
  );
}
