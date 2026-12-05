/** Named matching geographic origins for the bundled panorama scenes. */
import type { Place } from "./locations";

const origins: Place[] = [
  {
    id: "photo-colosseum",
    name: "Colosseum",
    locale: "Rome, Italy",
    point: {
      latitudeDeg: 41.8904,
      longitudeDeg: 12.4936,
      heightMeters: 0,
    },
  },
  {
    id: "photo-times-square",
    name: "Times Square",
    locale: "New York, New York",
    point: {
      latitudeDeg: 40.75812914282,
      longitudeDeg: -73.985453109817,
      heightMeters: 0,
    },
  },
  {
    id: "photo-shibuya-crossing",
    name: "Shibuya Crossing",
    locale: "Tokyo, Japan",
    point: {
      latitudeDeg: 35.6595096,
      longitudeDeg: 139.7001408,
      heightMeters: 0,
    },
  },
  {
    id: "photo-paris-hotel-de-ville",
    name: "Hôtel de Ville",
    locale: "Paris, France",
    point: {
      latitudeDeg: 48.856919749168,
      longitudeDeg: 2.3520090121478,
      heightMeters: 0,
    },
  },
];

export function featuredOrigin(id: string): Place | undefined {
  return origins.find((place) => place.id === id);
}

export function featuredOrigins(): readonly Place[] {
  return origins;
}
