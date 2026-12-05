/** Local-only access settings for an optional comparison against Mapillary. */
import { useRef, useState } from "react";
import { configureArrivalAccess, hasArrivalAccess, unlockArrivalAccess } from "./googleArrival";

export function GoogleArrivalSettings(): React.JSX.Element {
  const direct = useRef<HTMLInputElement>(null);
  const phrase = useRef<HTMLInputElement>(null);
  const [enabled, setEnabled] = useState(hasArrivalAccess);
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");
  function accept(): void {
    setEnabled(true);
    setNote("Google comparison enabled for this tab. No images are saved.");
  }
  async function unlock(): Promise<void> {
    const field = phrase.current;
    if (!field?.value) return;
    const pass = field.value;
    field.value = "";
    setPending(true);
    try {
      if (await unlockArrivalAccess(pass)) accept();
      else setNote("No unlock value is installed. Use your own key or run the setup script.");
    } catch {
      setNote("Could not unlock. Check the passphrase.");
    } finally {
      setPending(false);
    }
  }
  return (
    <details className="google-arrival-settings">
      <summary>Optional Google comparison</summary>
      <p>
        For private testing. Use only where Google’s terms permit. Google gets the shot’s arrival
        coordinates, and loads tiles only when substantially closer than Mapillary.
      </p>
      {enabled ? (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            configureArrivalAccess("");
            setEnabled(false);
            setNote("Google comparison off.");
          }}
        >
          Turn off Google comparison
        </button>
      ) : (
        <>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const candidate = direct.current?.value.trim();
              if (!candidate || !/^[\w-]{1,128}$/.test(candidate)) {
                setNote("Enter a valid test key.");
                return;
              }
              configureArrivalAccess(candidate);
              accept();
            }}
          >
            <label>
              Google test key{" "}
              <input ref={direct} type="password" autoComplete="off" maxLength={128} required />
            </label>
            <button type="submit" className="secondary" disabled={pending}>
              Use for this tab
            </button>
          </form>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void unlock();
            }}
          >
            <label>
              Unlock passphrase{" "}
              <input ref={phrase} type="password" autoComplete="off" maxLength={512} required />
            </label>
            <button type="submit" className="secondary" disabled={pending}>
              Unlock for this tab
            </button>
          </form>
        </>
      )}
      {note && <p role="status">{note}</p>}
    </details>
  );
}
