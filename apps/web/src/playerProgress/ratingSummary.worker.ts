/** Only a small aggregate leaves this worker; expensive shot reconstruction stays off the UI thread. */
import { achievementFacts } from "./achievements";
import { gearCatalog } from "./rewards";
import { readShotRows } from "./historyDb";
import { calculateProgress } from "./progressSource";
import { collectCategories } from "./ratingCategories";
import { summarizeRatingDetails } from "./ratingDetails";

self.addEventListener("message", (event: MessageEvent<Map<string, string>>) => {
  void readShotRows()
    .then((rows) => {
      for (const [key, raw] of event.data) if (!rows.has(key)) rows.set(key, raw);
      const progress = calculateProgress(rows);
      const { rating, all } = progress;
      const categories = collectCategories(progress);
      const facts = achievementFacts(progress.shots, { multiplayer: false, voice: false });
      const achievements = gearCatalog
        .filter((badge) => badge.count(progress, facts) >= badge.goal)
        .map(({ id }) => id);
      self.postMessage({
        achievements,
        rating,
        shots: all.shots,
        details: { ...summarizeRatingDetails(all), ...(categories.length > 0 && { categories }) },
      });
    })
    .catch(() => {
      self.postMessage(null);
    });
});
