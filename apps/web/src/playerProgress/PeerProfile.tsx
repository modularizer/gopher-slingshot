/** Public room profile plus the viewer’s locally recorded head-to-head matches. */
import { useState } from "react";
import { useRoomRatings } from "./roomRatings";
import type { RoomPlayer, RoomState } from "../room";
import { gearCatalog } from "./rewards";
import { ratingSections, type RatingSection, type SharedCategory } from "./ratingCategories";
import { PlayerRatingIcon } from "./PlayerRatingIcon";
import { TrailMedal } from "./TrailMedal";
import { SharedMatchHistory } from "./SharedMatchHistory";

const labels: Record<RatingSection, string> = {
  game: "Game",
  distance: "Range",
  type: "Shot type",
  hemisphere: "Hemisphere",
  continent: "Continent",
};
const number = new Intl.NumberFormat();

function CategoryRatings({ categories }: { categories: readonly SharedCategory[] }) {
  const [picked, pick] = useState<RatingSection>();
  const available = ratingSections.filter((section) =>
    categories.some(([key]) => key.startsWith(section + ":")),
  );
  const selected = picked && available.includes(picked) ? picked : available[0];
  if (!selected) return null;
  return (
    <section className="peer-profile-categories" aria-label="Category ratings">
      <div className="peer-profile-chips" role="group" aria-label="Rating category">
        {available.map((section) => (
          <button
            key={section}
            type="button"
            aria-pressed={selected === section}
            onClick={() => {
              pick(section);
            }}
          >
            {labels[section]}
          </button>
        ))}
      </div>
      <ul>
        {categories
          .filter(([key]) => key.startsWith(selected + ":"))
          .map(([key, value]) => (
            <li key={key}>
              <span>{key.slice(key.indexOf(":") + 1)}</span>
              <b>{number.format(value)}</b>
            </li>
          ))}
      </ul>
    </section>
  );
}

function PeerAchievements({
  collection,
  shared,
}: {
  collection: (typeof gearCatalog)[number][];
  shared: boolean;
}) {
  return (
    <section aria-label="Achievements" className="peer-profile-awards">
      <b>Achievements</b>
      {collection.length ? (
        <ul>
          {collection.map((badge) => (
            <li key={badge.id} title={badge.name}>
              <TrailMedal icon={badge.id} />
              <span>{badge.name}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>{shared ? "No badges earned yet." : "No achievements shared yet."}</p>
      )}
    </section>
  );
}

export default function PeerProfile({
  code,
  player,
  phase,
}: {
  code: string;
  player: RoomPlayer;
  phase: RoomState["phase"];
}) {
  const { profiles, peers } = useRoomRatings(code, undefined, phase);
  const profile = profiles.get(player.id);
  const legacy = peers.get(player.id);
  const rating = profile?.rating ?? legacy?.rating;
  const shots = profile?.shots ?? legacy?.shots ?? 0;
  const collection = gearCatalog.filter(({ id }) => profile?.achievements.includes(id));
  return (
    <div className="peer-profile">
      <div className="peer-profile-overall">
        <span>Skill rating</span>
        {rating === undefined ? (
          <small>Not shared yet</small>
        ) : (
          <PlayerRatingIcon rating={rating} shots={shots} />
        )}
      </div>
      {profile && <CategoryRatings categories={profile.categories} />}
      <PeerAchievements collection={collection} shared={Boolean(profile)} />
      <SharedMatchHistory peerId={player.id} peerName={player.name} />
    </div>
  );
}
