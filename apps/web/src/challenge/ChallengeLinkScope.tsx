/** Choose what the link, share sheet and QR code all point to. */
import "../roomQRCodes.css";

export function ChallengeLinkScope({
  finalOnly,
  select,
}: {
  finalOnly: boolean;
  select: (finalOnly: boolean) => void;
}): React.JSX.Element {
  return (
    <div className="room-qr-targets" role="group" aria-label="Challenge scope">
      <button
        type="button"
        className="secondary"
        aria-pressed={!finalOnly}
        onClick={() => {
          select(false);
        }}
      >
        Whole game
      </button>
      <button
        type="button"
        className="secondary"
        aria-pressed={finalOnly}
        onClick={() => {
          select(true);
        }}
      >
        Final shot
      </button>
    </div>
  );
}
