/** Resolve stage assets from the game bundle, HTTP viewer or explicitly selected local files. */
export type StageAsset = (path: string) => string;

export const gameStageAsset: StageAsset = (path) => import.meta.env.BASE_URL + path;
