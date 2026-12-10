/** The category step lives inside the course sheet, not in the game lobby. */
import { useEffect, useRef } from "react";
import { mixedTriviaId, triviaCategories } from "./places/triviaCategories";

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
            <strong>{name}</strong>
            <small>{ids.length} questions</small>
          </button>
        ))}
      </div>
    </div>
  );
}
