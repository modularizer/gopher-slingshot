/** The category step lives inside the course sheet, not in the game lobby. */
import { useEffect, useRef } from "react";
import { mixedTriviaId, triviaCategories } from "./places/triviaCategories";

const categoryIcons: Readonly<Record<string, { color: string; path: string }>> = {
  "trivia-mixed": {
    color: "#d4e8a2",
    path: "M3 7h3c4 0 5 10 9 10h5m-3-3 3 3-3 3M3 17h3c1 0 2-1 3-2m4-6c1-1 1-2 3-2h4m-3-3 3 3-3 3",
  },
  "trivia-capitals": { color: "#efc689", path: "M3 9h18L12 3 3 9Zm2 12h14M7 12v6m5-6v6m5-6v6" },
  "trivia-landmarks": {
    color: "#e8a995",
    path: "M3 21h18M5 21V9l4-4 3 3 3-3 4 4v12M9 21v-6a3 3 0 0 1 6 0v6",
  },
  "trivia-nature": {
    color: "#b1dda7",
    path: "m2 20 7-11 4 6 3-4 6 9H2Zm4-5 3 2 2-2m5-13v5m-2-2h4",
  },
  "trivia-history": {
    color: "#daba8e",
    path: "M6 3h12M6 21h12M7 3c0 5 2 6 5 9-3 3-5 4-5 9m10-18c0 5-2 6-5 9 3 3 5 4 5 9m-7-3h4",
  },
  "trivia-sports": {
    color: "#a8dce3",
    path: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-7 3c4 2 4 10 0 12M19 6c-4 2-4 10 0 12M3 12h18M12 3v18",
  },
  "trivia-culture": {
    color: "#e5b8e7",
    path: "M12 3a9 9 0 0 0 0 18c2 0 3-2 2-3-2-2 0-3 2-3h2c2 0 3-2 3-4 0-4-4-8-9-8ZM7 11h.01M9 7h.01M13 6h.01M17 9h.01",
  },
};

function CategoryIcon({ id }: { id: string }): React.JSX.Element | null {
  const icon = categoryIcons[id];
  if (!icon) return null;
  return (
    <svg
      aria-hidden="true"
      className="trivia-category-icon"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke={icon.color}
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icon.path} />
    </svg>
  );
}

export function RoomTriviaPicker({
  active,
  onSelect,
  onBack,
}: {
  active: string;
  onSelect: (id: string) => void;
  onBack: () => void;
}): React.JSX.Element {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), []);
  return (
    <div className="trivia-category-step">
      <button ref={back} className="secondary trivia-category-back" type="button" onClick={onBack}>
        ‹ Courses
      </button>
      <div className="trivia-categories">
        {triviaCategories.map(({ id, name, ids }) => (
          <button
            key={id}
            className="secondary trivia-category"
            data-mixed={id === mixedTriviaId}
            aria-pressed={active === id}
            type="button"
            onClick={() => {
              onSelect(id);
            }}
          >
            <CategoryIcon id={id} />
            <strong>{name}</strong>
            <small>{ids.length} questions</small>
          </button>
        ))}
      </div>
    </div>
  );
}
