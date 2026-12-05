/** Spotlighted wardrobe for the room lobby and the standalone picker. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { costumes } from "./costumes";
import { writeUrlCostume } from "./costumeUrl";
import { WardrobeCheckmark, WardrobeName, WardrobeOwner } from "./WardrobeCaption";
import { randomStop, wrapStop } from "./turntableMotion";
import type { TurntableView } from "./turntableScene";
import { zoomKeyFactor } from "./turntableView";
import { useWardrobeStage } from "./useWardrobeStage";
import { WardrobeStageFrame } from "./WardrobeStageFrame";

interface Props {
  value: string | undefined;
  stageControl?: ReactNode;
  stageEnabled?: boolean | undefined;
  preferred?: readonly string[] | undefined;
  onPreview?: ((id: string) => void) | undefined;
  claims?: ReadonlyMap<string, string>;
  assigned?: string | undefined;
  occupied?: ReadonlySet<string> | undefined;
  onChoose: (id: string) => void;
  onClose?: (() => void) | undefined;
  onSettled?: ((full: boolean) => void) | undefined;
}

const glyphs = {
  left: "m14 6-6 6 6 6",
  right: "m10 6 6 6-6 6",
};

function WardrobeIcon({ kind }: { kind: keyof typeof glyphs }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={glyphs[kind]} />
    </svg>
  );
}

function keyStop(key: string, current: number, count: number): number | undefined {
  if (key === "ArrowLeft") return wrapStop(current - 1, count);
  if (key === "ArrowRight") return wrapStop(current + 1, count);
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return undefined;
}

function initialStop(
  value: string | undefined,
  occupied: ReadonlySet<string> | undefined,
  preferred: readonly string[] | undefined,
): number {
  const selected = costumes.findIndex(({ id }) => id === value);
  if (selected >= 0) return selected;
  const usable = (id: string): boolean => !occupied?.has(id);
  const recommended = preferred?.find(usable);
  const match = costumes.findIndex(({ id }) => id === recommended);
  if (match >= 0) return match;
  return Math.max(
    0,
    costumes.findIndex(({ id }) => usable(id)),
  );
}

/** Plus, minus, and zero move the camera; returns whether the key was one of them. */
function zoomStage(
  event: KeyboardEvent<HTMLCanvasElement>,
  stage: TurntableView | undefined,
): boolean {
  const zoom = zoomKeyFactor(event.key);
  if (zoom === undefined) return false;
  event.preventDefault();
  if (zoom === "reset") stage?.resetView();
  else stage?.zoomBy(zoom);
  return true;
}

function shuffleIndex(index: number, occupied: ReadonlySet<string> | undefined): number {
  if (!occupied?.size) return randomStop(index, costumes.length, Math.random());
  const available = costumes.flatMap(({ id }, number) =>
    number === index || occupied.has(id) ? [] : [number],
  );
  return available[Math.floor(Math.random() * available.length)] ?? index;
}

function selectionState(
  id: string | undefined,
  value: string | undefined,
  occupied: ReadonlySet<string> | undefined,
  modal: boolean,
): "selected" | "taken" | "available" {
  if (modal) return "available";
  if (id === value) return "selected";
  return id && occupied?.has(id) ? "taken" : "available";
}

function WardrobeFallback({
  visible,
  onRandom,
}: {
  visible: boolean;
  onRandom: () => void;
}): React.JSX.Element | null {
  if (!visible) return null;
  return (
    <div className="wardrobe-fallback">
      <button type="button" className="secondary" onClick={onRandom}>
        Random character
      </button>
    </div>
  );
}

function posterIndexFor(hasRendered: boolean, current: number): number | undefined {
  return hasRendered ? undefined : current;
}

/** Keep `c=<character>` in the address while the lobby turntable is browsing. */
function useUrlSpotlight(index: number, enabled: boolean): void {
  useEffect(() => {
    const id = costumes[index]?.id;
    if (enabled && id) writeUrlCostume(id);
  }, [index, enabled]);
}

function useSpotlightPreview(
  id: string | undefined,
  available: boolean,
  publish?: (id: string) => void,
): void {
  const send = useRef(publish);
  send.current = publish;
  const lastSent = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!available || !id) {
      lastSent.current = undefined;
      return;
    }
    if (lastSent.current === id) return;
    lastSent.current = id;
    send.current?.(id);
  }, [id, available]);
}

function showPosterShuffle(
  enabled: boolean | undefined,
  preview: "loading" | "ready" | "unavailable",
): boolean {
  return enabled === false || preview === "unavailable";
}

/** Follow reconciled room state until the player deliberately browses another seat. */
function useWardrobeSpotlight({
  value,
  assigned,
  occupied,
  preferred,
  stageEnabled,
  onClose,
}: Pick<Props, "value" | "assigned" | "occupied" | "preferred" | "stageEnabled" | "onClose">) {
  const [browsed, setIndex] = useState<number>();
  const defaultIndex = initialStop(value ?? assigned, occupied, preferred);
  const index = browsed ?? defaultIndex;
  // The connecting poster has no roster; don't turn its default into a linked preference.
  useUrlSpotlight(index, !onClose && (stageEnabled !== false || browsed !== undefined));
  function step(direction: number): void {
    setIndex((current) => wrapStop((current ?? defaultIndex) + direction, costumes.length));
  }
  return { index, setIndex, step };
}

function publishableSpotlight(stageEnabled: boolean | undefined, selection: string): boolean {
  return stageEnabled !== false && selection === "available";
}

export default function CharacterTurntable({
  value,
  stageControl,
  stageEnabled,
  preferred,
  onPreview,
  claims,
  assigned,
  occupied,
  onChoose,
  onClose,
  onSettled,
}: Props): React.JSX.Element {
  const { index, setIndex, step } = useWardrobeSpotlight({
    value,
    assigned,
    preferred,
    occupied,
    stageEnabled,
    onClose,
  });
  const [preview, setPreview] = useState<"loading" | "ready" | "unavailable">("loading");
  const [hasRendered, setHasRendered] = useState(false);
  const onLever = useRef(shuffle);
  onLever.current = shuffle;
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = useId();
  const help = useId();
  const option = costumes[index];
  const count = costumes.length;
  const owner = option ? claims?.get(option.id) : undefined;
  const selection = selectionState(option?.id, value, occupied, Boolean(onClose));

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => {
      element.close();
    };
  }, []);

  const { view, posterDidSettle } = useWardrobeStage({
    enabled: stageEnabled !== false,
    canvas,
    index,
    claims,
    onSettled,
    select: setIndex,
    status(next) {
      setPreview(next);
      if (next === "ready") setHasRendered(true);
    },
    onLever,
  });

  useEffect(() => {
    view.current?.aim(index);
  }, [index]);

  useEffect(() => {
    view.current?.setClaims(claims);
  }, [claims]);

  useSpotlightPreview(option?.id, publishableSpotlight(stageEnabled, selection), onPreview);

  function apply(): void {
    if (selection !== "available" || !option) return;
    onChoose(option.id);
    onClose?.();
  }

  function keyboard(event: KeyboardEvent<HTMLCanvasElement>): void {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      view.current?.trick();
      return;
    }
    if (event.key.toLowerCase() === "r") {
      event.preventDefault();
      if (preview === "unavailable") shuffle();
      else view.current?.operate();
      return;
    }
    if (zoomStage(event, view.current)) return;
    const next = keyStop(event.key, index, count);
    if (next === undefined) return;
    event.preventDefault();
    setIndex(next);
  }

  function shuffle(): void {
    const next = shuffleIndex(index, occupied);
    if (next === index) return;
    view.current?.spinTo(next);
    setIndex(next);
  }

  const content = (
    <>
      <h2 id={title} className="wardrobe-sr-only">
        Choose your character
      </h2>
      <p id={help} className="wardrobe-sr-only">
        Drag or use the arrow keys to spin. Tap a figure to bring it forward. Scroll, pinch, or
        press plus and minus to zoom; shift-drag or drag with two fingers to pan; double-click or
        press 0 to reset the view. The checkmark locks your highlighted costume. Use Space for a
        trick or R to pull the spin lever.
      </p>
      <WardrobeStageFrame
        preview={preview}
        stageControl={stageControl}
        posterIndex={posterIndexFor(hasRendered, index)}
        onPosterSettled={posterDidSettle}
        claims={claims}
      >
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label="Rotating character turntable"
          aria-keyshortcuts="R"
          aria-describedby={help}
          onKeyDown={keyboard}
        />
        {onClose && (
          <button
            type="button"
            className="wardrobe-close"
            aria-label="Close character picker"
            onClick={onClose}
          >
            ×
          </button>
        )}
        <WardrobeCheckmark
          label={option?.label}
          available={selection === "available"}
          onChoose={apply}
        />
      </WardrobeStageFrame>
      <div className="wardrobe-footer">
        <div className="wardrobe-nav">
          <button
            type="button"
            className="secondary wardrobe-icon"
            aria-label="Previous character"
            title="Previous character"
            onClick={() => {
              step(-1);
            }}
          >
            <WardrobeIcon kind="left" />
          </button>
          <div className="wardrobe-caption" aria-live="polite" aria-atomic="true">
            <WardrobeName label={option?.label} />
            <WardrobeOwner name={owner} taken={selection === "taken"} />
          </div>
          <button
            type="button"
            className="secondary wardrobe-icon"
            aria-label="Next character"
            title="Next character"
            onClick={() => {
              step(1);
            }}
          >
            <WardrobeIcon kind="right" />
          </button>
        </div>
        <WardrobeFallback visible={showPosterShuffle(stageEnabled, preview)} onRandom={shuffle} />
      </div>
    </>
  );

  if (!onClose) {
    return (
      <section className="wardrobe-inline" aria-labelledby={title}>
        {content}
      </section>
    );
  }

  return (
    <dialog
      ref={dialog}
      className="wardrobe-modal"
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {content}
    </dialog>
  );
}
