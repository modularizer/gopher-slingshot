/** Spoken welcome and its always-readable caption. */
import { useEffect } from "react";
import { entranceCue, warmAudio } from "../audio/gameAudio";
import { SceneAudioToggle } from "../audio/SceneAudioToggle";
import { GuideWelcomeArt } from "./GuideWelcomeArt";

export function GuideGreeting({ announcing }: { announcing: boolean }): React.JSX.Element {
  useEffect(() => {
    warmAudio(["guide_continue"]);
    return entranceCue("guide_greeting", 0.64);
  }, []);
  useEffect(() => {
    if (!announcing) return;
    return entranceCue("guide_continue", 0.64);
  }, [announcing]);
  return (
    <>
      <figure className="guide-art guide-greeting-art">
        <GuideWelcomeArt />
        <SceneAudioToggle />
      </figure>
      <p className="guide-greeting-caption" aria-live="polite">
        {announcing
          ? "Okay, here goes!"
          : "Welcome to Gopher Slingshot! I’m Jerry. Want me to show you the ropes?"}
      </p>
    </>
  );
}
