/** Resolve stage assets from the game bundle, HTTP viewer or explicitly selected local files. */
export type StageAsset = (path: string) => string;

export const gameStageAsset: StageAsset = (path) => import.meta.env.BASE_URL + path;

/** The lobby and aim share these exact URLs and parsed-model cache entries. */
export const starterStageAsset: StageAsset = (path) =>
  gameStageAsset(path.replace(/^gopher\//, "wardrobe-starter/"));
