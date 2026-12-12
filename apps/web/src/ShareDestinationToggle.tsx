/** The same room and homepage options for links, native sharing, and QR codes. */
import "./roomQRCodes.css";

export function ShareDestinationToggle({
  homepage,
  setHomepage,
}: {
  homepage: boolean;
  setHomepage: (homepage: boolean) => void;
}): React.JSX.Element {
  return (
    <div className="room-qr-targets" role="group" aria-label="Share destination">
      <button
        type="button"
        className="secondary"
        aria-pressed={!homepage}
        onClick={() => {
          setHomepage(false);
        }}
      >
        This room
      </button>
      <button
        type="button"
        className="secondary"
        aria-pressed={homepage}
        onClick={() => {
          setHomepage(true);
        }}
      >
        Game homepage
      </button>
    </div>
  );
}
