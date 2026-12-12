/** Visual groups and direct help actions inside the expanded settings only. */
import type { ReactNode } from "react";
import { useOpenGuide } from "./onboarding/GuideEntry";

const paths = {
  course: "M3 19 9 9l4 6 3-5 5 9H3ZM8 4h.01",
  timer: "M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 9v4l2 2M10 2h4",
  globe: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3a18 18 0 0 1 0 18 18 18 0 0 1 0-18Z",
  aim: "M12 3v4m0 10v4M3 12h4m10 0h4m-3 0a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z",
  pin: "M19 9a7 7 0 0 0-14 0c0 5 7 12 7 12s7-7 7-12Zm-5 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  microphone: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-3 0h6",
  photo: "M3 5h18v14H3zm0 12 5-5 4 4 3-3 6 5M16 9h.01",
  lab: "M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8",
  update: "M20 9a8 8 0 1 0 0 6M20 4v5h-5",
  support: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 4h.01",
  guide: "M12 6C9 3 6 3 3 4v14c3-1 6-1 9 2 3-3 6-3 9-2V4c-3-1-6-1-9 2Zm0 0v14",
};

export function SettingsWell({
  title,
  icon,
  children,
}: {
  title: string;
  icon: keyof typeof paths;
  children: ReactNode;
}): React.JSX.Element {
  return (
    <section className="settings-well">
      <h4>
        <SettingsGlyph icon={icon} />
        {title}
      </h4>
      <div className="settings-well-body">{children}</div>
    </section>
  );
}

function SettingsGlyph({ icon }: { icon: keyof typeof paths }): React.JSX.Element {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[icon]} />
    </svg>
  );
}

/** Open the same first-run guide or jump straight to its illustrated FAQ. */
export function SettingsHelp(): React.JSX.Element {
  const open = useOpenGuide();
  return (
    <div className="settings-guide">
      <button
        className="secondary settings-guide-action"
        type="button"
        aria-haspopup="dialog"
        onClick={(event) => open?.(event.currentTarget, "guide")}
      >
        <SettingsGlyph icon="guide" />
        <span>
          <strong>How to play</strong>
          <small>Watch the tour or learn step by step.</small>
        </span>
        <span aria-hidden="true">›</span>
      </button>
      <button
        className="secondary settings-guide-action"
        type="button"
        aria-haspopup="dialog"
        onClick={(event) => open?.(event.currentTarget, "faq")}
      >
        <SettingsGlyph icon="support" />
        <span>
          <strong>FAQ</strong>
          <small>Find illustrated answers by topic.</small>
        </span>
        <span aria-hidden="true">›</span>
      </button>
    </div>
  );
}
