/** The tech stack and the creator's account of directing the build by voice. */
import "./guideMakingOf.css";

const tools = [
  ["Interface", "React, TypeScript & Vite", "The controls, screens, and web build."],
  [
    "3D",
    "Blender → glTF → Three.js",
    "Blender is where the models and rigs were made. Three.js draws them in your browser.",
  ],
  [
    "Phone aiming",
    "Browser motion & location APIs",
    "Turn the phone to aim. On supported courses, the camera can provide the backdrop.",
  ],
  ["Audio", "Web Audio", "Music, effects, and gopher reactions."],
  [
    "Multiplayer",
    "RTChat, MQTT & WebRTC",
    "MQTT introduces the browsers. WebRTC carries game updates between them.",
  ],
  [
    "Hosting",
    "GitHub Pages & a service worker",
    "A static site, with cached assets for offline solo play after the first online load.",
  ],
] as const;

export function GuideMakingOf(): React.JSX.Element {
  return (
    <div className="guide-making-of">
      <section aria-label="How Torin directed the build">
        <blockquote>
          I haven’t read, written, or edited a single line of this game’s code.
        </blockquote>
        <p className="guide-maker-credit">Torin, creator</p>
        <ol className="guide-making-process">
          <li>
            <strong>I started with code I’d already written.</strong> Gopher builds on my pre-AI
            projects, including RTChat and earlier repos that laid the groundwork for how the game
            works.
          </li>
          <li>
            <strong>I gave technical directions by voice.</strong> I talked through how the game
            should work with agents including ChatGPT and Claude Code. The agents handled the code.
          </li>
          <li>
            <strong>Jerry began as a picture.</strong> ChatGPT generated character reference images,
            then used those images to design, build, and rig the Blender models.
          </li>
          <li>
            <strong>I played it and asked for changes.</strong> I told the agents what felt wrong,
            like how a gopher looked in the sling or where a phone control got in the way. Then I
            tried the next version.
          </li>
        </ol>
      </section>
      <section aria-label="Technologies behind the game">
        <h3>What runs the game</h3>
        <dl className="guide-maker-stack">
          {tools.map(([role, name, purpose]) => (
            <div key={role}>
              <dt>
                {role}
                <strong>{name}</strong>
              </dt>
              <dd>{purpose}</dd>
            </div>
          ))}
        </dl>
      </section>
      <a className="guide-maker-source" href="https://github.com/modularizer/gopher-slingshot">
        Browse the game’s source on GitHub
      </a>
    </div>
  );
}
