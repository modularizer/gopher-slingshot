/** A paired phone sends aim and launch input without taking a room seat. */
import { useEffect, useRef, useState } from "react";
import { launchElevationFromTilt } from "./rangeIntent";
import { AimCompass } from "./AimCompass";
import { PhonePullPad } from "./PhonePullPad";
import { useDeviceAim } from "./useDeviceAim";
import { LaunchPrivacyChoices } from "./LaunchPrivacySettings";
import { launchPrivacy } from "./publicLaunchPrivacy";
import { readDeviceOrigin } from "./deviceOrigin";
import { connectPhoneController, type PhoneControllerPeer } from "./phoneControllerPeer";
import { newControllerId, type ControllerAim } from "./phoneControllerWire";
import { roomPath } from "./roomRouting";
import "./phoneController.css";

const initial = { heading: 0, elevation: 38, power: 0, fire: false };
const statusText = {
  connecting: "Connecting to the display…",
  paired: "Paired with display.",
  unavailable: "Could not connect. Check your connection and scan a new code if needed.",
};
type Status = keyof typeof statusText;

function useController(token: string) {
  const [status, setStatus] = useState<Status>("connecting");
  const peer = useRef<PhoneControllerPeer | undefined>(undefined);

  useEffect(() => {
    const id = newControllerId();
    let abandoned = false;
    let paired = false;
    function hello(): void {
      if (!paired) peer.current?.send({ kind: "hello" });
    }
    const retry = window.setInterval(hello, 850);
    void connectPhoneController({
      role: "phone",
      token,
      id,
      receive({ message }) {
        if (abandoned || message.kind !== "paired" || message.to !== id) return;
        paired = true;
        setStatus("paired");
      },
      connected: hello,
      disconnected() {
        if (abandoned) return;
        paired = false;
        setStatus("connecting");
      },
    })
      .then((session) => {
        if (abandoned) session.close();
        else {
          peer.current = session;
          hello();
        }
      })
      .catch(() => {
        if (!abandoned) setStatus("unavailable");
      });
    return () => {
      abandoned = true;
      window.clearInterval(retry);
      peer.current?.close();
      peer.current = undefined;
    };
  }, [token]);

  return {
    status,
    send: (input: ControllerAim): void => {
      if (status === "paired") peer.current?.send({ kind: "aim", ...input });
    },
    sendOrigin: (originId: string): void => {
      if (status === "paired")
        peer.current?.send({ kind: "origin", originId, launchPrivacy: launchPrivacy() });
    },
  };
}

function PhoneLocation({ sendOrigin }: { sendOrigin: (id: string) => void }): React.JSX.Element {
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  async function send(): Promise<void> {
    setPending(true);
    try {
      const { place, accuracyMeters } = await readDeviceOrigin();
      sendOrigin(place.id);
      const accuracy = accuracyMeters > 0 ? ` (±${accuracyMeters.toString()} m)` : "";
      setStatus(
        `Location sent to your display${accuracy}. It is used when the room allows personal origins.`,
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Location unavailable.");
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <p>
        Your paired display receives this phone’s location to judge shots. This also sets what other
        players see in public games on that display.
      </p>
      <LaunchPrivacyChoices />
      <button type="button" className="secondary" disabled={pending} onClick={() => void send()}>
        {pending ? "Getting location…" : "Use this phone’s location"}
      </button>
      {status && <p role="status">{status}</p>}
    </>
  );
}

export default function PhoneController({
  token,
  code,
  allowLocation,
}: {
  token: string;
  code: string;
  allowLocation: boolean;
}): React.JSX.Element {
  const [{ heading, elevation, power }, setAim] = useState<ControllerAim>(initial);
  const last = useRef(initial);
  const { status, send, sendOrigin } = useController(token);

  function update(partial: Partial<ControllerAim>): void {
    const next = { ...last.current, ...partial, fire: false };
    last.current = next;
    setAim(next);
    send(next);
  }
  const aim = useDeviceAim(({ heading, elevation }) => {
    update({
      heading,
      elevation: launchElevationFromTilt(last.current.elevation, elevation),
    });
  });
  function manual(change: Partial<ControllerAim>): void {
    aim.disable();
    update(change);
  }
  function toggleMotion(): void {
    if (aim.enabled) aim.disable();
    else void aim.enable();
  }

  return (
    <main className="phone-controller">
      <h1>Gopher controller</h1>
      <p className="phone-controller-code">Room {code}</p>
      <p role="status" className="phone-controller-status" data-status={status}>
        {statusText[status]}
      </p>
      <section
        className="phone-play-controls"
        aria-label="Launch controls"
        inert={status !== "paired"}
      >
        <AimCompass
          heading={heading}
          elevation={elevation}
          onAim={(value, tilt) => {
            manual({ heading: value, elevation: tilt });
          }}
        />
        {elevation >= 0 && (
          <PhonePullPad
            pull={power}
            onPull={(value) => {
              update({ power: value });
            }}
          />
        )}
        {(elevation < 0 || power > 0) && (
          <button
            type="button"
            className="phone-fire"
            onClick={() => {
              send({ ...last.current, fire: true });
            }}
          >
            {elevation < 0 ? "Dig" : "Launch"}
          </button>
        )}
        <button type="button" className="secondary" onClick={toggleMotion}>
          {aim.enabled ? "Aim by dragging" : "Aim with phone"}
        </button>
        <p className="phone-motion-message" role="status">
          {aim.status}
        </p>
        {allowLocation && (
          <details>
            <summary>Launch location</summary>
            <PhoneLocation sendOrigin={sendOrigin} />
          </details>
        )}
      </section>
      <p>For flight, pull sets the requested distance. The room screen shows miles.</p>
      <a className="phone-room-return" href={roomPath(import.meta.env.BASE_URL, code)}>
        Open room as a player instead
      </a>
    </main>
  );
}
