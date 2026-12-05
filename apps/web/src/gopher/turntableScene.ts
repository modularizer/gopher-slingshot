/** WebGL scene for the wardrobe, kept independent of simulation and saved selection. */
import {
  ACESFilmicToneMapping,
  Mesh,
  Texture,
  Vector3,
  WebGLRenderer,
  type Group,
  type Object3D,
} from "three";
import { backgroundAssetPolicy } from "../backgroundAssetPolicy";
import { createRenderPressure, fitRenderBuffer } from "./renderBudget";
import { visibleFrames } from "./visibleFrames";
import { costumes } from "./costumes";
import { buildTurntable } from "./turntableArt";
import { turntableLayout } from "./turntableLayout";
import { castTurntable } from "./turntableCast";
import { buildClaimPlaques } from "./turntableClaims";
import { buildTurntableOperator } from "./turntableOperator";
import {
  approachStop,
  closestStop,
  compactSeatRadius,
  fullSpinGoal,
  spinPosition,
  wrapStop,
} from "./turntableMotion";
import { connectTurntablePointer } from "./turntablePointer";
import { turntableStarter } from "./turntableStarter";
import { createViewControl } from "./turntableViewControl";

type Preview = "loading" | "ready" | "unavailable";
export interface TurntableView {
  aim(index: number): void;
  spinTo(index: number): void;
  operate(): void;
  setClaims(names: ReadonlyMap<string, string> | undefined): void;
  trick(): void;
  zoomBy(factor: number): void;
  resetView(): void;
  dispose(): void;
}

function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}

function disposeArt(root: Object3D): void {
  root.traverse((node) => {
    if (!isMesh(node)) return;
    node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if ("map" in material && material.map instanceof Texture) material.map.dispose();
      material.dispose();
    }
  });
}

function tapSlot(
  slots: readonly Group[],
  art: ReturnType<typeof buildTurntable>,
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
): number | undefined {
  const bounds = canvas.getBoundingClientRect();
  const point = new Vector3();
  let best = Math.max(30, bounds.height * 0.1);
  let hit: number | undefined;
  for (const [i, slot] of slots.entries()) {
    if (!slot.visible) continue;
    slot.getWorldPosition(point);
    // Only the forward arc has an actionable silhouette.
    if (point.z < 0.55) continue;
    point.y += 0.61;
    point.project(art.camera);
    const distance = Math.hypot(
      bounds.left + ((point.x + 1) * bounds.width) / 2 - x,
      bounds.top + ((1 - point.y) * bounds.height) / 2 - y,
    );
    if (distance >= best) continue;
    best = distance;
    hit = i;
  }
  return hit;
}

interface TurntableActions {
  select: (index: number) => void;
  status: (preview: Preview) => void;
  spinRandomly: () => void;
  settled?: ((full: boolean) => void) | undefined;
}

/** Mount a rotating 20-stop stage; browsing never commits a player's character. */
export function mountTurntable(
  canvas: HTMLCanvasElement,
  initial: number,
  actions: TurntableActions,
): TurntableView {
  const count = costumes.length;
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.34;
  const pressure = createRenderPressure();
  const art = buildTurntable(count);
  const plaques = buildClaimPlaques(art.slots);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const operator = buildTurntableOperator(actions.spinRandomly);
  art.scene.add(operator.root);
  const layout = turntableLayout(art, operator.root);
  let requested = initial;
  let position = initial;
  let goal = initial;
  let visibleRotation = initial;
  let dragging = false;
  let wasMoving = false;
  let spin: { from: number; started: number } | undefined;
  let dirty = true;
  let previous = 0;
  let firstPaint = false;
  let reported: Preview | undefined;
  let settledReport = false;
  let contextLost = false;
  const frames = visibleFrames(canvas, draw, resetFrameClock);

  function resetFrameClock(): void {
    previous = 0;
  }

  function repaint(): void {
    dirty = true;
    frames.wake();
  }

  function canLoadDetail(): boolean {
    return backgroundAssetPolicy() === "full";
  }

  function castIdle(): boolean {
    return frames.visible && !dragging && !spin && position === goal;
  }

  function report(value: Preview): void {
    if (reported === value) return;
    reported = value;
    actions.status(value);
  }

  const cast = castTurntable(art.slots, repaint, castIdle);
  const starter = turntableStarter(true, initial, repaint, repaint, canLoadDetail, () =>
    layout.isCompact() ? 4_000_000 : 17_000_000,
  );

  function loadCast(): void {
    if (!starter.canLoadFull() || !canLoadDetail() || !castIdle()) return;
    const compact = layout.isCompact();
    cast.keepWindow(requested, compact ? compactSeatRadius : 3, compact);
    cast.pump();
  }

  function aim(index: number): void {
    if (spin && index === requested) return;
    spin = undefined;
    dragging = false;
    requested = index;
    starter.aim(index);
    goal = closestStop(position, index, count);
    repaint();
  }

  function choose(index: number): void {
    aim(index);
    actions.select(index);
  }

  function operate(): void {
    operator.pull(performance.now(), reduced.matches);
    repaint();
  }

  const hitsOperator = (x: number, y: number): boolean => operator.hit(art.camera, canvas, x, y);

  const hoverLever = (event: PointerEvent): void => {
    const lever = hitsOperator(event.clientX, event.clientY);
    canvas.classList.toggle("turntable-interactive", lever);
    if (lever) canvas.title = "Pull spin lever";
    else canvas.removeAttribute("title");
  };
  canvas.addEventListener("pointermove", hoverLever);

  const zoomView = createViewControl(canvas, layout.setView, repaint);

  const clearPointer = connectTurntablePointer(canvas, count, {
    ...zoomView,
    angle: () => position,
    preview(value) {
      spin = undefined;
      dragging = true;
      position = goal = value;
      repaint();
    },
    select: choose,
    tap(x, y) {
      if (hitsOperator(x, y)) {
        operate();
        return;
      }
      const hit = tapSlot(art.slots, art, canvas, x, y);
      if (hit === undefined) return;
      if (hit === requested) {
        cast.trick(hit);
        repaint();
      } else choose(hit);
    },
    cancel() {
      spin = undefined;
      dragging = false;
      goal = closestStop(position, requested, count);
      repaint();
    },
  });
  function resizeTurntable(): void {
    fitRenderBuffer(renderer, canvas, pressure.reduced);
    layout.resize(canvas.clientWidth, canvas.clientHeight);
    repaint();
  }
  const resize = new ResizeObserver(resizeTurntable);
  resize.observe(canvas);
  const unwatchLayout = layout.watch(resizeTurntable);
  reduced.addEventListener("change", repaint);

  function reportSettled(phase: string): void {
    if (settledReport || phase === "silhouettes") return;
    settledReport = true;
    actions.settled?.(phase === "detailed" || !starter.deferred());
  }

  function recordLoadPhase(phase: string): void {
    if (phase === "starter" && !canvas.dataset.starterMs)
      canvas.dataset.starterMs = Math.round(performance.now()).toString();
    if (phase === "detailed" && !canvas.dataset.detailMs)
      canvas.dataset.detailMs = Math.round(performance.now()).toString();
    if (starter.deferred()) canvas.dataset.detailDeferred = "true";
  }

  function publishCast(): string {
    const phase = cast.ready(requested)
      ? "detailed"
      : starter.showing()
        ? "starter"
        : "silhouettes";
    report(phase !== "silhouettes" ? "ready" : cast.failed(requested) ? "unavailable" : "loading");
    if (canvas.dataset.wardrobePhase !== phase) canvas.dataset.wardrobePhase = phase;
    recordLoadPhase(phase);
    const loaded = String(cast.count());
    if (canvas.dataset.loaded !== loaded) canvas.dataset.loaded = loaded;
    return phase;
  }

  function showVisibleSeats(moving: boolean): void {
    // Keep the real rigs near the viewer; use silhouettes behind the spotlight.
    const front = Math.round(position);
    let detailedCount = 0;
    for (const [i, silhouette] of art.shadows.entries()) {
      const distance = Math.abs(closestStop(front, i, count) - front);
      const detail = layout.isCompact()
        ? (art.slots[i]?.visible ?? false)
        : distance <= (moving ? 2 : 3);
      plaques.show(i, detail);
      silhouette.visible = !cast.detail(i, detail, moving);
      if (!silhouette.visible) detailedCount++;
    }
    const detailed = String(detailedCount);
    if (canvas.dataset.detailedSeats !== detailed) canvas.dataset.detailedSeats = detailed;
  }

  function frameSeconds(now: number): number {
    if (previous && now - previous < 26) return 0;
    const seconds = previous ? Math.min(0.06, (now - previous) / 1000) : 1 / 60;
    previous = now;
    return seconds;
  }

  function advance(now: number, seconds: number): number {
    if (!spin) return reduced.matches ? goal : approachStop(position, goal, seconds);
    const progress = (now - spin.started) / 2250;
    if (progress >= 1 || reduced.matches) {
      spin = undefined;
      return goal;
    }
    return spinPosition(spin.from, goal, progress);
  }

  function updateSeats(moving: boolean): void {
    if (dirty || moving || moving !== wasMoving) {
      layout.place(position);
      canvas.dataset.seats = String(art.slots.filter((slot) => slot.visible).length);
      showVisibleSeats(moving);
      const previewIndex = starter.place(art.slots, cast.ready(requested));
      const shadow = previewIndex === undefined ? undefined : art.shadows[previewIndex];
      if (shadow) shadow.visible = false;
      dirty = true;
    }
    wasMoving = moving;
  }

  function paint(frameGapMs: number, active: boolean): void {
    if (!(dirty || active)) return;
    const startedAt = performance.now();
    renderer.render(art.scene, art.camera);
    if (active && pressure.sample(performance.now() - startedAt, frameGapMs, 26)) {
      fitRenderBuffer(renderer, canvas, pressure.reduced);
    }
    const phase = publishCast();
    if (!firstPaint && phase !== "silhouettes") {
      firstPaint = true;
      performance.mark("gopher-picker-3d-ready");
    }
    reportSettled(phase);
    starter.afterPaint();
    dirty = false;
  }

  function draw(now: number): number | undefined {
    if (contextLost) return undefined;
    const frameGapMs = now - previous;
    const seconds = frameSeconds(now);
    if (seconds === 0) return 0;
    const next = advance(now, seconds);
    const movement = next - visibleRotation;
    const turning = movement / Math.max(1 / 120, seconds);
    const moving = dragging || Math.abs(movement) > 0.00001;
    const settled = !dragging && Math.abs(next - goal) < 0.08;
    visibleRotation = position = next;
    loadCast();
    updateSeats(moving);
    const working = operator.animate(now);
    const posing = cast.animate(
      wrapStop(Math.round(position), count),
      now,
      turning,
      seconds,
      settled,
      reduced.matches,
    );
    const active = working || moving || posing;
    paint(frameGapMs, active);
    return active ? 0 : cast.blinkWakeMs(now, reduced.matches);
  }

  const lost = (): void => {
    contextLost = true;
    report("unavailable");
    if (!settledReport) actions.settled?.(false);
  };
  canvas.addEventListener("webglcontextlost", lost);
  resizeTurntable();
  return {
    aim,
    operate,
    spinTo(index: number): void {
      aim(index);
      if (reduced.matches || contextLost) return;
      goal = fullSpinGoal(position, index, count);
      spin = { from: position, started: performance.now() };
      repaint();
    },
    setClaims(names: ReadonlyMap<string, string> | undefined): void {
      if (names) plaques.setNames(names);
      repaint();
    },
    zoomBy: zoomView.zoomBy,
    resetView: zoomView.reset,
    trick() {
      cast.trick(requested);
      repaint();
    },
    dispose() {
      clearPointer();
      canvas.removeEventListener("pointermove", hoverLever);
      resize.disconnect();
      unwatchLayout();
      reduced.removeEventListener("change", repaint);
      frames.dispose();
      canvas.removeEventListener("webglcontextlost", lost);
      starter.dispose();
      cast.dispose();
      plaques.dispose();
      disposeArt(art.scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
