/** Compact character navigation and poster shuffle controls. */
const glyphs = {
  left: "m14 6-6 6 6 6",
  right: "m10 6 6 6-6 6",
  shuffle:
    "M4 7h2c4 0 5 10 10 10h4m-4-4 4 4-4 4M4 17h2c1 0 2-.6 3-1.7M14 8.7C15 7.6 16 7 17 7h3m-4-4 4 4-4 4",
};

export function WardrobeIcon({ kind }: { kind: keyof typeof glyphs }): React.JSX.Element {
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

export function WardrobeShuffle({
  visible,
  onRandom,
}: {
  visible: boolean;
  onRandom: () => void;
}): React.JSX.Element | null {
  if (!visible) return null;
  return (
    <button
      type="button"
      className="secondary wardrobe-icon wardrobe-shuffle"
      aria-label="Random character"
      title="Random character"
      onClick={onRandom}
    >
      <WardrobeIcon kind="shuffle" />
    </button>
  );
}
