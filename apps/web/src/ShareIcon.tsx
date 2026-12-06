/** A shared set of plain, single-color link actions. */
const paths = {
  share:
    "M12 15V3m-4 4 4-4 4 4M8 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2",
  copy: "M8 8h12v12H8zM16 4H4v12",
  done: "m5 12 4 4L19 6",
  email: "M3 5h18v14H3zM3 6l9 7 9-7",
  close: "m6 6 12 12M18 6 6 18",
};

export function ShareIcon({ icon }: { icon: keyof typeof paths }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[icon]} />
    </svg>
  );
}
