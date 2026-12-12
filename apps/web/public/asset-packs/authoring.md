# Gopher Slingshot pack starter

Build a data-only pack, not a modification to the game. Keep the manifest, meshes and other assets in their own folder. A pack can contain gophers, gear, costumes, gags, sounds, cities, trivia, or courses. It cannot contain scripts or fetch more assets.

## Start with an example

- [Starter bundle manifest](starter-bundle/gopher-pack.json): includes a wardrobe pack and a mischief pack. Each child includes its own manifest and assets.
- [City, trivia and course manifest](geography-starter/gopher-pack.json): shows how a city can be reused as a trivia answer and how courses select the cities or trivia.
- Pull only the relative files listed by the manifest. Keep the folder structure. Use your own art, or art you have permission to distribute.

## Build and validate

- In a Gopher source checkout, read `docs/asset-packs.md` for the full format, then `docs/pack-starter/AGENTS.md` for the authoring workflow. Use the example manifests as your schema reference.
- Use self-contained GLB for models and embed textures. Use MP3 or OGG for audio. No scripts, remote URLs in models, unlisted files, or executable plugins.
- Stamp the pack: `node --experimental-strip-types scripts/asset-pack.mjs stamp /path/to/pack`. Use the same command with `verify` instead of `stamp` to check it.
- Export one importable file: `node --experimental-strip-types scripts/export-gopher-pack.mjs /path/to/pack my-pack.gopherpack`.
- Open **My Gopher → Packs → Add pack** and test the folder or exported file. Show a real 3D preview, playable course or sound as appropriate. Tell the player what you verified and what you could not verify.
