/** Region pools for the versioned world and city courses; old course IDs are unchanged. */
import { newWorldCityGroups } from "./newWorldCities";

export const worldMixId = "world-mix";
export const citiesMixId = "cities-mix";

const cityCenters = {
  africa: [
    "city-cairo",
    "city-rabat",
    "city-tunis",
    "city-dakar",
    "city-accra",
    "city-abuja",
    "city-addis-ababa",
    "city-nairobi",
    "city-luanda",
    "city-pretoria",
  ],
  southAmerica: [
    "city-bogota",
    "city-caracas",
    "city-quito",
    "city-lima",
    "city-la-paz",
    "city-brasilia",
    "city-santiago",
    "city-buenos-aires",
    "city-montevideo",
    "city-asuncion",
  ],
  asia: [
    "city-tokyo",
    "city-hanoi",
    "city-seoul",
    "city-beijing",
    "city-ulaanbaatar",
    "city-dhaka",
    "city-kathmandu",
    "city-new-delhi",
    "city-jakarta",
    "city-manila",
    "city-bangkok",
    "city-amman",
    "city-doha",
    "city-kuala-lumpur",
    "city-singapore",
  ],
  oceania: ["city-canberra", "city-wellington"],
  northAmerica: [
    "nyc",
    "city-mexico-city",
    "city-ottawa",
    "city-washington",
    "city-havana",
    "city-panama",
    "city-kingston",
    "city-san-jose",
  ],
  europe: [
    "city-london",
    "city-dublin",
    "city-paris",
    "city-lisbon",
    "city-berlin",
    "city-rome",
    "city-warsaw",
    "city-athens",
    "city-oslo",
    "city-reykjavik",
    "city-kyiv",
    "city-prague",
  ],
} satisfies Record<keyof typeof newWorldCityGroups, string[]>;

const regionalLandmarks = {
  africa: ["cairo", "victoria-falls", "vac-marrakech", "vac-zanzibar", "vac-cape-town"],
  southAmerica: ["rio", "machu-picchu", "iguazu-falls", "obelisco", "vac-cusco"],
  asia: [
    "tokyo",
    "great-wall",
    "taj-mahal",
    "petra",
    "angkor-wat",
    "burj-khalifa",
    "petronas-towers",
  ],
  oceania: ["sydney", "sky-tower", "uluru", "vac-cairns", "vac-queenstown"],
  northAmerica: ["dc", "sf", "chichen-itza", "niagara-falls", "angel-of-independence", "cn-tower"],
  europe: [
    "paris",
    "rome",
    "london",
    "sagrada-familia",
    "meteora",
    "brandenburg-gate",
    "belem-tower",
  ],
} satisfies Record<keyof typeof newWorldCityGroups, string[]>;

const regions = ["africa", "southAmerica", "asia", "oceania", "northAmerica", "europe"] as const;
export type MixRegion = (typeof regions)[number];

function placesByRegion(includeLandmarks: boolean) {
  return regions.map((region) => ({
    region,
    ids: [
      ...cityCenters[region],
      ...newWorldCityGroups[region].map(({ id }) => id),
      ...(includeLandmarks ? regionalLandmarks[region] : []),
    ],
  }));
}

export const worldMixGroups = placesByRegion(true);
export const citiesMixGroups = placesByRegion(false);

export function mixGroups(modeId: string) {
  if (modeId === worldMixId) return worldMixGroups;
  if (modeId === citiesMixId) return citiesMixGroups;
  return undefined;
}
