/** Verify the transpacific tutorial example using the game's own Earth geometry. */
import { aimAt, type GeoPoint } from "@gopher/engine";

export const sanFrancisco: GeoPoint = {
  latitudeDeg: 37.7749,
  longitudeDeg: -122.4194,
  heightMeters: 0,
};
export const tokyo: GeoPoint = { latitudeDeg: 35.6762, longitudeDeg: 139.6503, heightMeters: 0 };

export const tokyoHeading = Math.round(aimAt(sanFrancisco, tokyo).azimuthDeg);

export const newYork: GeoPoint = { latitudeDeg: 40.7128, longitudeDeg: -74.006, heightMeters: 0 };
export const perth: GeoPoint = { latitudeDeg: -31.9523, longitudeDeg: 115.8613, heightMeters: 0 };
export const capeTown: GeoPoint = { latitudeDeg: -33.9249, longitudeDeg: 18.4241, heightMeters: 0 };
export const sydney: GeoPoint = { latitudeDeg: -33.8688, longitudeDeg: 151.2093, heightMeters: 0 };
export const perthHeading = Math.round(aimAt(newYork, perth).azimuthDeg);
export const sydneyHeading = Math.round(aimAt(capeTown, sydney).azimuthDeg);
