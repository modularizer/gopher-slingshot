/** Spoken welcome and its always-readable caption. */
import { useEffect } from "react";
import { entranceCue } from "../audio/gameAudio";
import { SceneAudioToggle } from "../audio/SceneAudioToggle";
import { GuideWelcomeArt } from "./GuideWelcomeArt";

export function GuideGreeting(): React.JSX.Element {
  useEffect(() => entranceCue("guide_greeting", 0.64), []);
  return (
    <>
      <figure className="guide-art guide-greeting-art">
        <GuideWelcomeArt />
        <SceneAudioToggle />
      </figure>
      <p className="guide-greeting-caption">
        Welcome to Gopher Slingshot! I’m Jerry. Want me to show you the ropes?
      </p>
      <details className="guide-device-note">
        <summary>Phone permissions</summary>
        <p>Tap Allow when asked, or open Device setup in the lobby.</p>
        <ul>
          <li>
            <strong>Motion:</strong> aim by moving your phone.
          </li>
          <li>
            <strong>Location:</strong> only for courses that start where you are.
          </li>
          <li>
            <strong>Camera:</strong> aim with the world around you.
          </li>
        </ul>
      </details>
    </>
  );
}
