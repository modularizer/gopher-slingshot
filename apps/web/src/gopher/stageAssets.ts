/** Resolve stage assets from the game bundle, HTTP viewer or explicitly selected local files. */
import { replayRigPath } from "../replayRigPath";

export type StageAsset = (path: string) => string;

export const gameStageAsset: StageAsset = (path) => import.meta.env.BASE_URL + path;

/** The lobby and aim share these exact URLs and parsed-model cache entries. */
export const starterStageAsset: StageAsset = (path) =>
  gameStageAsset(path.replace(/^gopher\//, "wardrobe-starter/"));

/** Use the light body with full motion; outfits share the lobby's starter URL and cache. */
export const replayStageAsset: StageAsset = (path) =>
  path === "gopher/classic.glb" ? gameStageAsset(replayRigPath) : starterStageAsset(path);
