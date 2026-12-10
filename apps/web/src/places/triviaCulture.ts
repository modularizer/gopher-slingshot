/** Arts and culture clues with world-space targets at the venues or cities named in the answers. */
import type { TriviaRow } from "./triviaRow";

export const cultureTrivia = [
  // Africa
  // https://zeitzmocaa.museum/shopandfood/
  [
    "zeitz-mocaa",
    "Zeitz MOCAA",
    "Cape Town, South Africa",
    -33.9083,
    18.4229,
    "africa",
    "Which Cape Town museum of contemporary African art occupies a converted grain silo on the waterfront?",
  ],
  // https://www.unesco.org/en/articles/inauguration-black-civilizations-museum-important-milestone-history-senegal-africa-and-its-diaspora
  [
    "black-civilizations",
    "Museum of Black Civilizations",
    "Dakar, Senegal",
    14.6775,
    -17.4351,
    "africa",
    "Which museum inaugurated in Dakar in 2018 explores the heritage of Africa and its diaspora?",
  ],
  // https://www.museeyslmarrakech.com/en/medias/
  [
    "ysl-marrakech",
    "Yves Saint Laurent Museum",
    "Marrakech, Morocco",
    31.6425,
    -8.0033,
    "africa",
    "Which fashion museum opened near the Majorelle Garden in 2017, celebrating the designer of the Le Smoking tuxedo?",
  ],
  // https://www.cairo.gov.eg/en/tourism/tourism-destinations/cultural/tourist-attractions/
  [
    "cairo-opera",
    "Cairo Opera House",
    "Cairo, Egypt",
    30.0424,
    31.2248,
    "africa",
    "Which opera house on Gezira Island opened in 1988 and stages ballet and concerts beside the Nile?",
  ],
  // https://www.arc.gov.gh/portfolios/national-theatre-of-ghana/
  [
    "ghana-national-theatre",
    "National Theatre of Ghana",
    "Accra, Ghana",
    5.5537,
    -0.2006,
    "africa",
    "Which venue for music and drama in Accra was designed to look like a white ship?",
  ],
  // https://fespaco.bf/en/welcome-to-fespaco/
  [
    "ouagadougou-fespaco",
    "Ouagadougou",
    "Burkina Faso",
    12.3714,
    -1.5197,
    "africa",
    "Which West African capital hosts FESPACO, the pan-African film and television festival?",
  ],
  // https://www.english-heritage.org.uk/visit/blue-plaques/freddie-mercury/
  [
    "zanzibar-city-mercury",
    "Zanzibar City",
    "Tanzania",
    -6.1655,
    39.2021,
    "africa",
    "Which city on the island of Unguja was the birthplace of Queen singer Freddie Mercury?",
  ],
  // South America
  // https://masp.org.br/sobre
  [
    "masp",
    "São Paulo Museum of Art (MASP)",
    "São Paulo, Brazil",
    -23.5614,
    -46.656,
    "south-america",
    "Which Paulista Avenue art museum did Lina Bo Bardi design to hang above a public plaza?",
  ],
  // https://www.banrepcultural.org/bogota/museo-botero
  [
    "botero-museum",
    "Botero Museum",
    "Bogotá, Colombia",
    4.5967,
    -74.0731,
    "south-america",
    "Which museum in Bogotá’s La Candelaria displays 123 works by the artist famed for his rounded figures, alongside art he collected?",
  ],
  // https://www.museolarco.org/en/about-the-museum/
  [
    "museo-larco",
    "Museo Larco",
    "Lima, Peru",
    -12.0723,
    -77.0709,
    "south-america",
    "Which museum in Lima exhibits pre-Columbian ceramics and metalwork in a former viceregal mansion in Pueblo Libre?",
  ],
  // https://malba.org.ar/en/evento/viva-frida/
  [
    "malba",
    "Museum of Latin American Art of Buenos Aires (MALBA)",
    "Buenos Aires, Argentina",
    -34.5761,
    -58.403,
    "south-america",
    "Which Buenos Aires museum counts Frida Kahlo’s Self-Portrait with Monkey and Parrot among the signature works in its collection?",
  ],
  // https://www.teatrosolis.org.uy/QUIENES-SOMOS/El-edificio-uc589
  [
    "teatro-solis",
    "Teatro Solís",
    "Montevideo, Uruguay",
    -34.9075,
    -56.2018,
    "south-america",
    "Which theater in Montevideo opened in 1856 with a performance of Verdi’s Ernani?",
  ],
  // https://visite.museus.gov.br/instituicoes/museu-teatro-amazonas/
  [
    "teatro-amazonas",
    "Teatro Amazonas",
    "Manaus, Brazil",
    -3.1303,
    -60.0234,
    "south-america",
    "Which opera house opened in 1896 in the Amazonian city of Manaus during the rubber boom?",
  ],
  // https://cultura.fundacionneruda.org/2020/10/neruda-y-valparaiso-1959-a-1973/
  [
    "la-sebastiana",
    "La Sebastiana",
    "Valparaíso, Chile",
    -33.0537,
    -71.6213,
    "south-america",
    "Which hillside house in Valparaíso did poet Pablo Neruda fill with curiosities overlooking the harbor?",
  ],
  // North America and the Caribbean
  // https://www.preservationhall.com/about/
  [
    "preservation-hall",
    "Preservation Hall",
    "New Orleans, Louisiana, USA",
    29.958,
    -90.0652,
    "north-america",
    "Which intimate venue on St. Peter Street in New Orleans’ French Quarter was established in 1961 to champion traditional jazz?",
  ],
  [
    "tiff-lightbox",
    "TIFF Lightbox",
    "Toronto, Ontario, Canada",
    43.6467,
    -79.3915,
    "north-america",
    "Which cinema complex at King and John streets serves as the year-round home of the Toronto International Film Festival?",
  ],
  [
    "casa-azul",
    "Frida Kahlo Museum (Casa Azul)",
    "Mexico City, Mexico",
    19.3552,
    -99.1625,
    "north-america",
    "Which cobalt-blue house in Coyoacán was Frida Kahlo’s home and is now a museum about her life?",
  ],
  // https://www.buenavistasocialclub.com/albums/
  [
    "havana-buena-vista",
    "Havana",
    "Cuba",
    23.1136,
    -82.3666,
    "north-america",
    "In which Caribbean capital was the Buena Vista Social Club album recorded at EGREM’s studios in 1996?",
  ],
  [
    "seattle-mopop",
    "Museum of Pop Culture (MoPOP)",
    "Seattle, Washington, USA",
    47.6215,
    -122.3481,
    "north-america",
    "Which museum beside Seattle’s Space Needle occupies a curving Frank Gehry building and houses artifacts from rock music and science fiction?",
  ],
  // Asia
  [
    "ghibli-museum",
    "Ghibli Museum",
    "Mitaka, Japan",
    35.6962,
    139.5704,
    "asia",
    "Which animation museum in Mitaka has a rooftop robot from Castle in the Sky and a screening room for original shorts?",
  ],
  // https://www.nationalgallery.sg/sg/en/architecture-and-history.html
  [
    "national-gallery-singapore",
    "National Gallery Singapore",
    "Singapore",
    1.2903,
    103.8514,
    "asia",
    "Which museum of Southeast Asian art occupies Singapore’s former City Hall and Supreme Court?",
  ],
  [
    "busan-cinema-center",
    "Busan Cinema Center",
    "Busan, South Korea",
    35.1712,
    129.1272,
    "asia",
    "Which venue with a huge cantilevered roof serves as the main home of the Busan International Film Festival?",
  ],
  // https://indiacinehub.gov.in/production-directory/film-cities/ramoji-film-city-hyderabad
  [
    "ramoji-film-city",
    "Ramoji Film City",
    "Hyderabad, India",
    17.2543,
    78.6814,
    "asia",
    "Which film studio complex outside Hyderabad, named for producer Ramoji Rao, has vast sets that visitors can tour?",
  ],
  // https://digitalarchive.npm.gov.tw/Collection/Detail?dep=U&id=3
  [
    "national-palace-taipei",
    "National Palace Museum",
    "Taipei, Taiwan",
    25.1024,
    121.5485,
    "asia",
    "Which Taipei museum of imperial Chinese art holds a jadeite carving of a cabbage with two insects on its leaves?",
  ],
  // Europe
  [
    "musikverein",
    "Musikverein",
    "Vienna, Austria",
    48.2006,
    16.3726,
    "europe",
    "Which concert venue’s Golden Hall is the setting for the Vienna Philharmonic’s televised New Year’s Concert?",
  ],
  [
    "reina-sofia",
    "Museo Reina Sofía",
    "Madrid, Spain",
    40.4087,
    -3.6943,
    "europe",
    "Which Madrid art museum is home to Picasso’s monumental antiwar painting Guernica?",
  ],
  [
    "abbey-road-studios",
    "Abbey Road Studios",
    "London, United Kingdom",
    51.5321,
    -0.1775,
    "europe",
    "Which London recording studio stands next to the zebra crossing photographed for the Beatles’ 1969 album cover?",
  ],
  // https://www.munch.no/en/our-collection/den-sarbare-kunsten/
  [
    "munch-oslo",
    "MUNCH Museum",
    "Oslo, Norway",
    59.9059,
    10.755,
    "europe",
    "Which waterfront museum dedicated to one Norwegian artist holds a painting, drawing and print of his image The Scream?",
  ],
  // Oceania
  // https://www.tepapa.govt.nz/digital-museum/explore-digital-museum/colossal-squid/colossal-squid-te-papa
  [
    "te-papa",
    "Te Papa Tongarewa",
    "Wellington, New Zealand",
    -41.2905,
    174.7819,
    "oceania",
    "Which New Zealand national museum on Wellington’s waterfront houses a nearly half-tonne colossal squid?",
  ],
  // https://mona.net.au/visit
  [
    "mona-hobart",
    "Museum of Old and New Art (Mona)",
    "Hobart, Tasmania, Australia",
    -42.8109,
    147.2611,
    "oceania",
    "Which museum founded by David Walsh is carved into a peninsula on Tasmania’s River Derwent?",
  ],
  // https://www.nfsa.gov.au/whats-on/our-building
  [
    "nfsa-canberra",
    "National Film and Sound Archive of Australia",
    "Canberra, Australia",
    -35.2835,
    149.1212,
    "oceania",
    "Which Australian institution preserves the nation’s film, television, and recorded sound from headquarters in an Art Deco building in Acton?",
  ],
  [
    "ngv-international",
    "NGV International",
    "Melbourne, Australia",
    -37.8226,
    144.9698,
    "oceania",
    "Which Melbourne art gallery on St Kilda Road welcomes visitors through a glass Waterwall and has a Great Hall with a stained-glass ceiling?",
  ],
] as const satisfies readonly TriviaRow[];
