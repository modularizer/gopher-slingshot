/** Miniature prop illustrations for the Gag-o-Gram. */
import type { SabotageKind } from "./roomSabotage";

/** Illustrate a prank or charm in the composer, receipt, and recipient credit. */
export function ItemIcon({ kind }: { kind: SabotageKind }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 36 36" className="sabotage-item-icon">
      {kind === "beam-noodles" && (
        <>
          <ellipse cx="17" cy="24" rx="12" ry="5" fill="#a4532d" />
          <path
            d="M6 23c6-8 10 5 17-3M7 25c3-7 13 2 17-6M10 18c8-8 11 8 19-9M13 17c4-9 11 8 16-10"
            fill="none"
            stroke="#ffd272"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="m28 5 5 5m-6-2 3 3"
            fill="none"
            stroke="#e9eff1"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </>
      )}
      {kind === "wet-cement" && (
        <>
          <path d="M10 15h16l-3 14H13Z" fill="#67778b" stroke="#c5d0d6" strokeWidth="1.5" />
          <ellipse cx="18" cy="15" rx="8" ry="3" fill="#ccd0c9" />
          <path
            d="M12 13c-2-9 14-9 12 0M12 16l4 5 5-3 3 4"
            fill="none"
            stroke="#b8cad4"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="28" cy="18" r="1.7" fill="#c5d0d6" />
          <circle cx="7" cy="21" r="1.3" fill="#a7afa8" />
        </>
      )}
      {kind === "coffee-gift" && (
        <>
          <ellipse cx="17.5" cy="28" rx="12" ry="3" fill="#986641" />
          <path
            d="M7 14h19l-2.6 10c-.4 2-1.8 3.2-4 3.2h-6.2c-2.2 0-3.8-1.2-4.2-3.2Z"
            fill="#e8d9b6"
          />
          <path d="M25 16h3.5c4.3 0 2.8 6.4-3.9 6.4" fill="none" stroke="#dfc79c" strokeWidth="2" />
          <ellipse cx="16.5" cy="14" rx="9.5" ry="2.7" fill="#614027" />
          <path
            d="M14 9c-4-2 3-4 0-7m6 8c-4-2 3-4 0-7"
            fill="none"
            stroke="#d7c4a8"
            strokeLinecap="round"
          />
        </>
      )}
      {kind === "teddy-gift" && (
        <>
          <ellipse cx="17.8" cy="23.8" rx="8.6" ry="8.9" fill="#c48c5b" />
          <circle cx="9.7" cy="7.4" r="3.6" fill="#b67c51" />
          <circle cx="25.8" cy="7.4" r="3.6" fill="#b67c51" />
          <ellipse cx="17.8" cy="13.1" rx="9.3" ry="8.2" fill="#d8a373" />
          <ellipse cx="17.9" cy="15.5" rx="4.7" ry="3.4" fill="#eed0a0" />
          <circle cx="14" cy="11.5" r="1.1" fill="#352a24" />
          <circle cx="21.7" cy="11.5" r="1.1" fill="#352a24" />
          <path d="M16 14.2c.9-1 2.8-1 3.6 0l-1.8 1.6Z" fill="#463327" />
          <ellipse cx="10.8" cy="27.8" rx="4.2" ry="3.6" fill="#c48c5b" />
          <ellipse cx="25" cy="27.8" rx="4.2" ry="3.6" fill="#c48c5b" />
        </>
      )}
      {kind === "goose-inspector" && (
        <>
          <path
            d="M11 26c-3-6 5-9 12-5l-4-7c-3-5 1-9 5-9 6 0 7 6 3 8l3 10c2 7-13 10-19 3Z"
            fill="#fff4dc"
          />
          <path d="m29 8 6 2-6 2Z" fill="#f29a36" />
          <circle cx="26" cy="8" r="1.2" fill="#252922" />
          <path d="M18 24h10l-2 6h-7Z" fill="#ffb64a" />
          <path d="M5 26h9v6H5Z" fill="#b07142" />
        </>
      )}
    </svg>
  );
}
