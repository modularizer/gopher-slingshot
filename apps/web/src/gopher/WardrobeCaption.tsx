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

export function WardrobeCheckmark({
  label,
  available,
  onChoose,
}: {
  label: string | undefined;
  available: boolean;
  onChoose: () => void;
}): React.JSX.Element | null {
  if (!available) return null;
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
