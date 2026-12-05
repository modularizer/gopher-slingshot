/** Verify the transpacific tutorial example using the game's own Earth geometry. */
import { aimAt, type GeoPoint } from "@gopher/engine";

export const sanFrancisco: GeoPoint = {
  latitudeDeg: 37.7749,
  longitudeDeg: -122.4194,
  heightMeters: 0,
};
export const tokyo: GeoPoint = { latitudeDeg: 35.6762, longitudeDeg: 139.6503, heightMeters: 0 };

export const tokyoHeading = Math.round(aimAt(sanFrancisco, tokyo).azimuthDeg);
