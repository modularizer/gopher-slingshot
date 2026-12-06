/** Close crops of the live game, captured from a real solo round at phone size. */
const photos = {
  aim: [
    {
      image: "tilt-up",
      label: "Top edge up to fly",
      alt: "The flight launcher faces the sky. A down arrow marks the grab handle.",
    },
    {
      image: "tilt-down",
      label: "Top edge down to dig",
      alt: "The camera looks down at the launcher and its compass. The manual grab handle points up.",
    },
  ],
  launch: [
    {
      image: "pull",
      label: "Pull down",
      alt: "A yellow down arrow marks where to grab and pull the sling.",
    },
    {
      image: "launch",
      label: "Let go. Tap Launch.",
      alt: "The loaded shot shows its blue trajectory beam in the side view and a green Launch button marked 624 miles.",
    },
  ],
} as const;

export function GuidePlayPhotos({ kind }: { kind: keyof typeof photos }): React.JSX.Element {
  return (
    <div className="guide-photo-pair">
      {photos[kind].map(({ image, label, alt }) => (
        <figure className="guide-play-photo" key={image}>
          <img
            src={import.meta.env.BASE_URL + "guide/play-" + image + ".webp"}
            width={340}
            height={340}
            alt={alt}
          />
          <figcaption>{label}</figcaption>
        </figure>
      ))}
    </div>
  );
}
