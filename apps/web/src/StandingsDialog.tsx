/** A bounded, keyboard-scrollable list shared by round and final standings. */
import { useRef, useState, type ReactNode } from "react";

export function StandingsDialog({
  count,
  buttonClass,
  label,
  children,
  dialogClass = "",
}: {
  count: number;
  buttonClass: string;
  label: string;
  dialogClass?: string;
  children: (close: () => void) => ReactNode;
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={"secondary " + buttonClass}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={"All standings (" + count.toLocaleString() + ")"}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        className={"final-shot-dialog " + dialogClass}
        aria-label="All standings"
        onClose={() => {
          setOpen(false);
          button.current?.focus();
        }}
      >
        <header>
          <h2>All standings</h2>
          <form method="dialog">
            <button type="submit" className="secondary" aria-label="Close standings" autoFocus>
              ×
            </button>
          </form>
        </header>
        {open && (
          <div
            className="final-standings-scroll"
            tabIndex={0}
            role="region"
            aria-label="Ranked players"
          >
            {children(() => dialog.current?.close())}
          </div>
        )}
      </dialog>
    </>
  );
}
