/** Reporting labels for known destination catalog entries; never infer continent from raw GPS. */
import { placeById } from "../places/catalog";
import { worldMixGroups } from "../places/worldMix";
import { triviaGroups } from "../places/triviaClues";
import { triviaCategories, mixedTriviaId } from "../places/triviaCategories";
import { triviaRegions } from "../places/triviaRow";
import { stateCapitols } from "../places/capitolsUs";
import { landmarksUs } from "../places/landmarksUs";
import { baseball } from "../places/sportsBaseball";
import { football } from "../places/sportsFootball";

const names: Record<string, string> = {
  africa: "Africa",
  asia: "Asia",
  europe: "Europe",
  oceania: "Oceania",
  northAmerica: "North America",
  southAmerica: "South America",
  "north-america": "North America",
  "south-america": "South America",
};

const continentalTags = new Map<string, string>();
for (const { region, ids } of worldMixGroups)
  for (const id of ids) continentalTags.set(id, names[region] ?? "Unclassified");
const trivia = triviaCategories.find(({ id }) => id === mixedTriviaId);
for (const groups of [triviaGroups, trivia?.groups ?? []]) {
  groups.forEach((ids, index) => {
    const region = triviaRegions[index];
    if (region) for (const id of ids) continentalTags.set(id, names[region] ?? "Unclassified");
  });
}
for (const { id } of [...stateCapitols, ...landmarksUs, ...baseball, ...football])
  continentalTags.set(id, id === "cap-hi" ? "Oceania" : "North America");

const catalogLocales: Record<string, readonly string[]> = {
  "North America":
    "Canada|Mexico|United States|USA|British Columbia|Ontario|Quebec|Alberta|California|Oregon|Washington|Colorado|Arizona|Nevada|Utah|New York|Illinois|Texas|Florida|Massachusetts|Pennsylvania|New Jersey|Maine|South Carolina|North Carolina|Alaska|New Mexico|Wyoming|Montana|U.S. Virgin Islands|Cuba|Puerto Rico|Haiti|Dominican Republic|The Bahamas|Bahamas|Jamaica|Bermuda|Grand Cayman|Turks and Caicos|Costa Rica|Guatemala|Belize|Panama".split(
      "|",
    ),
  "South America":
    "Argentina|Bolivia|Brazil|Chile|Colombia|Ecuador|Paraguay|Peru|Uruguay|Venezuela|Suriname|Guyana".split(
      "|",
    ),
  Europe:
    "Spain|England|Wales|Scotland|United Kingdom|Ireland|Northern Ireland|Germany|Italy|France|Belgium|Netherlands|Portugal|Greece|Croatia|Switzerland|Austria|Poland|Czech Republic|Czechia|Hungary|Romania|Norway|Sweden|Finland|Iceland|Denmark|Ukraine|Albania|Slovenia|Slovakia|Estonia|Latvia|Lithuania|Serbia|Malta|Monaco|Luxembourg".split(
      "|",
    ),
  Africa:
    "Morocco|Egypt|Tunisia|Algeria|Libya|Nigeria|Tanzania|Kenya|Ghana|Senegal|Uganda|Rwanda|Zambia|Zimbabwe|South Africa|Angola|Namibia|Botswana|Ethiopia|Madagascar|Mauritius|Seychelles|Mozambique".split(
      "|",
    ),
  Asia: "Japan|China|Taiwan|Hong Kong|South Korea|North Korea|Korea|India|Pakistan|Bangladesh|Nepal|Sri Lanka|Bhutan|Thailand|Singapore|Malaysia|Vietnam|Cambodia|Myanmar|Indonesia|Philippines|Laos|Mongolia|Jordan|Israel|United Arab Emirates|UAE|Qatar|Saudi Arabia|Oman|Bahrain|Maldives".split(
    "|",
  ),
  Oceania:
    "Australia|New Zealand|Fiji|Samoa|Tonga|Vanuatu|Hawaii|French Polynesia|New Caledonia|Tasmania|Victoria|New South Wales|Queensland|Western Australia|South Australia|Northern Territory".split(
      "|",
    ),
  Antarctica: ["Antarctica"],
};
const byLocale = new Map(
  Object.entries(catalogLocales).flatMap(([region, locales]) =>
    locales.map((locale) => [locale, region] as const),
  ),
);

/** Author tags win, then a known locale suffix. Leave unknown/custom targets unclassified. */
export function targetContinent(targetId: string): string {
  const explicit = continentalTags.get(targetId);
  if (explicit) return explicit;
  const locale = placeById(targetId)?.locale?.split(",").at(-1)?.trim();
  return (locale && byLocale.get(locale)) || "Unclassified";
}
