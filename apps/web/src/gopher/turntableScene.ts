/** WebGL scene for the wardrobe, kept independent of simulation and saved selection. */
import { releaseRenderer } from "./releaseRenderer";
import { ACESFilmicToneMapping, Vector3, WebGLRenderer, type Group } from "three";
import { backgroundAssetPolicy } from "../backgroundAssetPolicy";
import { mountHandheldMotion, turntableShake } from "../onboarding/handheldMotion";
import { createRenderPressure } from "./renderBudget";
import { createWardrobeBuffer } from "./turntableRenderBudget";
import { visibleFrames } from "./visibleFrames";
import { costumes } from "./costumes";
import { buildTurntable } from "./turntableArt";
import { disposeTurntableArt } from "./disposeTurntableArt";
import { turntableLayout } from "./turntableLayout";
import { castTurntable } from "./turntableCast";
import { buildClaimPlaques } from "./turntableClaims";
import { buildTurntableOperator } from "./turntableOperator";
import {
  approachStop,
  closestStop,
  compactSeatRadius,
  compactSpotlightScale,
  fullSpinGoal,
  turntableDetailWindow,
  spinPosition,
  wrapStop,
} from "./turntableMotion";
import { connectTurntablePointer } from "./turntablePointer";
import { shouldDeferWardrobeDetail } from "./wardrobeLoadPolicy";
import { publishWardrobe } from "./wardrobeVitals";
import { createViewControl } from "./turntableViewControl";
type Preview = "loading" | "ready" | "unavailable";
export interface TurntableView {
  aim(index: number): void;
  reveal(index: number): void;
  spinTo(index: number): void;
  operate(): void;
  setClaims(names: ReadonlyMap<string, string> | undefined): void;
  trick(): void;
  zoomBy(factor: number): void;
  resetView(): void;
  dispose(): void;
}
function tapSlot(
  slots: readonly Group[],
  art: ReturnType<typeof buildTurntable>,
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  compactPosition?: number,
): number | undefined {
  const bounds = canvas.getBoundingClientRect();
  const point = new Vector3();
  let best = Math.max(30, bounds.height * 0.1);
  let hit: number | undefined;
  for (const [i, slot] of slots.entries()) {
    if (!slot.visible) continue;
    slot.getWorldPosition(point);
    if (point.z < 0.55) continue;
    const scale =
      compactPosition === undefined ? 1 : compactSpotlightScale(compactPosition, i, slots.length);
    point.y += 0.61 + (scale - 1) * 0.44;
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
export interface TurntableActions {
  select: (index: number) => void;
  status: (preview: Preview) => void;
  spinRandomly: () => void;
  settled?: ((full: boolean) => void) | undefined;
  parked?: boolean;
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
  const plaques = buildClaimPlaques(canvas, art.slots, art.camera);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const operator = buildTurntableOperator(actions.spinRandomly);
  art.scene.add(operator.root);
  const layout = turntableLayout(art, operator.root);
  const buffer = createWardrobeBuffer(renderer, canvas, layout.isCompact);
  let requested = initial;
  let position = initial;
  let goal = initial;
  let visibleRotation = initial;
  let dragging = false;
  let dragTarget = initial;
  let parked = actions.parked === true;
  let snap = true;
  let wasMoving = false;
  let spin: { from: number; started?: number } | undefined;
  let dirty = true;
  let previous = 0;
  let firstPaint = false;
  let reported: Preview | undefined;
  let settledReport = false;
  let contextLost = false;
  const start = performance.now();
  let detailDeferred = false;
  const roster = costumes.map((_, index) => index);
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
  function report(value: Preview): void {
    if (reported === value) return;
    reported = value;
    actions.status(value);
  }
  const cast = castTurntable(art.slots, repaint, () => frames.visible, canvas);
  let handheld: ReturnType<typeof mountHandheldMotion> | undefined;
  function enableHandheld(): void {
    handheld ??= mountHandheldMotion(canvas, frames.wake, false, turntableShake);
  }
  if (!parked) enableHandheld();
  function radius(): number {
    return layout.isCompact() ? compactSeatRadius : 3;
  }
  function seatsAt(at: number): number[] {
    return turntableDetailWindow(Math.round(at), count, radius());
  }
  function allowDetailNow(): boolean {
    return !parked && firstPaint && !detailDeferred && canLoadDetail();
  }
  function loadCast(next: number, needed: readonly number[]): void {
    const direct = [...needed, ...seatsAt(goal)];
    const adjacent = turntableDetailWindow(Math.round(next), count, radius() + 1);
    const extra = !parked && canLoadDetail() ? (spin ? roster : adjacent) : [];
    cast.startStarters([...new Set([...direct, ...extra])]);
    if (allowDetailNow()) queueDetail();
  }
  function queueDetail(): void {
    const target = seatsAt(goal);
    cast.keepDetail(target, seatsAt(position), layout.isCompact());
    if (!dragging && !spin && position === goal && cast.hasAll(target)) cast.pumpDetail();
  }
  function aim(index: number): void {
    if (spin && index === requested) return;
    spin = undefined;
    dragging = false;
    requested = index;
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
      dragTarget = value;
      repaint();
    },
    select: choose,
    tap(x, y) {
      if (hitsOperator(x, y)) {
        operate();
        return;
      }
      const hit = tapSlot(art.slots, art, canvas, x, y, layout.isCompact() ? position : undefined);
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
    buffer.resize();
    layout.resize(canvas.clientWidth, canvas.clientHeight);
    repaint();
  }
  const resize = new ResizeObserver(resizeTurntable);
  resize.observe(canvas);
  const unwatchLayout = layout.watch(resizeTurntable);
  reduced.addEventListener("change", repaint);
  function publishCast(needed: readonly number[]): void {
    publishWardrobe(
      canvas,
      needed.length,
      cast.count(),
      needed.filter(cast.isDetailed).length,
      detailDeferred || !canLoadDetail(),
    );
    report("ready");
    if (!parked && !settledReport) {
      performance.mark("gopher-picker-3d-ready");
      markSettled(allowDetailNow());
    }
  }
  function markSettled(full: boolean): void {
    if (settledReport) return;
    settledReport = true;
    actions.settled?.(full);
  }
  function castComplete(needed: readonly number[]): boolean {
    if (cast.hasAll(needed)) return true;
    if (cast.anyFailed(needed)) {
      report("unavailable");
      if (!parked) markSettled(false);
    }
    return false;
  }
  function updateSeats(next: number, needed: readonly number[], moving: boolean): void {
    if (dirty || moving || wasMoving) {
      layout.place(next);
      art.camera.updateMatrixWorld();
      canvas.dataset.seats = String(art.slots.filter((slot) => slot.visible).length);
      for (const [i, silhouette] of art.shadows.entries()) {
        const visible = needed.includes(i);
        const scale = layout.isCompact() ? compactSpotlightScale(next, i, count) : 1;
        plaques.show(i, visible, scale);
        silhouette.visible = !cast.show(i, visible, scale);
      }
      dirty = true;
    }
    wasMoving = moving;
  }
  function frameSeconds(now: number): number {
    if (previous && now - previous < 26) return 0;
    const seconds = previous ? Math.min(0.06, (now - previous) / 1000) : 1 / 60;
    previous = now;
    return seconds;
  }
  function advance(now: number, seconds: number): number {
    if (dragging) return dragTarget;
    if (snap || reduced.matches) return goal;
    if (!spin) return approachStop(position, goal, seconds);
    if (!canLoadDetail() || cast.anyFailed(roster)) {
      spin = undefined;
      return goal;
    }
    if (!cast.hasAll(roster)) return position;
    spin.started ??= now;
    const progress = (now - spin.started) / 2250;
    if (progress < 1) return spinPosition(spin.from, goal, progress);
    spin = undefined;
    return goal;
  }
  function paint(frameGapMs: number, active: boolean, needed: readonly number[]): void {
    if (buffer.adapt(active, pressure.reduced)) dirty = true;
    if (!dirty && !active) return;
    const startedAt = performance.now();
    renderer.render(art.scene, art.camera);
    if (active) pressure.sample(performance.now() - startedAt, frameGapMs, 26);
    if (!firstPaint) {
      firstPaint = true;
      detailDeferred = shouldDeferWardrobeDetail(performance.now() - start, 0, 0);
      performance.mark("gopher-picker-3d-prepared");
    }
    publishCast(needed);
    dirty = false;
    if (!parked) loadCast(position, needed);
  }
  function draw(now: number): number | undefined {
    if (contextLost) return undefined;
    const frameGapMs = now - previous;
    const seconds = frameSeconds(now);
    if (seconds === 0) return 0;
    const next = advance(now, seconds);
    const needed = seatsAt(next);
    loadCast(next, needed);
    if (!castComplete(needed)) return undefined;
    const movement = next - visibleRotation;
    const moving = dragging || Math.abs(movement) > 0.00001;
    const settled = !dragging && Math.abs(next - goal) < 0.08;
    visibleRotation = position = next;
    snap = false;
    updateSeats(next, needed, moving);
    if (parked) {
      paint(frameGapMs, false, needed);
      return undefined;
    }
    const { posing, shakePending } = animateCast(now, movement, seconds, settled);
    const active = posing || moving;
    paint(frameGapMs, active, needed);
    return nextWake(now, active || shakePending);
  }
  function nextWake(now: number, active: boolean): number | undefined {
    return active || spin?.started !== undefined ? 0 : cast.blinkWakeMs(now, reduced.matches);
  }
  function animateCast(now: number, movement: number, seconds: number, settled: boolean) {
    const shake = handheld?.frame(now);
    const shakePending = !reduced.matches && shake?.moving === true;
    const working = operator.animate(now);
    const posing = cast.animate(
      wrapStop(Math.round(position), count),
      now,
      movement / Math.max(1 / 120, seconds),
      seconds,
      settled,
      reduced.matches,
      shake?.wobble ?? 0,
    );
    return { posing: working || posing, shakePending };
  }
  const lost = (): void => {
    contextLost = true;
    handheld?.dispose();
    handheld = undefined;
    report("unavailable");
    if (!settledReport) actions.settled?.(false);
  };
  canvas.addEventListener("webglcontextlost", lost);
  resizeTurntable();
  cast.startStarters(seatsAt(initial));
  return {
    aim,
    reveal(index: number): void {
      parked = false;
      if (!contextLost) enableHandheld();
      settledReport = false;
      reported = undefined;
      aim(index);
      snap = true;
      resizeTurntable();
    },
    operate,
    spinTo(index: number): void {
      aim(index);
      if (reduced.matches || contextLost) return;
      goal = fullSpinGoal(position, index, count);
      spin = { from: position };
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
      handheld?.dispose();
      frames.dispose();
      canvas.removeEventListener("webglcontextlost", lost);
      cast.dispose();
      plaques.dispose();
      disposeTurntableArt(art.scene);
      releaseRenderer(renderer, canvas);
    },
  };
}
