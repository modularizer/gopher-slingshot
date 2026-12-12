/** Make an existing score the profile entry point, without changing what the score means. */
import { createContext, useContext, type ReactNode } from "react";
import "./profileScore.css";

interface Profiles {
  canOpen: (id: string) => boolean;
  open: (id: string, trigger: HTMLButtonElement) => void;
  localId: string | undefined;
}

export const RoomProfiles = createContext<Profiles | undefined>(undefined);

export function useScoreProfile(id: string) {
  const profiles = useContext(RoomProfiles);
  return profiles?.canOpen(id) ? profiles : undefined;
}

export function ProfileScore({
  id,
  name,
  label,
  className,
  children,
}: {
  id: string;
  name: string;
  label: string;
  className?: string | undefined;
  children: ReactNode;
}) {
  const profile = useScoreProfile(id);
  if (!profile)
    return (
      <span className={className} aria-label={label}>
        {children}
      </span>
    );
  const title = profile.localId === id ? "My Gopher" : name + "’s profile";
  return (
    <button
      type="button"
      className={["profile-score", className].filter(Boolean).join(" ")}
      title={title}
      aria-haspopup="dialog"
      aria-label={title + " · " + label}
      onClick={(event) => {
        profile.open(id, event.currentTarget);
      }}
    >
      {children}
    </button>
  );
}
