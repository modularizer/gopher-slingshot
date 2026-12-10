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
    "Which contemporary art museum turned historic grain silos into galleries and carved a soaring atrium through the concrete?",
  ],
  // https://www.unesco.org/en/articles/inauguration-black-civilizations-museum-important-milestone-history-senegal-africa-and-its-diaspora
  [
    "black-civilizations",
    "Museum of Black Civilizations",
    "Dakar, Senegal",
    14.6775,
    -17.4351,
    "africa",
    "Which museum opened in 2018 to realize poet and president Léopold Sédar Senghor’s vision of a place to tell the story of Black civilizations and their diaspora?",
  ],
  // https://www.museeyslmarrakech.com/en/medias/
  [
    "ysl-marrakech",
    "Yves Saint Laurent Museum",
    "Marrakech, Morocco",
    31.6425,
    -8.0033,
    "africa",
    "Which fashion museum, opened in 2017 in a brick building inspired by woven fabric, celebrates the designer who created the Le Smoking tuxedo?",
  ],
  // https://www.cairo.gov.eg/en/tourism/tourism-destinations/cultural/tourist-attractions/
  [
    "cairo-opera",
    "Cairo Opera House",
    "Cairo, Egypt",
    30.0424,
    31.2248,
    "africa",
    "Which opera house opened in 1988 to replace the Royal Khedivial Opera House, which burned down in 1971?",
  ],
  // https://www.arc.gov.gh/portfolios/national-theatre-of-ghana/
  [
    "ghana-national-theatre",
    "National Theatre of Ghana",
    "Accra, Ghana",
    5.5537,
    -0.2006,
    "africa",
    "Which 1992 national theater has white concrete curves that make its building resemble a giant ship?",
  ],
  // https://fespaco.bf/en/welcome-to-fespaco/
  [
    "ouagadougou-fespaco",
    "Ouagadougou",
    "Burkina Faso",
    12.3714,
    -1.5197,
    "africa",
    "Which city hosts FESPACO, the film and television festival founded in 1969?",
  ],
  // https://www.english-heritage.org.uk/visit/blue-plaques/freddie-mercury/
  [
    "zanzibar-city-mercury",
    "Zanzibar City",
    "Tanzania",
    -6.1655,
    39.2021,
    "africa",
    "In which city was the lead singer of Queen born Farrokh Bulsara in 1946?",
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
    "Which art museum did Lina Bo Bardi suspend between pairs of massive red supports, leaving a public plaza underneath?",
  ],
  // https://www.banrepcultural.org/bogota/museo-botero
  [
    "botero-museum",
    "Botero Museum",
    "Bogotá, Colombia",
    4.5967,
    -74.0731,
    "south-america",
    "Which museum grew out of a gift from the artist famous for his rounded figures, and displays 123 of his own works alongside art he collected?",
  ],
  // https://www.museolarco.org/en/about-the-museum/
  [
    "museo-larco",
    "Museo Larco",
    "Lima, Peru",
    -12.0723,
    -77.0709,
    "south-america",
    "Which eighteenth-century mansion turned museum lets visitors enter storerooms lined with thousands of pre-Columbian ceramics?",
  ],
  // https://malba.org.ar/en/evento/viva-frida/
  [
    "malba",
    "Museum of Latin American Art of Buenos Aires (MALBA)",
    "Buenos Aires, Argentina",
    -34.5761,
    -58.403,
    "south-america",
    "Which 2001 museum founded by Eduardo Costantini counts Frida Kahlo’s Self-Portrait with Monkey and Parrot among its signature works?",
  ],
  // https://www.teatrosolis.org.uy/QUIENES-SOMOS/El-edificio-uc589
  [
    "teatro-solis",
    "Teatro Solís",
    "Montevideo, Uruguay",
    -34.9075,
    -56.2018,
    "south-america",
    "Which theater opened in 1856 with a performance of Verdi’s Ernani?",
  ],
  // https://visite.museus.gov.br/instituicoes/museu-teatro-amazonas/
  [
    "teatro-amazonas",
    "Teatro Amazonas",
    "Manaus, Brazil",
    -3.1303,
    -60.0234,
    "south-america",
    "Which 1896 opera house, built with rubber-boom wealth, has a brightly tiled dome and a ceiling painted by Domenico de Angelis?",
  ],
  // https://cultura.fundacionneruda.org/2020/10/neruda-y-valparaiso-1959-a-1973/
  [
    "la-sebastiana",
    "La Sebastiana",
    "Valparaíso, Chile",
    -33.0537,
    -71.6213,
    "south-america",
    "Which house museum did poet Pablo Neruda fill with ship-inspired objects, including a carousel horse, and open to friends in 1961?",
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
    "Which intimate jazz venue grew out of informal sessions in an art gallery in 1961 and became home to a touring band that takes its name?",
  ],
  [
    "tiff-lightbox",
    "TIFF Lightbox",
    "Toronto, Ontario, Canada",
    43.6467,
    -79.3915,
    "north-america",
    "Which cinema complex, opened in 2010 with five screens, is the year-round home of the film festival that awarded The King’s Speech its 2010 People’s Choice Award?",
  ],
  [
    "casa-azul",
    "Frida Kahlo Museum (Casa Azul)",
    "Mexico City, Mexico",
    19.3552,
    -99.1625,
    "north-america",
    "Which cobalt-blue house was Frida Kahlo’s home and became a museum four years after her death?",
  ],
  // https://www.buenavistasocialclub.com/albums/
  [
    "havana-buena-vista",
    "Havana",
    "Cuba",
    23.1136,
    -82.3666,
    "north-america",
    "In which city did Ry Cooder, Compay Segundo, and other musicians record the Buena Vista Social Club album at EGREM’s studios in 1996?",
  ],
  [
    "seattle-mopop",
    "Museum of Pop Culture (MoPOP)",
    "Seattle, Washington, USA",
    47.6215,
    -122.3481,
    "north-america",
    "Which museum, originally called the Experience Music Project, occupies a swooping Frank Gehry building and collects artifacts from rock music and science fiction?",
  ],
  // Asia
  [
    "ghibli-museum",
    "Ghibli Museum",
    "Mitaka, Japan",
    35.6962,
    139.5704,
    "asia",
    "Which animation museum has a rooftop robot from Castle in the Sky and shows original shorts in its Saturn Theater?",
  ],
  // https://www.nationalgallery.sg/sg/en/architecture-and-history.html
  [
    "national-gallery-singapore",
    "National Gallery Singapore",
    "Singapore",
    1.2903,
    103.8514,
    "asia",
    "Which art museum connects a former City Hall and Supreme Court by a modern atrium and bridges?",
  ],
  [
    "busan-cinema-center",
    "Busan Cinema Center",
    "Busan, South Korea",
    35.1712,
    129.1272,
    "asia",
    "Which film festival venue shelters its outdoor theater beneath a huge cantilevered roof and hosts opening and closing ceremonies there?",
  ],
  // https://indiacinehub.gov.in/production-directory/film-cities/ramoji-film-city-hyderabad
  [
    "ramoji-film-city",
    "Ramoji Film City",
    "Hyderabad, India",
    17.2543,
    78.6814,
    "asia",
    "Which film studio complex, opened in 1996, was recognized by Guinness World Records as the largest in the world?",
  ],
  // https://digitalarchive.npm.gov.tw/Collection/Detail?dep=U&id=3
  [
    "national-palace-taipei",
    "National Palace Museum",
    "Taipei, Taiwan",
    25.1024,
    121.5485,
    "asia",
    "Which museum of former imperial treasures holds a jadeite carving of a cabbage with two insects on its leaves?",
  ],
  // Europe
  [
    "musikverein",
    "Musikverein",
    "Vienna, Austria",
    48.2006,
    16.3726,
    "europe",
    "Which concert venue’s Golden Hall hosts an annual New Year’s concert traditionally ending with the Radetzky March?",
  ],
  [
    "reina-sofia",
    "Museo Reina Sofía",
    "Madrid, Spain",
    40.4087,
    -3.6943,
    "europe",
    "Which art museum holds Picasso’s huge 1937 antiwar painting showing a horse and a bull in the aftermath of a bombing?",
  ],
  [
    "abbey-road-studios",
    "Abbey Road Studios",
    "London, United Kingdom",
    51.5321,
    -0.1775,
    "europe",
    "Which recording studio stands next to the zebra crossing photographed for the Beatles’ 1969 album cover?",
  ],
  // https://www.munch.no/en/our-collection/den-sarbare-kunsten/
  [
    "munch-oslo",
    "MUNCH Museum",
    "Oslo, Norway",
    59.9059,
    10.755,
    "europe",
    "Which museum dedicated to the creator of The Scream has three versions on rotation: a painting, a drawing, and a print?",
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
    "Which national museum houses a 495-kilogram colossal squid that was caught in 2007?",
  ],
  // https://mona.net.au/visit
  [
    "mona-hobart",
    "Museum of Old and New Art (Mona)",
    "Hobart, Tasmania, Australia",
    -42.8109,
    147.2611,
    "oceania",
    "Which art museum founded by David Walsh leads from a ground-level entrance to three subterranean floors?",
  ],
  // https://www.nfsa.gov.au/whats-on/our-building
  [
    "nfsa-canberra",
    "National Film and Sound Archive of Australia",
    "Canberra, Australia",
    -35.2835,
    149.1212,
    "oceania",
    "Which national institution preserving film, television, and recorded sound is headquartered in an Art Deco building built in 1930 for an anatomy institute?",
  ],
  [
    "ngv-international",
    "NGV International",
    "Melbourne, Australia",
    -37.8226,
    144.9698,
    "oceania",
    "Which art gallery has a glass Waterwall at the entrance and a Great Hall with a stained-glass ceiling designed by Leonard French?",
  ],
] as const satisfies readonly TriviaRow[];
