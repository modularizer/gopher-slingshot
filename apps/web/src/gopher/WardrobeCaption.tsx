/** Lightweight claim affordance and ownership hint beneath the 3D spotlight. */
export function WardrobeOwner({
  name,
  taken,
}: {
  name: string | undefined;
  taken: boolean;
}): React.JSX.Element | null {
  if (!name) return null;
  return (
    <small className="wardrobe-owner">
      {taken ? "Taken by " : ""}
      {name}
    </small>
  );
}

export function WardrobeName({ label }: { label: string | undefined }): React.JSX.Element {
  return <p>{label}</p>;
}

export function WardrobeConfirmation({
  modal,
  label,
  available,
  onChoose,
}: {
  modal: boolean;
  label: string | undefined;
  available: boolean;
  onChoose: () => void;
}): React.JSX.Element | null {
  if (!modal || !available) return null;
  return (
    <button
      type="button"
      className="wardrobe-checkmark"
      aria-label={`Lock in ${label ?? "costume"}`}
      title="Lock in this costume"
      onClick={onChoose}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m5 12 4 4L19 6" />
      </svg>
    </button>
  );
}

/** Accessible camera, carousel and selection help for both wardrobe presentations. */
export function WardrobeKeyboardHelp({ id, modal }: { id: string; modal: boolean }) {
  return (
    <p id={id} className="wardrobe-sr-only">
      Drag or use the arrow keys to spin. Tap a figure to bring it forward. Scroll, pinch, or press
      plus and minus to zoom; shift-drag or drag with two fingers to pan; double-click or press 0 to
      reset the view.{" "}
      {modal
        ? "The checkmark chooses the highlighted costume."
        : "The centered costume is selected automatically."}{" "}
      Use Space for a trick or R to pull the spin lever.
    </p>
  );
}
