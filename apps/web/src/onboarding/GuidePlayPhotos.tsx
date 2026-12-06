/** Close crops of the live game, captured from a real solo round at phone size. */
const photos = {
  aim: [
    {
      image: "tilt-up",
      label: "Tilt up to fly",
      alt: "The flight launcher faces the sky. A down arrow marks the grab handle.",
    },
    {
      image: "tilt-down",
      label: "Tilt down to dig",
      alt: "The camera looks down at the launcher and its compass. The manual grab handle points up.",
    },
  ],
  launch: [
    {
      image: "pull",
      label: "Pull for distance",
      alt: "The sling is stretched back and the live distance reads 10,725 miles.",
    },
    {
      image: "launch",
      label: "Let go. Tap Launch.",
      alt: "The loaded shot has a green Launch button below the sling.",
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
