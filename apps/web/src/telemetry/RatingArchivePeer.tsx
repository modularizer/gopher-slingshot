/** The collector archives the public rating samples an ordinary grid peer happens to hear. */
import { useEffect } from "react";
import type { RatingPublication } from "../playerProgress/ratingGridState";

type ArchiveBinding = (rows: readonly RatingPublication[]) => Promise<number>;

function archiveBinding(): ArchiveBinding | undefined {
  const value: unknown = Reflect.get(window, "__gopherRatingArchive");
  return typeof value === "function" ? (value as ArchiveBinding) : undefined;
}

export function RatingArchivePeer(): null {
  useEffect(() => {
    const archive = archiveBinding();
    if (!archive) return;
    const control = new AbortController();
    let pending = false;
    void Promise.all([import("../playerProgress/ratingGrid"), import("../onlinePresence")])
      .then(async ([{ connectRatingGrid }, { presenceId }]) => {
        if (control.signal.aborted) return;
        const id = presenceId(localStorage, Date.now(), "gopher-rating-grid-id-v1").slice(0, 12);
        await connectRatingGrid(
          id,
          control.signal,
          () => false,
          (rows: readonly RatingPublication[]) => {
            if (control.signal.aborted || pending) return;
            pending = true;
            void archive(rows)
              .catch(() => undefined)
              .finally(() => {
                pending = false;
              });
          },
        );
      })
      .catch(() => {
        // Rating persistence is optional and cannot interfere with telemetry.
      });
    return () => {
      control.abort();
    };
  }, []);
  return null;
}
