/** Small portrait rendered from the observer seat's actual rig and fitted glasses mesh. */
import "./observerPortrait.css";

export function ObserverPortrait(): React.JSX.Element {
  return (
    <img
      className="observer-portrait"
      src={import.meta.env.BASE_URL + "characters/observer-portrait.webp"}
      alt=""
      width={144}
      height={144}
      decoding="async"
    />
  );
}
