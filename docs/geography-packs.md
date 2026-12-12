# Geography packs

Open **Creator Packs → Try geography pack** to try the shipped [Atlantic Hop starter](../apps/web/public/asset-packs/geography-starter/gopher-pack.json). A pack can contain cities, trivia, courses, or all three. No models or other assets are required. For a model pack with added geography, keep its existing `entries` and `files` too.

- **Cities:** Stable `id`, display `name` and `country`, latitude and longitude in decimal degrees.
- **Trivia:** Stable `id`, `question`, an `answer` city reference, and optionally a short `fact` for the reveal. Write clues about the answer, not directions to it. Use accurate locations, avoid clues that give away the region, and verify statements before publishing.
- **Courses:** Stable `id`, display `name`, `kind` (`cities` or `trivia`), and 1–10 distinct `targets` of the corresponding type. Optionally specify an `origin` city and a `rounds` count from 1–10 (defaults to the number of targets). The normal game seed controls target order. Put the origin well away from every answer; the game may skip targets too close to the launch city. If omitted, the game launches from its standard city pool.

An ID such as `oslo` looks in the current manifest; `some-child-pack/oslo` refers to another manifest in the same verified bundle. References never fetch another website. IDs and coordinates are validated, duplicate or dangling references are rejected, and course data must stay short enough to fit the normal course link. The whole bundle is the unit of validation. An individual child whose references point outside itself will not install on its own.

Creator Packs shows the cities, questions, and courses. **Play solo** opens the actual game in a separate solo room with no standard catalogue changes. Trivia facts appear only in the answer reveal; packs do not generate prerecorded narration.

## Gameplay presets

Add a `settings` object to a pack to set defaults for its courses, or put one directly on a course. Pack-wide defaults start with the root bundle, then the course's own manifest, then the course itself. A course’s top-level `rounds` field overrides the `settings.rounds` default. Omitted settings do not change room settings. A settings-only pack can be played solo with the normal World targets. Downloading, previewing, or saving a pack does not apply it.

```json
{
  "settings": {
    "difficulty": "hard",
    "rounds": 5,
    "shotMode": "launch",
    "compassAllowed": false,
    "blind": true,
    "turnSeconds": 30,
    "roundGlobeMode": "simultaneous",
    "toleranceDegrees": 1,
    "resultDelays": { "globeSeconds": 3, "podiumSeconds": 5 },
    "placeDisplay": { "origin": "name", "target": "full" }
  }
}
```

Allowed settings are exactly the existing game controls:

| Setting                   | Values                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| `difficulty`              | easy, medium, hard, expert                                                                               |
| `rounds`                  | Whole number from 1–10                                                                                   |
| `shotMode`                | both, launch, dig                                                                                        |
| `compassAllowed`, `blind` | true / false                                                                                             |
| `turnSeconds`             | 0 (off), 15, 30, 60, 90, 120                                                                             |
| `roundGlobeMode`          | sequential, simultaneous                                                                                 |
| `toleranceDegrees`        | 0, 0.5, 1, 2, 3                                                                                          |
| `resultDelays`            | `globeSeconds`: 1, 3, 5, 10, 15, 30. `podiumSeconds`: auto, 2, 5, 10, 15, 30, 60. Either can be omitted. |
| `placeDisplay`            | `origin`: full, name. `target`: full, name, pano. Either can be omitted.                                 |

Unknown or out-of-range settings are rejected rather than silently ignored. Packs cannot modify scoring formulas, player permissions, moderation, network policy, security limits, or another pack's defaults.

## Proposing additions to standard Gopher

A link/import does not add anything to the standard content. To propose a change, run:

```bash
node --experimental-strip-types scripts/review-geography-pack.mjs path/to/unpacked/geography-pack
```

This validates geographic data and writes a review-only JSON report to stdout. A maintainer must check the coordinates, clue/fact accuracy, duplicates, rights and difficulty, then deliberately add approved selections to the game's maintained city/trivia registries and run normal release checks. The tool neither edits built-in content nor publishes anything.
