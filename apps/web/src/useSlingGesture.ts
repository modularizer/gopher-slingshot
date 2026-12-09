/** Separate a rider pull from manual camera movement on the fullscreen stage. */
import { playCue } from "./audio/gameAudio";
import { useRef, useState, type PointerEvent } from "react";
import type { ManualAim } from "./gopher/manualAimCamera";
import { grabbedInset, grabbedRider, orbitAim } from "./manualOrbitGesture";

type Direction = Omit<ManualAim, "zoom">;
type Mode = "orbit" | "pull";

export interface Gesture {
  pointer: number;
  x: number;
  y: number;
  power: number;
  nextPower?: number;
  manual: Direction | undefined;
  mode: Mode;
  digging: boolean;
  moved: boolean;
  /** A grab inside the side-view inset only ever pulls; it never hands over to the camera. */
  pullOnly: boolean;
}
interface Options {
  power: number;
  digging: boolean;
  disabled: boolean;
  manual: Direction | undefined;
  onPower: (value: number) => void;
  onCommitPull?: ((value: number) => void) | undefined;
  onAim: (heading: number, elevation: number) => void;
  /** Called when a downward pull on a dig aim means the player wants an air launch instead. */
  onLaunchMode?: (() => void) | undefined;
}

/** Pixels a dig-mode grab must be pulled downward before it becomes an air launch. */
const launchSwitchPixels = 8;
/** Aim elevation, in degrees above the horizon, adopted when a downward pull leaves dig mode. */
export const launchModeElevationDegrees = 20;

/** Furthest wheel zoom-out: dollies the camera back and widens the view of the panorama. */
export const maxZoomOut = 2.2;

export const clampPull = (power: number): number => Math.min(100, Math.max(0, power));

export function loadFromDrag(power: number, dy: number, digging: boolean): number {
  return clampPull(power + (digging ? -dy : dy) * 0.65);
}

function gestureMode(
  event: PointerEvent<HTMLDivElement>,
  manual: Direction | undefined,
): Mode | undefined {
  if (event.button === 2 && manual) return "orbit";
  if (event.button !== 0) return;
  if (!manual) return "pull";
  if (grabsSlingGrip(event.target)) return "pull";
  const { currentTarget, clientX, clientY } = event;
  const grabbed =
    grabbedRider(currentTarget, clientX, clientY) || grabbedInset(currentTarget, clientX, clientY);
  return grabbed ? "pull" : "orbit";
}

function insetGrab(event: PointerEvent<HTMLDivElement>): boolean {
  return grabbedInset(event.currentTarget, event.clientX, event.clientY);
}

function grabsSlingGrip(target: EventTarget): boolean {
  return target instanceof Element && target.closest("[data-sling-grip]") !== null;
}

function isControl(target: EventTarget): boolean {
  return target instanceof Element && target.closest("button") !== null;
}

/** Pixels a rider grab must travel before it may be reinterpreted as a camera orbit. */
const orbitDecisionPixels = 14;

/**
 * A grab on the rider is a pull. Only a clearly sideways first stroke hands it to the camera,
 * judged after enough travel that hand jitter at the start cannot flip a downward pull.
 */
export function firstMoveOrbit(gesture: Gesture, dx: number, dy: number): boolean {
  return (
    !gesture.moved &&
    !gesture.pullOnly &&
    gesture.manual !== undefined &&
    Math.hypot(dx, dy) >= orbitDecisionPixels &&
    Math.abs(dx) > Math.abs(dy) * 3
  );
}

/** A downward pull on a dig aim is a request to launch, not to dig. */
export function pullLeavesDig(gesture: Gesture, dy: number): boolean {
  return gesture.mode === "pull" && gesture.digging && dy > launchSwitchPixels;
}

/** Ignore the first few pixels; a rider grab waits longer before it may become an orbit. */
function stillDeciding(gesture: Gesture, travel: number): boolean {
  if (gesture.moved) return false;
  if (travel <= 5) return true;
  return gesture.mode === "pull" && gesture.manual !== undefined && travel < orbitDecisionPixels;
}

function applyDragSound(state: Gesture): void {
  if (!state.moved && state.mode === "pull") playCue("draw", { gain: 0.22 });
  state.moved = true;
}

/** Only manual aiming can switch from dig to launch by pulling downward. */
function switchManualDigToLaunch(state: Gesture, dy: number, y: number, opts: Options): boolean {
  if (!pullLeavesDig(state, dy) || !opts.onLaunchMode) return false;
  opts.onLaunchMode();
  state.digging = false;
  state.power = 0;
  state.y = y;
  state.moved = true;
  opts.onPower(0);
  return true;
}

function commitDrag(gesture: Gesture, onCommit: Options["onCommitPull"]): void {
  const power = gesture.nextPower ?? gesture.power;
  if (power > 0) playCue("shot_lock", { gain: 0.32 });
  else if (gesture.power > 0) playCue("unload");
  onCommit?.(power);
}

function matchingAimMode(gesture: Gesture, digging: boolean): boolean {
  return gesture.manual !== undefined || gesture.digging === digging;
}

export function useSlingGesture(opts: Options) {
  const drag = useRef<Gesture | null>(null);
  const [holding, setHolding] = useState(false);
  const [zoom, setZoom] = useState(1);

  function start(event: PointerEvent<HTMLDivElement>): void {
    if (opts.disabled || drag.current || !event.isPrimary || isControl(event.target)) return;
    const mode = gestureMode(event, opts.manual);
    if (!mode) return;
    event.preventDefault();
    drag.current = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      power: opts.power,
      moved: false,
      pullOnly: grabsSlingGrip(event.target) || (mode === "pull" && insetGrab(event)),
      manual: opts.manual,
      mode,
      digging: opts.digging,
    };
    setHolding(mode === "pull");
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLDivElement>): void {
    const state = drag.current;
    if (!state || state.pointer !== event.pointerId || opts.disabled) return;
    if (!matchingAimMode(state, opts.digging)) {
      // A tilt changed modes mid-gesture; a fresh pull must use the new direction.
      finish(event.pointerId, false);
      return;
    }
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (stillDeciding(state, Math.hypot(dx, dy))) return;
    if (firstMoveOrbit(state, dx, dy)) {
      state.mode = "orbit";
      setHolding(false);
    }
    if (switchManualDigToLaunch(state, dy, event.clientY, opts)) return;
    applyDragSound(state);
    if (state.mode === "orbit" && state.manual) {
      const aim = orbitAim(state.manual.heading, state.manual.elevation, dx, dy);
      opts.onAim(aim.heading, aim.elevation);
    } else {
      state.nextPower = loadFromDrag(state.power, dy, state.digging);
      opts.onPower(state.nextPower);
    }
  }

  function finish(pointer: number, commit: boolean): void {
    const current = drag.current;
    if (!current || current.pointer !== pointer) return;
    drag.current = null;
    setHolding(false);
    if (!current.moved || current.mode !== "pull" || !matchingAimMode(current, opts.digging))
      return;
    if (commit) commitDrag(current, opts.onCommitPull);
    else opts.onPower(current.power);
  }

  function changeZoom(delta: number): void {
    setZoom((value) => Math.min(maxZoomOut, Math.max(0.55, value * Math.exp(delta * 0.001))));
  }

  return { start, move, finish, holding, zoom, changeZoom };
}
