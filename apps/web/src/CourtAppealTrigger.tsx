/** The standings action tunes in to an active hearing, or starts a new filing. */
import { createPortal } from "react-dom";
import type { RefObject } from "react";
import { GavelIcon } from "./CourtEvidencePicker";

interface LiveHearing {
  name: string;
  watch: () => void;
}

function buttonText(watch: LiveHearing | undefined, ownPending: boolean): string {
  if (watch) return `Watch ${watch.name}’s appeal`;
  return ownPending ? "View appeal" : "Appeal my score";
}

function AppealLabel({ watch, label }: { watch: LiveHearing | undefined; label: string }) {
  if (!watch) return <span>{label}</span>;
  return (
    <span className="appeal-watch-label" aria-hidden="true">
      <span>Watch&nbsp;</span>
      <span className="appeal-watch-name">{watch.name}</span>
      <span>’s appeal</span>
    </span>
  );
}

export function CourtAppealTrigger({
  button,
  file,
  canFile,
  ownPending,
  live,
  target,
}: {
  button: RefObject<HTMLButtonElement | null>;
  file: () => void;
  canFile: boolean;
  ownPending: boolean;
  live?: LiveHearing | undefined;
  target?: HTMLSpanElement | null | undefined;
}) {
  if (target === null || (!live && !canFile && !ownPending)) return null;
  const watch = ownPending ? undefined : live;
  const label = buttonText(watch, ownPending);
  const action = (
    <button
      className={
        watch ? "secondary appeal-trigger appeal-watch-button" : "secondary appeal-trigger"
      }
      aria-label={label}
      type="button"
      ref={button}
      onClick={watch?.watch ?? file}
    >
      <GavelIcon />
      <AppealLabel watch={watch} label={label} />
    </button>
  );
  return target ? createPortal(action, target) : action;
}
