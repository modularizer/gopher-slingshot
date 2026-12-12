/** Delivery status and controls for private gameplay statistics. */
import { useState, useSyncExternalStore } from "react";
import { pinnedOwnerConfigured } from "../feedback/ownerEnvelope";
import {
  hasHistoryEnrollment,
  historyEndpoint,
  privateHistoryDelivery,
  subscribePrivateHistoryDelivery,
  rememberHistoryEnrollment,
  subscribeHistoryEnrollment,
  validateHistoryEnrollment,
} from "./privateHistory";

export function PrivateHistorySettings({
  reporting,
}: {
  reporting: boolean;
}): React.JSX.Element | null {
  if (!historyEndpoint) return null;
  return pinnedOwnerConfigured ? (
    <PinnedHistoryStatus reporting={reporting} />
  ) : (
    <LegacyHistorySettings reporting={reporting} />
  );
}

function PinnedHistoryStatus({ reporting }: { reporting: boolean }): React.JSX.Element {
  const delivery = useSyncExternalStore(subscribePrivateHistoryDelivery, privateHistoryDelivery);
  return (
    <section aria-label="Private gameplay statistics">
      <h3>Private gameplay statistics</h3>
      <p>
        Gameplay events and diagnostics go only to the game’s collector. If you use device location
        to play, it may share a U.S. county or state based on a point shifted at least 20 miles on
        your device. That area does not update when you travel. No coordinates, names, or room
        links. Turn off Share basic telemetry to stop sharing.
      </p>
      <p role="status">
        {!reporting
          ? "Sharing is off."
          : delivery === "saved"
            ? "Collector received this browser’s history."
            : delivery === "enrollment-required"
              ? "The collector is running an older version. No history was saved."
              : delivery === "unreachable"
                ? "No confirmed receipt from the collector."
                : delivery === "storage-unavailable"
                  ? "This browser couldn’t save an anonymous install ID."
                  : "Waiting for the collector to confirm receipt."}
      </p>
    </section>
  );
}

function LegacyHistorySettings({ reporting }: { reporting: boolean }): React.JSX.Element {
  const enrolled = useSyncExternalStore(subscribeHistoryEnrollment, hasHistoryEnrollment);
  const delivery = useSyncExternalStore(subscribePrivateHistoryDelivery, privateHistoryDelivery);
  const [key, setKey] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [checking, setChecking] = useState(false);
  async function enable(): Promise<void> {
    setChecking(true);
    const accepted = (await validateHistoryEnrollment(key)) && rememberHistoryEnrollment(key);
    setInvalid(!accepted);
    if (accepted) setKey("");
    setChecking(false);
  }
  return (
    <section aria-label="Private playtest history">
      <h3>Private playtest history</h3>
      <p>
        For invited testers. Shares this browser’s play sessions and error codes with the collector
        operator, not the public dashboard. No names, room links, or GPS.
      </p>
      <LegacyDeliveryStatus reporting={reporting} enrolled={enrolled} delivery={delivery} />
      {enrolled ? (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            rememberHistoryEnrollment("");
          }}
        >
          Stop private history
        </button>
      ) : (
        <>
          <label>
            Playtest key
            <input
              type="password"
              autoComplete="off"
              maxLength={128}
              value={key}
              onChange={(event) => {
                setKey(event.currentTarget.value);
              }}
            />
          </label>
          <button
            type="button"
            className="secondary"
            disabled={!key || !reporting || checking}
            onClick={() => {
              void enable();
            }}
          >
            Enable private history
          </button>
          {invalid && (
            <p role="status">
              The collector didn’t accept this key. Check it or ask the playtest organizer.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function LegacyDeliveryStatus({
  reporting,
  enrolled,
  delivery,
}: {
  reporting: boolean;
  enrolled: boolean;
  delivery: ReturnType<typeof privateHistoryDelivery>;
}): React.JSX.Element | null {
  if (!reporting) return enrolled ? <p>Paused because gameplay statistics are off.</p> : null;
  if (!enrolled) return <p>Not sharing yet.</p>;
  return <p role="status">{legacyStatus(delivery)}</p>;
}

function legacyStatus(delivery: ReturnType<typeof privateHistoryDelivery>): string {
  switch (delivery) {
    case "saved":
      return "Collector received this browser’s history.";
    case "enrollment-required":
      return "The collector rejected this enrollment. Stop private history and reopen a current invite.";
    case "unreachable":
      return "No confirmed receipt from the collector. Ask the organizer to check that it’s running and this game is up to date.";
    case "storage-unavailable":
      return "This browser couldn’t save a private install ID. Try outside private browsing.";
    default:
      return "Waiting for the collector to confirm receipt.";
  }
}
