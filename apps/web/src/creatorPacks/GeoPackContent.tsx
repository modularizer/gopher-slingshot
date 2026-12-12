/** Verified geography and rules remain inert until somebody chooses to try them. */
import type { PackGeography } from "../../../../packages/asset-packs/geoContent";
import { hashSeed } from "../seededRandom";
import {
  courseConfiguration,
  presetConfiguration,
  presetSoloAddress,
  type PackCourseConfiguration,
} from "./geoCourse";
import type { LoadedBundle, LoadedPack } from "./readPack";
import "./geography.css";

function PlayCourse({
  title,
  detail,
  preset,
}: {
  title: string;
  detail: string;
  preset: PackCourseConfiguration;
}) {
  const url = presetSoloAddress(import.meta.env.BASE_URL, preset, hashSeed(JSON.stringify(preset)));
  return (
    <div className="creator-course">
      <div>
        <strong>{title}</strong>
        <small>{detail}</small>
      </div>
      <a href={url}>Play solo</a>
    </div>
  );
}

function GeographyMember({ member, bundle }: { member: LoadedPack; bundle: LoadedBundle }) {
  const { pack } = member;
  const content = pack.geography;
  const defaults = pack.settings;
  if (!content && !defaults) return null;
  const standalone =
    defaults && !content?.courses.length ? presetConfiguration(bundle.members, pack.id) : undefined;
  return (
    <section className="creator-geography">
      <h2>{pack.name}</h2>
      {standalone && (
        <PlayCourse title="Gameplay preset" detail="Standard world targets" preset={standalone} />
      )}
      {content?.courses.map((course) => {
        const preset = courseConfiguration(bundle.members, pack.id, course.id);
        return (
          preset && (
            <PlayCourse
              key={course.id}
              title={course.name}
              detail={`${(preset.game.rounds ?? 5).toString()} ${course.kind === "trivia" ? "trivia" : "city"} rounds`}
              preset={preset}
            />
          )
        );
      })}
      {content && <GeographyIndex content={content} />}
    </section>
  );
}

function GeographyIndex({ content }: { content: PackGeography }) {
  return (
    <>
      {content.cities.length > 0 && (
        <details>
          <summary>Cities ({content.cities.length})</summary>
          <ul>
            {content.cities.map((city) => (
              <li key={city.id}>
                {city.name}, {city.country}
              </li>
            ))}
          </ul>
        </details>
      )}
      {content.trivia.length > 0 && (
        <details>
          <summary>Preview questions ({content.trivia.length})</summary>
          <ul>
            {content.trivia.map((item) => (
              <li key={item.id}>{item.question}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

export function GeoPackContent({ bundle }: { bundle: LoadedBundle }) {
  return bundle.members.map((member) => (
    <GeographyMember key={member.pack.id} member={member} bundle={bundle} />
  ));
}
