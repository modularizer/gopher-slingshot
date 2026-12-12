/** Offline geography questions keyed by destination ID. Show the question before the shot, not the destination. */
import { customDestinationPrefix, resolveCustomTrivia } from "../customPlaces";
import { categoryTriviaQuestion } from "./triviaCategories";

const cluesByRegion: readonly Readonly<Record<string, string>>[] = [
  {
    // Africa
    cairo: "Which surviving Wonder of the Ancient World was built as a tomb for Pharaoh Khufu?",
    "mt-kilimanjaro":
      "Which mountain's snow inspired the title of an Ernest Hemingway short story?",
    "mt-table": "Which famously flat-topped mountain gets a cloud cover nicknamed the tablecloth?",
    "victoria-falls":
      "Which waterfall is known as “The Smoke That Thunders” and was named for a reigning queen by David Livingstone?",
    "lake-victoria":
      "Which tropical lake, the world's largest by surface area, was named for a nineteenth-century queen?",
    "park-serengeti":
      "Which national park, whose name is often translated as “endless plains,” is famed for immense migrating wildebeest herds?",
    // Rally organizer: https://www.dakar.com/en/historical/chapter-1
    "city-dakar":
      "Which capital hosted the finish of the inaugural Thierry Sabine desert rally in 1979 and lent the race its name?",
    // African Union: https://au.int/en/visit-au-headquarters
    "city-addis-ababa": "In which capital was Haile Selassie crowned emperor in 1930?",
    "city-nairobi":
      "In which capital can you visit Karen Blixen's former farmhouse and see wild lions in a national park the same day?",
  },
  {
    // South America
    rio: "Which giant Art Deco statue of Jesus stands with its arms stretched wide?",
    "machu-picchu":
      "Which mountaintop Inca citadel features the Intihuatana stone and the Temple of the Sun?",
    "iguazu-falls":
      "Which network of waterfalls plunges into a U-shaped chasm nicknamed Devil's Throat?",
    "lake-titicaca":
      "On which high-altitude lake did the Uros people build floating islands out of reeds?",
    "mt-aconcagua":
      "Which of the Seven Summits is almost 7,000 meters tall and was first climbed by Matthias Zurbriggen?",
    "city-brasilia":
      "Which capital was planned by Lúcio Costa and filled with civic buildings designed by Oscar Niemeyer?",
    "city-quito":
      "In which capital is La Compañía de Jesús, a Jesuit church famed for its gold-covered Baroque interior?",
    "city-montevideo": "Which capital hosted the first men's FIFA World Cup final, in 1930?",
    "city-lima":
      "Which capital's Larco Museum displays a large collection of pre-Columbian ceramics in a former mansion?",
  },
  {
    // North America
    sf: "Which suspension bridge, opened in 1937, is famously painted International Orange?",
    "city-ottawa":
      "Which capital's Parliament Hill is topped by the Peace Tower, built as a memorial to the First World War?",
    "chichen-itza":
      "Which Maya site is home to El Castillo, the pyramid famous for a serpent-shaped equinox shadow?",
    "niagara-falls": "Over which waterfall group did Annie Edson Taylor go in a barrel in 1901?",
  },
  {
    // Asia
    "mt-fuji": "Which volcano towers over the scene in Hokusai's print The Great Wave?",
    "taj-mahal": "Which white marble mausoleum did Shah Jahan build in memory of Mumtaz Mahal?",
    // Petra Development and Tourism Region Authority: https://www.visitpetra.jo/en/Location/25
    petra:
      "Which rose-colored monument carved into a cliff played the temple of the Holy Grail in Indiana Jones and the Last Crusade?",
    "angkor-wat":
      "Which sprawling temple with five central towers was built under King Suryavarman II?",
  },
  {
    // Europe
    paris: "Which iron tower was built for the 1889 World's Fair?",
    rome: "Which amphitheater was built by the Flavian emperors and hosted gladiator contests?",
    stonehenge:
      "Which prehistoric monument features a ring of massive upright stones topped by horizontal lintels, and a Heel Stone just outside it?",
  },
  {
    // Oceania
    sydney:
      "Which performing arts venue designed by Jørn Utzon has a roof of white, sail-like shells?",
    uluru: "Which vast sandstone monolith is also known as Ayers Rock?",
  },
];

export const triviaClues: Readonly<Record<string, string>> = Object.fromEntries(
  cluesByRegion.flatMap((clues) => Object.entries(clues)),
);

export const triviaGroups: readonly (readonly string[])[] = cluesByRegion.map((clues) =>
  Object.keys(clues),
);
export const triviaIds: string[] = triviaGroups.flat();

export function getTriviaQuestion(modeId: string, targetId: string): string | undefined {
  if (modeId.startsWith(customDestinationPrefix)) return resolveCustomTrivia(targetId)?.clue;
  return modeId === "trivia"
    ? (triviaClues[targetId] ?? "No clue available for this destination.")
    : categoryTriviaQuestion(modeId, targetId);
}
