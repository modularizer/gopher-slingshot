/** Bounded player picker for the round-standings composer. */
import { useDeferredValue, useMemo, useState } from "react";
import type { RoomPlayer } from "./room";
import { costumes } from "./gopher/costumes";
import { CostumePortrait } from "./RoomRoster";

export function SabotageAvatar({ costume, name }: { costume: string | undefined; name: string }) {
  const index = costumes.findIndex((outfit) => outfit.id === (costume ?? "classic"));
  const outfit = costumes[index];
  return (
    <span className="room-avatar sabotage-avatar" aria-hidden="true">
      <span>{name.slice(0, 1)}</span>
      {outfit && <CostumePortrait outfit={outfit} index={index} />}
    </span>
  );
}

const recipientsPerPage = 6;

function searchKey(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function RecipientChoices({
  targets,
  selected,
  onChoose,
}: {
  targets: RoomPlayer[];
  selected: string | undefined;
  onChoose: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const term = useDeferredValue(searchKey(query));
  const large = targets.length > recipientsPerPage;
  const { entries, counts } = useMemo(() => {
    const counts = new Map<string, number>();
    const entries = targets.map((player) => {
      const name = searchKey(player.name);
      counts.set(name, (counts.get(name) ?? 0) + 1);
      return { player, name };
    });
    return { entries, counts };
  }, [targets]);
  const matches = useMemo(
    () => (large && term ? entries.filter(({ name }) => name.includes(term)) : entries),
    [entries, large, term],
  );
  const pageCount = Math.ceil(matches.length / recipientsPerPage);
  const currentPage = Math.min(page, Math.max(0, pageCount - 1));
  const start = currentPage * recipientsPerPage;
  const pending = large && term !== searchKey(query);

  return (
    <>
      {large && (
        <input
          type="search"
          className="gag-o-gram-search"
          aria-label="Find a player"
          placeholder="Find a player"
          value={query}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            setPage(0);
          }}
        />
      )}
      <div
        className="gag-o-gram-recipients"
        role="group"
        aria-label="Choose a recipient"
        aria-busy={pending}
      >
        {matches.slice(start, start + recipientsPerPage).map(({ player, name }) => (
          <button
            type="button"
            key={player.id}
            aria-pressed={selected === player.id}
            disabled={pending}
            onClick={() => {
              onChoose(player.id);
            }}
          >
            <SabotageAvatar name={player.name} costume={player.costumeId} />
            <span>
              {player.name}
              {(counts.get(name) ?? 0) > 1 && <small> · {player.id.slice(-4)}</small>}
            </span>
          </button>
        ))}
        {matches.length === 0 && <p className="gag-o-gram-empty">No players found.</p>}
      </div>
      {pageCount > 1 && (
        <nav className="gag-o-gram-pages" aria-label="Recipient pages">
          <button
            type="button"
            aria-label="Previous players"
            disabled={!currentPage || pending}
            onClick={() => {
              setPage(currentPage - 1);
            }}
          >
            ‹
          </button>
          <span role="status">
            {start + 1}–{Math.min(start + recipientsPerPage, matches.length)} of{" "}
            {matches.length.toLocaleString()}
          </span>
          <button
            type="button"
            aria-label="Next players"
            disabled={currentPage + 1 >= pageCount || pending}
            onClick={() => {
              setPage(currentPage + 1);
            }}
          >
            ›
          </button>
        </nav>
      )}
    </>
  );
}
