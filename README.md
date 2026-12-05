<p align="center">
  <img src="docs/images/logo.svg" alt="Gopher Slingshot logo: a gopher popping out of a dirt mound on a globe" width="160" />
</p>

<h1 align="center">Gopher Slingshot</h1>

<p align="center">
  A geography game where you aim a slingshot at the real world, pull back, and launch a gopher toward a destination on the other side of the planet.<br />
  <a href="https://modularizer.github.io/gopher-slingshot/"><strong>Play it in your browser</strong></a>
</p>

<p align="center">
  <img src="docs/images/aim.png" alt="The aim screen: a gopher seated in a slingshot above a compass pedestal, with the target named at the top left" width="860" />
</p>

## How the game works

Open **How to play** in any lobby, or try the [illustrated guide](https://modularizer.github.io/gopher-slingshot/street-view-lab/guide.html). It explains loading your first shot and why a long same-latitude shot starts north of east or west in the Northern Hemisphere.

A round names a destination, such as the Sydney Opera House. You stand at a launch origin, such as Times Square, and you have to work out which way the destination lies. No map or arrow helps you. You point the slingshot that way, choose how hard to pull, and fire.

1. **Join a room.** Opening the site creates a room with a short code. Share the link or QR code and friends join from their own devices, or watch as spectators. A host starts the game when players are ready.
2. **Pick a gopher and a slingshot.** Choose a character and costume. Nine slingshot tiers range from **Grass (400 yd)** up to **Planet Buster (18,000 miles)**. A small launcher is useless against a faraway target, so the launcher you pick is part of the strategy.
3. **Aim.** Face the direction you think the target is. Drag the gopher back to set power, and tilt the angle to choose a flight or a tunnel. A live readout shows how far the current shot would travel.
4. **Launch.** Aim up and the gopher flies around the curved Earth, with gravity and atmospheric drag. Aim down and it tunnels straight through the planet and pops out the other side.
5. **See where you landed.** A replay follows the exact path the physics engine computed. A globe then shows your shot, the target, how far you missed by and your score out of 5,000. After all rounds the room shows final standings and offers a rematch.

<p align="center">
  <img src="docs/images/lobby.png" alt="The room lobby: a turntable of gopher costumes, a room code and a player list" width="420" />
  <img src="docs/images/flight.png" alt="A gopher in flight above the curved edge of the Earth" width="420" />
</p>
<p align="center">
  <img src="docs/images/results.png" alt="The results screen with miss distance, fired and correct bearings, score and a 3D globe" width="860" />
</p>

### Physics and fairness

One deterministic engine runs the same code in the browser, in a worker, on the room host and optionally on a server. Distances use the WGS84 ellipsoid. Flights use central gravity, a standard-atmosphere drag model and bundled NOAA ETOPO1 terrain, so shots really can hit mountains. Tunnels are straight chords through the Earth. Animations replay computed paths and never invent a result. See [Geodesy, physics and scoring](docs/PHYSICS.md).

### Aiming with a phone

On a phone you can use the device's orientation sensors, so the real direction you face is the direction you aim. Desktop players aim with the pointer. A paired phone acts as a controller for the same player, not as a second player. See [Sensors and calibration](docs/CALIBRATION.md).

### Animation Studio

`/studio` is a sandbox for the animations. Cast a gopher, pick a scene and a slingshot, and direct the replay. It never creates a round or computes a geographic result.

<p align="center">
  <img src="docs/images/studio.png" alt="The Animation Studio with scene, costume, slingshot, elevation and power controls" width="860" />
</p>

## Multiplayer without a game server

The game is a static website. There is no application backend, account or database, and nothing needs to be installed to play. Multiplayer is built on **[RTChat](https://github.com/modularizer/rtchat)**, a library for peer-to-peer WebRTC chat that uses public MQTT brokers for signaling. A pinned copy of its bundle is hosted with the site.

- The room code is an MQTT topic that players use to find each other. After that, game commands and events travel directly between browsers over WebRTC data channels.
- The host's browser is the authority for the room. That is fine for casual games with friends. It is not trusted ranked play.
- The public broker is untrusted. Precise locations, pairing credentials and private shot data never go over public topics.

See [Multiplayer and security](docs/MULTIPLAYER.md) for the protocol and threat model.

## Run it locally

Use the pinned pnpm version in `package.json` and Node 22.

```sh
./install.sh   # install dependencies
pnpm dev       # play locally
pnpm check     # lint, types, tests with coverage, and a production build
```

The home URL opens a random room. Visit `/ROOM-ID` to join or create a named room, or `/studio` for the Animation Studio. Large 3D and image assets live in Git LFS, so run `git lfs pull` after cloning. GitHub Pages deployment is described in [Static hosting](docs/HOSTING.md).

## Status

A playable alpha. The unit tests, strict type checks and browser smoke tests run in CI, but real iPhone and Android sensor accuracy, separate-network WebRTC connectivity and controller pairing still need testing on real devices. See [MVP readiness](docs/MVP-STATUS.md) for what is and isn't verified.

## Documentation

- [Contributor contract](AGENTS.md)
- [Product specification](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Geodesy, physics and scoring](docs/PHYSICS.md)
- [Sensors and calibration](docs/CALIBRATION.md)
- [Multiplayer and security](docs/MULTIPLAYER.md)
- [UX and animation](docs/EXPERIENCE.md)
- [Classic Gopher 3D art references](docs/characters/classic-gopher/README.md)
- [Data and configuration](docs/DATA.md)
- [Engineering and verification](docs/DEVELOPMENT.md)
- [Prior art and decisions](docs/DECISIONS.md)
- [Roadmap](tracking/roadmap.md)
- [Current MVP verification status](docs/MVP-STATUS.md)
- [Static hosting instructions](docs/HOSTING.md)
