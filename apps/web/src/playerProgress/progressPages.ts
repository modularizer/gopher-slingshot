/** One set of names for My Gopher navigation and its section heading. */
export const progressTabs = [
  ["goals", "Goals"],
  ["trophies", "Wardrobe"],
  ["stats", "Shotbook"],
  ["games", "Games"],
  ["leagues", "Leagues"],
  ["packs", "Packs"],
] as const;
export type Page = (typeof progressTabs)[number][0];
