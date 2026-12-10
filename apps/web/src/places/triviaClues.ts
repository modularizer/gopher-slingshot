/** Offline geography questions keyed by destination ID. Show the question before the shot, not the destination. */
import { categoryTriviaQuestion } from "./triviaCategories";

const cluesByRegion: readonly Readonly<Record<string, string>>[] = [
  {
    // Africa
    cairo: "Which of the three main pyramids at Giza was built for Pharaoh Khufu?",
    "mt-kilimanjaro": "Which mountain in Tanzania is the highest peak in Africa?",
    "mt-table": "Which flat-topped mountain towers over Cape Town?",
    "victoria-falls": "Which waterfall on the Zambezi straddles Zambia and Zimbabwe?",
    "lake-victoria": "Which great lake is shared by Uganda, Kenya and Tanzania?",
    "park-serengeti":
      "Which Tanzanian national park is famous for the great wildebeest migration to Kenya's Maasai Mara?",
    // Rally organizer: https://www.dakar.com/en/historical/chapter-1
    "city-dakar":
      "Which capital of Senegal gave its name to the original Paris-to-Senegal desert rally?",
    // African Union: https://au.int/en/visit-au-headquarters
    "city-addis-ababa": "Which Ethiopian capital hosts the headquarters of the African Union?",
    "city-nairobi": "Which city is the capital of Kenya?",
  },
  {
    // South America
    rio: "Which statue stands with arms outstretched atop Corcovado in Rio de Janeiro?",
    "machu-picchu": "Which Inca citadel in Peru sits on a ridge high above the Urubamba River?",
    "iguazu-falls":
      "Which waterfalls straddle Argentina and Brazil and include a cascade called Devil's Throat?",
    "lake-titicaca": "Which high-altitude lake straddles Peru and Bolivia?",
    "mt-aconcagua": "Which Argentine mountain is the highest peak in the Andes?",
    "city-brasilia": "Which purpose-built city replaced Rio de Janeiro as Brazil's capital?",
    "city-quito": "Which Andean capital is Ecuador's seat of government?",
    "city-montevideo": "Which capital sits on the Uruguayan shore of the Río de la Plata?",
    "city-lima": "Which city is the capital of Peru?",
  },
  {
    // North America
    sf: "Which orange-red suspension bridge links San Francisco to Marin County?",
    "city-ottawa": "Which city is Canada's capital, rather than Toronto or Montréal?",
    "chichen-itza": "Which Maya site in the Yucatán is home to the pyramid called El Castillo?",
    "niagara-falls":
      "Which waterfalls lie between Lake Erie and Lake Ontario on the Canada–U.S. border?",
  },
  {
    // Asia
    "mt-fuji": "Which near-symmetrical volcano is the highest mountain in Japan?",
    "taj-mahal":
      "Which white marble mausoleum in Agra did Shah Jahan build in memory of Mumtaz Mahal?",
    // Petra Development and Tourism Region Authority: https://www.visitpetra.jo/en/Location/25
    petra:
      "Which rose-colored, rock-cut monument greets visitors at the end of Jordan’s Siq gorge?",
    "angkor-wat": "Which Cambodian temple appears on the country's flag?",
  },
  {
    // Europe
    paris: "Which iron tower in Paris was built for the 1889 World's Fair?",
    rome: "Which amphitheater in Rome was built by the Flavian emperors and hosted gladiator contests?",
    stonehenge: "Which prehistoric stone circle stands on Salisbury Plain in England?",
  },
  {
    // Oceania
    sydney: "Which performing arts venue on Sydney Harbour has a roof of white, sail-like shells?",
    uluru: "Which sandstone monolith in central Australia is also known as Ayers Rock?",
  },
];

export const triviaClues: Readonly<Record<string, string>> = Object.fromEntries(
  cluesByRegion.flatMap((clues) => Object.entries(clues)),
);

export const triviaGroups: readonly (readonly string[])[] = cluesByRegion.map((clues) =>
  Object.keys(clues),
);
export const triviaIds: string[] = triviaGroups.flat();

export const getTriviaQuestion = (modeId: string, targetId: string): string | undefined =>
  modeId === "trivia"
    ? (triviaClues[targetId] ?? "No clue available for this destination.")
    : categoryTriviaQuestion(modeId, targetId);
