/** Small, drawn reaction icons with one choice per person. */
import { useState } from "react";
import type { ReactionRoster } from "./chatReactions";
import { reactions, type Reaction } from "./reactionWire";

const labels: Record<Reaction, string> = { heart: "Love", laugh: "Laugh", acorn: "Acorn" };
const draw: Record<Reaction, string> = {
  heart: "M12 20 4.6 12.2a4.7 4.7 0 0 1 6.6-6.6l.8.8.8-.8a4.7 4.7 0 0 1 6.6 6.6L12 20Z",
  laugh:
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM7.7 9.6l1.5-1 1.5 1m2.6 0 1.5-1 1.5 1M8 13h8c0 2.4-1.6 4-4 4s-4-1.6-4-4Z",
  acorn:
    "M12 7c0-2.6 1.3-4 3-4m-9.5 9a6.5 6.5 0 1 1 13 0h-13Zm1 0c0 5.3 1.8 7.3 5.5 9 3.7-1.7 5.5-3.7 5.5-9",
};

function SymbolIcon({ kind }: { kind: Reaction | "add" }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true">
      <path
        d={
          kind === "add"
            ? "M12 3a9 9 0 1 0 9 9m-3-9v6m-3-3h6M8 13c.7 1.8 2 2.5 4 2.5s3.3-.7 4-2.5M8.5 10h.1m5 0h.1"
            : draw[kind]
        }
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ChatReactionButtons({
  roster,
  self,
  sender,
  choose,
}: {
  roster: ReactionRoster | undefined;
  self: string;
  sender: string;
  choose: (value: Reaction | null) => void;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const selected = roster?.get(self);
  const values = Array.from(roster?.values() ?? []);
  function pick(kind: Reaction): void {
    choose(selected === kind ? null : kind);
    setOpen(false);
  }
  return (
    <div className="gopher-text-reactions">
      {reactions.map((kind) => {
        const count = values.filter((value) => value === kind).length;
        if (!count && !open) return null;
        return (
          <button
            type="button"
            key={kind}
            aria-pressed={selected === kind}
            aria-label={labels[kind] + (count ? ` (${count.toString()})` : "")}
            onClick={() => {
              pick(kind);
            }}
          >
            <SymbolIcon kind={kind} />
            {count > 0 && <span>{count}</span>}
          </button>
        );
      })}
      <button
        type="button"
        aria-label={`React to ${sender}`}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <SymbolIcon kind="add" />
      </button>
    </div>
  );
}
