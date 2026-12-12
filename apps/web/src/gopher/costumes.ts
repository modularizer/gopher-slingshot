/** Stable costume IDs and paths copied from the approved character roster. */
import { specialCharacters } from "./specialCharacters";

export const standardCostumes = [
  {
    id: "classic",
    label: "Classic",
    name: "Jerry",
    src: "characters/01-classic.png",
  },
  {
    id: "pilot",
    label: "Pilot",
    name: "Frank",
    src: "characters/02-pilot.png",
  },
  {
    id: "engineer",
    label: "Engineer",
    name: "Gus",
    src: "characters/03-engineer.png",
  },
  {
    id: "scientist",
    label: "Scientist",
    name: "Marie",
    src: "characters/04-scientist.png",
  },
  {
    id: "cowboy",
    label: "Cowboy",
    name: "Tex",
    src: "characters/05-cowboy.png",
  },
  {
    id: "viking",
    label: "Viking",
    name: "Ragnar",
    src: "characters/06-viking.png",
  },
  {
    id: "ninja",
    label: "Ninja",
    name: "Kenji",
    src: "characters/07-ninja.png",
  },
  {
    id: "astronaut",
    label: "Astronaut",
    name: "Neil",
    src: "characters/08-astronaut.png",
  },
  {
    id: "wizard",
    label: "Wizard",
    name: "Merlin",
    src: "characters/09-wizard.png",
  },
  {
    id: "robot",
    label: "Robot",
    name: "Bolt",
    src: "characters/10-robot.png",
  },
  {
    id: "plumber",
    label: "Plumber",
    name: "Pipkin",
    src: "characters/11-plumber.png",
  },
  {
    id: "ballerina",
    label: "Ballerina",
    name: "Odette",
    src: "characters/12-ballerina.png",
  },
  {
    id: "football-player",
    label: "Football Player",
    name: "Rudy",
    src: "characters/13-football-player.png",
  },
  {
    id: "explorer",
    label: "Explorer",
    name: "Amelia",
    src: "characters/14-explorer.png",
  },
  {
    id: "chef",
    label: "Chef",
    name: "Remy",
    src: "characters/15-chef.png",
  },
  {
    id: "artist",
    label: "Artist",
    name: "Frida",
    src: "characters/16-artist.png",
  },
  {
    id: "gamer",
    label: "Gamer",
    name: "Pixel",
    src: "characters/17-gamer.png",
  },
  {
    id: "medic",
    label: "Medic",
    name: "Doc",
    src: "characters/18-medic.png",
  },
  {
    id: "pirate",
    label: "Pirate",
    name: "Barnaby",
    src: "characters/19-pirate.png",
  },
  {
    id: "athlete",
    label: "Athlete",
    name: "Jesse",
    src: "characters/20-athlete.png",
  },
] as const;
export const classic = "classic";

export type BuiltInCostume =
  (typeof standardCostumes)[number]["id"] | (typeof specialCharacters)[number]["id"];

export const costumes = [
  ...standardCostumes,
  ...specialCharacters.map((character) => ({
    ...character,
    src: "characters/" + character.id + ".webp",
  })),
];
