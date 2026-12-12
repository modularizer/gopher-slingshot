/** Spotlighted wardrobe for the room lobby and the standalone picker. */
import { playCue } from "../audio/gameAudio";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { canUseCharacter, specialCharacter, specialCharacters } from "./specialCharacters";
import { costumes } from "./costumes";
import { writeUrlCostume } from "./costumeUrl";
import {
  WardrobeConfirmation,
  WardrobeKeyboardHelp,
  WardrobeName,
  WardrobeOwner,
} from "./WardrobeCaption";
import { randomStop } from "./turntableMotion";
import type { TurntableView } from "./turntableScene";
import { zoomKeyFactor } from "./turntableView";
import { useWardrobeStage } from "./useWardrobeStage";
import { findSpotlight, focusableCostume, wardrobeSpotlight } from "./wardrobeSpotlight";
import { WardrobeStageFrame } from "./WardrobeStageFrame";
import { WardrobeIcon, WardrobeShuffle } from "./WardrobeNavIcons";
import { WardrobeUnlock } from "./WardrobeUnlock";

interface Props {
  value: string | undefined;
  stageControl?: ReactNode;
  stageSettings?: ReactNode;
  stageEnabled?: boolean | undefined;
  phoneMotion?: boolean | undefined;
  preferred?: readonly string[] | undefined;
  claims?: ReadonlyMap<string, string>;
  assigned?: string | undefined;
  occupied?: ReadonlySet<string> | undefined;
  onChoose: (id: string) => void;
  onClose?: (() => void) | undefined;
  onSettled?: ((full: boolean) => void) | undefined;
}

function keyStop(key: string, index: number, occupied?: ReadonlySet<string>): number | undefined {
  const count = costumes.length;
  const allows = (i: number): boolean => focusableCostume(i, occupied);
  if (key === "ArrowLeft") return findSpotlight(index - 1, -1, count, allows);
  if (key === "ArrowRight") return findSpotlight(index + 1, 1, count, allows);
  if (key === "Home") return findSpotlight(0, 1, count, allows);
  if (key === "End") return findSpotlight(count - 1, -1, count, allows);
  return undefined;
}

/** Plus, minus, and zero move the camera; returns whether the key was one of them. */
function zoomStage(
  event: KeyboardEvent<HTMLDivElement>,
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
): "selected" | "taken" | "available" | "locked" {
  if (!id) return "available";
  if (!canUseCharacter(id)) return "locked";
  if (occupied?.has(id)) return "taken";
  return !modal && id === value ? "selected" : "available";
}

/** Keep `c=<character>` in the address while the lobby turntable is browsing. */
function useUrlSpotlight(index: number | undefined, enabled: boolean): void {
  useEffect(() => {
    const id = index === undefined ? undefined : costumes[index]?.id;
    if (enabled && id && canUseCharacter(id)) writeUrlCostume(id);
  }, [index, enabled]);
}

function useSpotlightSelection(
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
  index: number | undefined,
  enabled: boolean | undefined,
  preview: "loading" | "ready" | "unavailable",
): boolean {
  return index !== undefined && (enabled === false || preview === "unavailable");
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
  const index = wardrobeSpotlight(browsed, [value, assigned, ...(preferred ?? [])], occupied);
  useEffect(() => {
    if (browsed !== undefined && !focusableCostume(browsed, occupied)) setIndex(undefined);
  }, [browsed, occupied]);
  // The connecting poster has no roster; don't turn its default into a linked preference.
  useUrlSpotlight(index, !onClose && (stageEnabled !== false || browsed !== undefined));
  function step(direction: number): void {
    if (index === undefined) return;
    const next = findSpotlight(index + direction, direction, costumes.length, (i) =>
      focusableCostume(i, occupied),
    );
    if (next !== undefined) setIndex(next);
  }
  return {
    index,
    setIndex,
    step,
    option: index === undefined ? undefined : costumes[index],
    live: stageEnabled !== false && index !== undefined,
    stageIndex: index ?? 0,
  };
}

function publishableSpotlight(
  stageEnabled: boolean | undefined,
  selection: string,
  close: (() => void) | undefined,
): boolean {
  return !close && stageEnabled !== false && selection === "available";
}

function unavailableCostumes(reserved?: ReadonlySet<string>): ReadonlySet<string> {
  return new Set([
    ...(reserved ?? []),
    ...specialCharacters.filter(({ id }) => !canUseCharacter(id)).map(({ id }) => id),
  ]);
}

function SpecialTag({ id, locked }: { id?: string | undefined; locked: boolean }) {
  if (!specialCharacter(id)) return null;
  return <small className="wardrobe-special">{locked ? "Locked" : "★ Special"}</small>;
}

function LockedCostume({ id, locked }: { id: string | undefined; locked: boolean }) {
  const character = locked ? specialCharacter(id) : undefined;
  return character ? <WardrobeUnlock key={character.id} character={character} /> : null;
}

// UI entry point composes the transport, input handlers, and responsive stage.
export default function CharacterTurntable({
  value,
  stageControl,
  stageSettings,
  stageEnabled,
  phoneMotion,
  preferred,
  claims,
  assigned,
  occupied: reserved,
  onChoose,
  onClose,
  onSettled,
}: Props): React.JSX.Element {
  const occupied = reserved;
  const { index, setIndex, step, option, live, stageIndex } = useWardrobeSpotlight({
    value,
    assigned,
    preferred,
    occupied,
    stageEnabled,
    onClose,
  });
  const [preview, setPreview] = useState<"loading" | "ready" | "unavailable">("loading");
  const onLever = useRef(shuffle);
  onLever.current = shuffle;
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const title = useId();
  const help = useId();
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

  const view = useWardrobeStage({
    enabled: live,
    phoneMotion,
    host,
    index: stageIndex,
    occupied,
    description: help,
    claims,
    onSettled,
    select: setIndex,
    status: setPreview,
    onLever,
  });

  useLayoutEffect(() => {
    if (index !== undefined) view.current?.aim(index);
  }, [index]);

  useEffect(() => {
    view.current?.setClaims(claims);
  }, [claims]);

  useSpotlightSelection(
    option?.id,
    publishableSpotlight(stageEnabled, selection, onClose),
    onChoose,
  );

  function apply(): void {
    if (selection !== "available" || !option) return;
    playCue("costume_claim", { gain: 0.35 });
    onChoose(option.id);
    onClose?.();
  }

  function keyboard(event: KeyboardEvent<HTMLDivElement>): void {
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
    const next = index === undefined ? undefined : keyStop(event.key, index, occupied);
    if (next === undefined) return;
    event.preventDefault();
    setIndex(next);
  }

  function shuffle(): void {
    if (index === undefined) return;
    const next = shuffleIndex(index, unavailableCostumes(occupied));
    if (next === index) return;
    view.current?.spinTo(next);
    setIndex(next);
  }

  function stagePreview(): typeof preview {
    return index === undefined ? "ready" : preview;
  }

  function canvasHost(): React.JSX.Element {
    return index === undefined ? (
      <p className="wardrobe-status" role="status">
        All characters are reserved.
      </p>
    ) : (
      <div className="wardrobe-canvas-host" ref={host} onKeyDown={keyboard} />
    );
  }

  function footer(): React.JSX.Element {
    return (
      <div className="wardrobe-footer">
        <div className="wardrobe-nav">
          <button
            type="button"
            className="secondary wardrobe-icon"
            aria-label="Previous character"
            title="Previous character"
            disabled={index === undefined}
            onClick={() => {
              step(-1);
            }}
          >
            <WardrobeIcon kind="left" />
          </button>
          <div className="wardrobe-caption" aria-live="polite" aria-atomic="true">
            <WardrobeName label={option?.label} />
            <SpecialTag id={option?.id} locked={selection === "locked"} />
            <WardrobeOwner name={owner} taken={selection === "taken"} />
          </div>
          <button
            type="button"
            className="secondary wardrobe-icon"
            aria-label="Next character"
            title="Next character"
            disabled={index === undefined}
            onClick={() => {
              step(1);
            }}
          >
            <WardrobeIcon kind="right" />
          </button>
          <WardrobeShuffle
            visible={showPosterShuffle(index, stageEnabled, preview)}
            onRandom={shuffle}
          />
        </div>
      </div>
    );
  }

  const content = (
    <>
      <h2 id={title} className="wardrobe-sr-only">
        Choose your character
      </h2>
      <WardrobeKeyboardHelp id={help} modal={Boolean(onClose)} />
      <WardrobeStageFrame
        preview={stagePreview()}
        stageControl={stageControl}
        stageSettings={stageSettings}
        posterIndex={preview === "ready" ? undefined : index}
        claims={claims}
      >
        {canvasHost()}
        <LockedCostume id={option?.id} locked={selection === "locked"} />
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
        <WardrobeConfirmation
          modal={Boolean(onClose)}
          label={option?.label}
          available={selection === "available"}
          onChoose={apply}
        />
      </WardrobeStageFrame>
      {footer()}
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
