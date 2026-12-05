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

type Preview = "loading" | "ready" | "unavailable";
export interface TurntableView {
  aim(index: number): void;
  spinTo(index: number): void;
  operate(): void;
  setClaims(names: ReadonlyMap<string, string> | undefined): void;
  trick(): void;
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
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
  let animation = 0;
  let reported: Preview | undefined;
  let settledReport = false;
  let contextLost = false;

  function report(value: Preview): void {
    if (reported === value) return;
    reported = value;
    actions.status(value);
  }

  const cast = castTurntable(
    art.slots,
    () => requested,
    () => {
      dirty = true;
    },
    () => {
      if (!cast.ready(requested) && !cast.failed(requested)) return 0;
      return layout.isCompact() ? compactSeatRadius : undefined;
    },
  );
  const starter = turntableStarter(
    true,
    initial,
    () => {
      dirty = true;
    },
    () => {
      cast.pump();
    },
  );

  function loadCast(): void {
    if (starter.canLoadFull()) cast.pump();
  }
  function aim(index: number): void {
    if (spin && index === requested) return;
    spin = undefined;
    dragging = false;
    requested = index;
    starter.aim(index);
    goal = closestStop(position, index, count);
    dirty = true;
    loadCast();
  }

  function choose(index: number): void {
    aim(index);
    actions.select(index);
  }

  function operate(): void {
    operator.pull(performance.now(), reduced.matches);
  }

  function hitsOperator(x: number, y: number): boolean {
    return operator.hit(art.camera, canvas, x, y);
  }

  const hoverLever = (event: PointerEvent): void => {
    const lever = hitsOperator(event.clientX, event.clientY);
    canvas.classList.toggle("turntable-interactive", lever);
    if (lever) canvas.title = "Pull spin lever";
    else canvas.removeAttribute("title");
  };
  canvas.addEventListener("pointermove", hoverLever);

  const clearPointer = connectTurntablePointer(canvas, count, {
    angle: () => position,
    preview(value) {
      spin = undefined;
      dragging = true;
      position = goal = value;
      dirty = true;
    },
    select: choose,
    tap(x, y) {
      if (hitsOperator(x, y)) {
        operate();
        return;
      }
      const hit = tapSlot(art.slots, art, canvas, x, y);
      if (hit === undefined) return;
      if (hit === requested) cast.trick(hit);
      else choose(hit);
    },
    cancel() {
      spin = undefined;
      dragging = false;
      goal = closestStop(position, requested, count);
    },
  });
  const resize = new ResizeObserver(() => {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);
    layout.resize(width, height);
    dirty = true;
  });
  resize.observe(canvas);
  const unwatchLayout = layout.watch(() => {
    layout.resize(canvas.clientWidth, canvas.clientHeight);
    dirty = true;
    loadCast();
  });

  function reportSettled(phase: string): void {
    if (!settledReport && (phase === "detailed" || (phase === "starter" && starter.deferred()))) {
      settledReport = true;
      actions.settled?.(phase === "detailed");
    }
  }

  function recordLoadPhase(phase: string): void {
    if (phase === "starter" && !canvas.dataset.starterMs)
      canvas.dataset.starterMs = Math.round(performance.now()).toString();
    if (phase === "detailed" && !canvas.dataset.detailMs)
      canvas.dataset.detailMs = Math.round(performance.now()).toString();
    if (starter.deferred()) canvas.dataset.detailDeferred = "true";
    reportSettled(phase);
  }

  function publishCast(): void {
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
      cast.detail(i, detail);
      plaques.show(i, detail);
      silhouette.visible = !detail || !cast.ready(i);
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
      const countText = String(art.slots.filter((slot) => slot.visible).length);
      if (canvas.dataset.seats !== countText) canvas.dataset.seats = countText;
      showVisibleSeats(moving);
      const previewIndex = starter.place(art.slots, cast.ready(requested));
      const shadow = previewIndex === undefined ? undefined : art.shadows[previewIndex];
      if (shadow) shadow.visible = false;
      dirty = true;
    }
    wasMoving = moving;
  }

  function draw(now: number): void {
    if (contextLost) return;
    animation = requestAnimationFrame(draw);
    const seconds = frameSeconds(now);
    if (seconds === 0) return;
    const next = advance(now, seconds);
    const movement = next - visibleRotation;
    const turning = movement / Math.max(1 / 120, seconds);
    const moving = dragging || Math.abs(movement) > 0.00001;
    const settled = !dragging && Math.abs(next - goal) < 0.08;
    visibleRotation = position = next;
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
    publishCast();
    if (working) dirty = true;
    if (!(dirty || moving || posing)) return;
    renderer.render(art.scene, art.camera);
    starter.afterPaint();
    dirty = false;
  }

  const lost = (): void => {
    contextLost = true;
    report("unavailable");
    if (!settledReport) actions.settled?.(false);
  };
  canvas.addEventListener("webglcontextlost", lost);
  loadCast();
  animation = requestAnimationFrame(draw);
  return {
    aim,
    operate,
    spinTo(index: number): void {
      aim(index);
      if (reduced.matches || contextLost) return;
      goal = fullSpinGoal(position, index, count);
      spin = { from: position, started: performance.now() };
    },
    setClaims(names: ReadonlyMap<string, string> | undefined): void {
      if (names) plaques.setNames(names);
      dirty = true;
    },
    trick() {
      cast.trick(requested);
    },
    dispose() {
      clearPointer();
      canvas.removeEventListener("pointermove", hoverLever);
      resize.disconnect();
      unwatchLayout();
      cancelAnimationFrame(animation);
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
