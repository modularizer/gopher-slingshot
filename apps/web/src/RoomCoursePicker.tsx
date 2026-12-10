/** A tiny lobby control opens illustrated course cards. Selection stays in the same room. */
import { useId, useRef, useState } from "react";
import { dailyChallenge, utcDate } from "./dailyChallenge";
import { currentCityTargets, currentWorldTargets, gameOf, targetSets } from "./games";
import { chooseLobbyCourse, type DailyCourseKey } from "./lobbyCourse";
import { currentTriviaCategory } from "./places/triviaCategories";
import { RoomTriviaPicker } from "./RoomTriviaPicker";
import { parsePublicRoom } from "./publicLobby";
import type { RoomState } from "./room";
import "./roomCoursePicker.css";

const choices = [
  { id: "world", name: "Standard", note: "Cities and landmarks across continents" },
  { id: "cities", name: "Cities", note: "From Lagos to Medellín" },
  { id: "trivia", name: "Trivia", note: "Solve the clue, then take your shot" },
  { id: "daily", name: "Daily Challenge", note: "Today’s five shared shots" },
  { id: "stadiums", name: "Stadiums", note: "Big-league ballparks" },
  { id: "wonders", name: "World Wonders", note: "Landmarks worth the trip" },
  { id: "mountains", name: "Mountains", note: "Aim for the high country" },
  { id: "beaches", name: "Beaches", note: "Make a splash on the coast" },
] as const;
type CourseId = (typeof choices)[number]["id"];

const palettes: Record<CourseId, [sky: string, ground: string, line: string]> = {
  world: ["#163d59", "#4da084", "#c6f3cb"],
  cities: ["#273e65", "#9b9bca", "#f4d7a2"],
  trivia: ["#5a3451", "#c68471", "#fff0b4"],
  daily: ["#4d315d", "#a76583", "#ffdaa2"],
  stadiums: ["#103c3a", "#497f46", "#fddea1"],
  wonders: ["#593d2d", "#be8861", "#fff0b4"],
  mountains: ["#204358", "#66929a", "#d4f5f2"],
  beaches: ["#1b5368", "#ddad73", "#fff1bd"],
};

function CourseArt({ design }: { design: CourseId }): React.JSX.Element {
  const [sky, ground, line] = palettes[design];
  return (
    <svg
      className="course-art"
      viewBox="0 0 200 84"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path fill={sky} d="M0 0h200v84H0z" />
      <circle cx="154" cy="28" r="16" fill={line} opacity=".25" />
      <g fill={ground} stroke={line} strokeWidth="2">
        {design === "world" && (
          <>
            <circle cx="100" cy="54" r="48" />
            <path
              fill={sky}
              d="M60 38l19-9 8 6 12 2 7 10-8 8-17-4-9 5zm53 19 18-12 11 6-6 16-13 10-7-6z"
            />
            <path
              opacity=".5"
              fill="none"
              d="M58 57q42 20 84 0M100 7q-36 48 0 92m0-92q37 48 0 92"
            />
          </>
        )}
        {design === "cities" && (
          <path d="M28 75V50h25v-8h22V28h27v17h22V19h25v27h20v29zM35 58h12m13-7h12m12-14h10m40-8h9m-9 11h9m-9 11h9m8 7h12" />
        )}
        {design === "trivia" && (
          <>
            <circle cx="100" cy="44" r="29" />
            <path
              fill="none"
              strokeWidth="5"
              strokeLinecap="round"
              d="M89 34c0-14 26-14 24 1-1 6-9 7-11 14m0 10h.1"
            />
          </>
        )}
        {design === "daily" && (
          <>
            <path d="M0 75Q85 48 200 70v14H0z" />
            <rect x="78" y="16" width="46" height="52" rx="5" />
            <path
              fill="none"
              d="M78 31h46m-36-21v12m26-12v12m-14 19 3 8 9 1-7 6 2 9-7-5-7 5 2-9-7-6 9-1z"
            />
          </>
        )}
        {design === "stadiums" && (
          <>
            <path d="M17 38q83-28 166 0l-14 22q-69 26-138 0z" />
            <ellipse cx="100" cy="46" rx="53" ry="17" />
            <path d="m100 32 24 12-24 13-24-13zM47 37V17h15m90 20V17h-15" />
            <path opacity=".6" fill="none" d="M53 59q47 15 94 0" />
          </>
        )}
        {design === "wonders" && (
          <>
            <path stroke="none" d="M0 71q90-29 200-1v14H0z" />
            <path d="M51 69V43l20-15 45-6 30 8v39zM55 47q41-16 86-10M55 58q41-14 86-9" />
            <path fill="none" d="M65 66V55q7-9 13-3v12m9-2V48q7-9 13-3v14m13-1V44q7-9 13-3v14" />
          </>
        )}
        {design === "mountains" && (
          <>
            <path d="m0 78 59-56 23 22 26-34 43 44 22-10 27 29v11H0z" />
            <path fill={line} d="m59 22 19 19-17-4-9 7-11-4zm49-12 29 30-16-4-12 12-5-12-15 1z" />
            <path fill="none" opacity=".55" d="M0 82q96-31 200-12" />
          </>
        )}
        {design === "beaches" && (
          <>
            <path d="M0 45q72-13 117 16 33 21 83 7v16H0z" />
            <path
              d="M145 70q1-26-9-42m2 2q-15-12-27-2m26 2q-7-19-25-19m25 19q8-17 23-16m-20 17q16-10 30-2"
              fill="none"
              strokeWidth="3"
            />
            <path opacity=".65" fill="none" d="M0 55q55-11 98 12M0 62q42-9 74 5" />
          </>
        )}
      </g>
    </svg>
  );
}

function currentCourse(state: RoomState): { design: CourseId; label: string } {
  if (state.dailyCourse) return { design: "daily", label: "Daily Challenge" };
  const game = gameOf(state);
  const trivia = currentTriviaCategory(game.targets);
  if (trivia) return { design: "trivia", label: "Trivia · " + trivia.name };
  const target =
    game.targets === currentWorldTargets
      ? "world"
      : game.targets === currentCityTargets
        ? "cities"
        : game.targets;
  const preset = choices.find(({ id }) => id !== "daily" && id === target);
  if (preset) return { design: preset.id, label: preset.name };
  return {
    design: "world",
    label: targetSets.find(({ id }) => id === game.targets)?.name ?? "Custom course",
  };
}

export function RoomCoursePicker({
  state,
  onSettings,
}: {
  state: RoomState;
  onSettings: (state: RoomState) => void;
}): React.JSX.Element | null {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useId();
  const [today, setToday] = useState(() => utcDate(new Date()));
  const [choosingTrivia, setChoosingTrivia] = useState(false);
  const triviaCard = useRef<HTMLButtonElement>(null);
  if (parsePublicRoom(state.code)) return null;
  const selected = currentCourse(state);
  const todayCourse: DailyCourseKey = { date: today, number: 1 };
  const dailyTarget = dailyChallenge(today, 1).game.targets;
  const dailyName = targetSets.find(({ id }) => id === dailyTarget)?.name;
  function chooseCategory(id: string): void {
    onSettings(chooseLobbyCourse(state, id));
    dialog.current?.close();
  }
  function choose(id: CourseId): void {
    if (id === "trivia") {
      setChoosingTrivia(true);
      return;
    }
    const target = id === "world" ? currentWorldTargets : id === "cities" ? currentCityTargets : id;
    const next = chooseLobbyCourse(state, target, id === "daily" ? todayCourse : undefined);
    onSettings(next);
    dialog.current?.close();
  }
  return (
    <>
      <button
        type="button"
        className="course-trigger secondary"
        aria-label={`Course: ${selected.label}`}
        aria-haspopup="dialog"
        ref={trigger}
        onClick={() => {
          setToday(utcDate(new Date()));
          setChoosingTrivia(selected.design === "trivia");
          dialog.current?.showModal();
        }}
      >
        <CourseArt design={selected.design} />
        <span className="course-trigger-current">{selected.label}</span>
        <span className="course-chevron" aria-hidden="true">
          ⌄
        </span>
      </button>
      <dialog
        className="course-sheet"
        ref={dialog}
        aria-labelledby={title}
        onClose={() => trigger.current?.focus()}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className="course-sheet-inner">
          <header>
            <h3 id={title}>{choosingTrivia ? "Trivia categories" : "Choose a course"}</h3>
            <button
              type="button"
              className="secondary"
              aria-label="Close course picker"
              autoFocus
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
          </header>
          {choosingTrivia ? (
            <RoomTriviaPicker
              active={gameOf(state).targets}
              onSelect={chooseCategory}
              onBack={() => {
                setChoosingTrivia(false);
                requestAnimationFrame(() => triviaCard.current?.focus());
              }}
            />
          ) : (
            <div className="course-cards">
              {choices.map(({ id, name, note }) => {
                const active =
                  id === "daily"
                    ? selected.design === "daily" && state.dailyCourse?.date === today
                    : selected.design === id && (id === "trivia" || selected.label === name);
                return (
                  <button
                    key={id}
                    ref={id === "trivia" ? triviaCard : undefined}
                    type="button"
                    className="course-card"
                    aria-pressed={active}
                    onClick={() => {
                      choose(id);
                    }}
                  >
                    <CourseArt design={id} />
                    <span className="course-card-name">{name}</span>
                    <span className="course-card-note">
                      {id === "daily" && dailyName ? dailyName + " · 5 rounds" : note}
                    </span>
                    {active && (
                      <span className="course-current-mark" aria-hidden="true">
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
