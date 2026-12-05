/** The bundled place shape and the compact row form each place catalog is written in. */
import type { GeoPoint } from "@gopher/engine";

export interface Place {
  id: string;
  name: string;
  /** City plus state or country, shown beneath the name. */
  locale?: string;
  point: GeoPoint;
}

/** One catalog row: id, name, locale, latitude (degrees north), longitude (degrees east). */
export type PlaceRow = readonly [
  id: string,
  name: string,
  locale: string,
  latitudeDeg: number,
  longitudeDeg: number,
];

/** Places from catalog rows, at the terrain surface. */
export function placesFrom(rows: readonly PlaceRow[]): Place[] {
  return rows.map(([id, name, locale, latitudeDeg, longitudeDeg]) => ({
    id,
    name,
    locale,
    point: { latitudeDeg, longitudeDeg, heightMeters: 0 },
  }));
}
