/** Close-up screenshots from the actual phone game, with one action per caption. */
import { GuidePlayPhotos } from "./GuidePlayPhotos";

interface Visual {
  image: string;
  caption: string;
  alt: string;
}

const pictures: Record<string, readonly Visual[]> = {
  "custom-course": [
    {
      image: "build-room",
      caption: "In Build room, pick your start and target, then tap Create room.",
      alt: "Build a room controls for Launch from, Shoot at, rounds, shot mode, and compass.",
    },
  ],
  multiplayer: [
    {
      image: "invite-buttons",
      caption: "In a shared lobby, copy the room link or show your QR.",
      alt: "The room code and invite controls are across the top of the lobby.",
    },
    {
      image: "join-room",
      caption: "Paste the room code into the home screen, or scan the QR.",
      alt: "Room code field with a Join button and scanner button beside it.",
    },
  ],
  calibration: [
    {
      image: "compass-menu",
      caption: "Tap the compass while aiming, then choose Calibrate compass.",
      alt: "The expanded compass menu on the aiming screen.",
    },
    {
      image: "calibrate-compass",
      caption: "Start with a figure eight, away from metal. Then line up a real landmark.",
      alt: "Calibration’s Sensor step showing the figure-eight guide.",
    },
  ],
  "aiming-globe": [
    {
      image: "aim-globe",
      caption: "Open the globe while aiming. Drag to turn it or pinch to zoom.",
      alt: "The aiming globe shows the launch and target, with an optional path reveal on Easy.",
    },
  ],
  offline: [
    {
      image: "solo-options",
      caption: "In Build room, choose City spots and Just me, then tap Create room.",
      alt: "The solo room option is selected in the builder.",
    },
    {
      image: "drag-screen",
      caption: "Choose Drag screen in the lobby to play without phone motion.",
      alt: "The Aim with row shows Point phone and Drag screen.",
    },
  ],
  trivia: [
    {
      image: "trivia-categories",
      caption: "Tap the current course, then Trivia. Pick a category or Mixed.",
      alt: "Trivia category picker with Mixed and six themed packs.",
    },
    {
      image: "trivia-clue",
      caption: "Take your shot at the answer. The game reveals the place afterward.",
      alt: "The aim screen shows a Natural Wonders question instead of the place name.",
    },
  ],
};

const assets = import.meta.env.BASE_URL + "guide/faq/";

export function topicThumbnail(id: string): string | undefined {
  const image = pictures[id]?.[0]?.image;
  return id === "launch-dig"
    ? import.meta.env.BASE_URL + "guide/play-tilt-down.webp"
    : image
      ? assets + image + ".webp"
      : undefined;
}

export function GuideTopicVisuals({ id }: { id: string }): React.JSX.Element | null {
  if (id === "launch-dig") {
    return (
      <>
        <GuidePlayPhotos kind="aim" />
        <GuidePlayPhotos kind="launch" />
      </>
    );
  }
  const images = pictures[id];
  if (!images) return null;
  return (
    <div className="guide-faq-visuals">
      {images.map(({ image, caption, alt }, index) => (
        <figure key={image}>
          <img src={assets + image + ".webp"} loading="lazy" decoding="async" alt={alt} />
          <figcaption>
            {images.length > 1 && <span aria-hidden="true">{index + 1}</span>}
            {caption}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
