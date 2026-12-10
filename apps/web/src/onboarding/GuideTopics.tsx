/** Optional, linkable walkthroughs at the end of the quick-start guide. */
import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";
import { GuideTopicVisuals, topicThumbnail } from "./GuideTopicVisuals";
import { GuideMakingOf } from "./GuideMakingOf";
import "./guideTopics.css";

interface Topic {
  title: string;
  note: string;
  steps: readonly ReactNode[];
  footer?: ReactNode;
}

const customTargetsExample = `const places = [
  { name: "Space Needle", lat: 47.6205, lng: -122.3493 },
  { name: "The Alamo", lat: 29.4259, lng: -98.4861 }
];
const bytes = new TextEncoder().encode(JSON.stringify(places));
const targets = btoa(String.fromCharCode(...bytes))
  .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
console.log("cities/" + targets + "/2/easy/MY-COURSE");`;

function CustomTargetHelp(): React.JSX.Element {
  return (
    <details className="guide-topic-extra">
      <summary>Advanced: use your own target coordinates</summary>
      <p>
        There’s no target editor in the builder yet. Run the example below to make a room path.
        Replace the sample names and coordinates with up to ten places, then append the printed path
        to the game’s home address.
      </p>
      <pre>{customTargetsExample}</pre>
      <p>Anyone with the link can read those coordinates. Don’t put private locations in it.</p>
    </details>
  );
}

function ConnectionArt(): React.JSX.Element {
  return (
    <svg
      className="guide-topic-connection"
      viewBox="0 0 360 154"
      role="img"
      aria-label="Each browser exchanges setup messages with the MQTT broker. WebRTC carries the game between browsers."
    >
      <path
        d="M59 66V39h65m112 0h65v27"
        fill="none"
        stroke="#a2cab7"
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />
      <path d="m118 35 6 4-6 4m124-8-6 4 6 4" fill="none" stroke="#a2cab7" strokeWidth="1.5" />
      <rect x="124" y="20" width="112" height="38" rx="9" fill="#2e5042" stroke="#83b19b" />
      <text x="180" y="43" textAnchor="middle">
        MQTT handshake
      </text>
      <rect x="9" y="67" width="100" height="39" rx="9" fill="#214438" stroke="#83b19b" />
      <rect x="251" y="67" width="100" height="39" rx="9" fill="#214438" stroke="#83b19b" />
      <text x="59" y="91" textAnchor="middle">
        Your browser
      </text>
      <text x="301" y="91" textAnchor="middle">
        Friend’s browser
      </text>
      <path
        d="M61 114v16h238v-16m-6 5 6-5 6 5m-238 0-6-5-6 5"
        fill="none"
        stroke="#d3f3a8"
        strokeWidth="2"
      />
      <rect x="110" y="118" width="140" height="25" rx="8" fill="#142f28" />
      <text x="180" y="135" textAnchor="middle" className="guide-topic-rtc-label">
        WebRTC game data
      </text>
    </svg>
  );
}

const topics = {
  "launch-dig": {
    title: "Launch or dig",
    note: "Aim, lock in the shot, and fire.",
    steps: [
      <>With phone aim, point the top edge up to launch or down to dig.</>,
      <>
        Pull down for a launch or up for a dig. Release to lock your aim, then tap Launch or Dig.
      </>,
    ],
  },
  trivia: {
    title: "Play Trivia",
    note: "Solve the clue, then shoot at the answer.",
    steps: [
      <>In the lobby, tap the course, then Trivia and a category.</>,
      <>Aim for the place that answers the question. The result reveals it after the shot.</>,
    ],
  },
  "custom-course": {
    title: "Make your own course",
    note: "Choose targets, rounds, and a launch spot.",
    steps: [
      <>
        Open <strong>Build a room…</strong> on the home screen, or <strong>Build room</strong> in
        the lobby.
      </>,
      <>
        Pick <strong>Launch from</strong>, <strong>Shoot at</strong>, <strong>Rounds</strong> and
        difficulty. Tap <strong>Create room</strong>.
      </>,
      <>
        For a shared custom start, pick <strong>City spots</strong> when building the room. Then use{" "}
        <strong>Settings → Launch origin → Coordinates and map</strong>. Open{" "}
        <strong>Pick a point on the map</strong>, or type coordinates, then tap{" "}
        <strong>Set virtual origin</strong>.
      </>,
      <>
        Try a ready-made course instead: tap the <strong>course picker</strong> in the lobby and
        choose a card.
      </>,
    ],
    footer: <CustomTargetHelp />,
  },
  multiplayer: {
    title: "Play with friends",
    note: "Create, share, or join a room.",
    steps: [
      <>
        Use <strong>Swipe to play</strong> to make a room, or choose{" "}
        <strong>Private (random code)</strong> in <strong>Build a room…</strong>.
      </>,
      <>
        In the lobby header, tap <strong>Share room link</strong>, <strong>Copy room link</strong>{" "}
        or the room QR icon. Send the link or show the QR to your friends.
      </>,
      <>
        Just recommending the game? Tap <strong>Share game</strong> on the home screen or in lobby
        settings. Choose the homepage for friends who want to start their own room, or the room
        invite to play together.
      </>,
      <>
        Joining? Open the link, or enter the code under <strong>Room code</strong> and tap{" "}
        <strong>Join</strong>. The QR scanner sits beside it.
      </>,
      <>
        Pick your gophers. When everyone’s in, tap <strong>Start game</strong>.
      </>,
    ],
  },
  calibration: {
    title: "Fix a drifting compass",
    note: "Calibrate phone aim against real landmarks.",
    steps: [
      <>
        With phone aim on, open the bottom-right <strong>Compass</strong> menu and tap{" "}
        <strong>Calibrate compass…</strong>.
      </>,
      <>
        Under <strong>1 · Sensor</strong>, sweep the phone through a figure eight. Step away from
        magnets or large metal objects.
      </>,
      <>
        In <strong>2 · Landmarks</strong>, double-tap your spot on the map, then{" "}
        <strong>Next</strong>. Tap a faraway object you can see, then <strong>Next</strong> again.
      </>,
      <>
        Point the phone’s top edge at it, flat and screen up. Tap <strong>Capture flat</strong>.
        Hold the phone upright, re-aim, and tap <strong>Capture now</strong>.
      </>,
      <>
        Tap <strong>Add another</strong> to use a landmark in a different direction, or{" "}
        <strong>Finish</strong> to apply the correction.
      </>,
    ],
  },
  "aiming-globe": {
    title: "Use the aiming globe",
    note: "Find the target and see how the shot curves.",
    steps: [
      <>
        During aiming, tap the <strong>globe icon</strong> near the compass. Look for{" "}
        <strong>Launch</strong> and <strong>Target</strong>.
      </>,
      <>Drag to rotate. Pinch or scroll to zoom. On a keyboard, use arrows and +/−.</>,
      <>
        On <strong>Easy</strong>, use <strong>Reveal optimal path</strong> to see the suggested
        heading and distance. On <strong>Medium</strong>, you can explore but not reveal.{" "}
        <strong>Hard</strong> and <strong>Expert</strong> hide the aiming globe.
      </>,
    ],
  },
  offline: {
    title: "Play offline or aim by hand",
    note: "A solo room without network or phone aiming.",
    steps: [
      <>Open the game online once so this browser can save it for offline play.</>,
      <>
        In <strong>Build a room…</strong>, choose <strong>City spots</strong> under{" "}
        <strong>Launch from</strong> and <strong>Just me (offline)</strong> under{" "}
        <strong>Who can join</strong>. Tap <strong>Create room</strong>.
      </>,
      <>
        To aim without sensors, drag the scenery. On a phone, the compass menu can switch to{" "}
        <strong>Aim by hand instead</strong> when that option is shown.
      </>,
    ],
  },
  connection: {
    title: "How multiplayer connects",
    note: "What the broker does, and what the browsers do.",
    steps: [
      <>
        <strong>Find each other:</strong> By default, RTChat’s public MQTT broker passes offers,
        answers, and connection candidates between browsers in the same room.
      </>,
      <>
        <strong>Play:</strong> WebRTC data channels carry game events. Each browser keeps and
        rebuilds the room state; there’s no dedicated game-state server.
      </>,
      <>
        <strong>Can’t connect?</strong> Check the room link and try another network. STUN helps
        browsers find a route; a deployment can configure TURN as a relay when a direct route is
        blocked.
      </>,
    ],
  },
  "making-of": {
    title: "How this was made",
    note: "The game's origin, artwork, and technology.",
    steps: [],
    footer: <GuideMakingOf />,
  },
} satisfies Record<string, Topic>;

export type GuideTopic = keyof typeof topics;
const topicIds = Object.keys(topics) as GuideTopic[];

export function initialGuideTopic(search = globalThis.location.search): GuideTopic | undefined {
  const value = new URLSearchParams(search).get("help");
  return topicIds.find((id) => id === value);
}

export function guideTopicHref(topic?: GuideTopic): string {
  return `${import.meta.env.BASE_URL}street-view-lab/guide.html?help=${topic ?? "faq"}`;
}

function follow(event: MouseEvent<HTMLAnchorElement>, action: () => void): void {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.shiftKey
  )
    return;
  event.preventDefault();
  action();
}

function TopicIndex({ onTopic }: { onTopic: (topic: GuideTopic) => void }): React.JSX.Element {
  return (
    <ul className="guide-topic-list">
      {topicIds.map((id) => {
        const photo = topicThumbnail(id);
        return (
          <li key={id}>
            <a
              href={guideTopicHref(id)}
              data-illustrated={Boolean(photo)}
              onClick={(event) => {
                follow(event, () => {
                  onTopic(id);
                });
              }}
            >
              {photo && <img src={photo} alt="" loading="lazy" width={68} height={48} />}
              <span>
                <strong>{topics[id].title}</strong>
                <small>{topics[id].note}</small>
              </span>
              <span aria-hidden="true">›</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function TopicSteps({ steps, illustrated }: { steps: readonly ReactNode[]; illustrated: boolean }) {
  if (!steps.length) return null;
  const list = (
    <ol className="guide-topic-steps">
      {steps.map((step, index) => (
        <li key={index}>{step}</li>
      ))}
    </ol>
  );
  return illustrated ? (
    <details className="guide-topic-extra">
      <summary>Written steps</summary>
      {list}
    </details>
  ) : (
    list
  );
}

export function GuideTopics({
  topic,
  onTopic,
  onBack,
}: {
  topic?: GuideTopic | undefined;
  onTopic: (topic: GuideTopic | undefined) => void;
  onBack: () => void;
}): React.JSX.Element {
  const current: Topic | undefined = topic ? topics[topic] : undefined;
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  useEffect(() => {
    heading.current?.focus();
  }, [topic]);
  return (
    <section className="guide-topics" data-topic={topic} aria-labelledby={headingId}>
      <nav className="guide-topic-path" aria-label="Guide navigation">
        {current ? (
          <a
            href={guideTopicHref()}
            onClick={(event) => {
              follow(event, () => {
                onTopic(undefined);
              });
            }}
          >
            ← All help topics
          </a>
        ) : (
          <button type="button" className="secondary" onClick={onBack}>
            ← Quick guide
          </button>
        )}
      </nav>
      <h2 id={headingId} tabIndex={-1} ref={heading}>
        {current?.title ?? "More help"}
      </h2>
      {current ? (
        <>
          {topic === "connection" && <ConnectionArt />}
          {topic && <GuideTopicVisuals id={topic} />}
          <TopicSteps steps={current.steps} illustrated={Boolean(topic && topicThumbnail(topic))} />
          {current.footer}
        </>
      ) : (
        <TopicIndex onTopic={onTopic} />
      )}
    </section>
  );
}
