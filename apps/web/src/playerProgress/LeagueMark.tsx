/** A compact pennant mark for recurring Gopher groups. */
export function LeagueMark({ size = 20 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 21V4m0 1c4-4 8 4 14 0v10c-6 4-10-4-14 0" />
      <path
        d="M12 7.5l1 2.1 2.3.3-1.7 1.6.4 2.2-2-1-2 1 .4-2.2-1.6-1.6 2.2-.3z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}
