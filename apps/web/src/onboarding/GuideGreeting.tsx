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
    </>
  );
}
