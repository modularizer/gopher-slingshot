# Agent instructions for this Gopher pack

This folder contains data for Gopher Slingshot. Keep your work in this pack; do not edit the game, its scores, multiplayer code, or built-in pack to make yours work.

1. Start by opening this unmodified pack in **Creator Packs → Open pack folder**. Make one change at a time.
2. Read `gopher-pack.json`. Keep entry IDs stable and asset paths relative to the manifest that owns them. Names describe what the player sees; use actual materials and geometry rather than UI copy pretending to be an effect.
3. For costumes/characters, reuse the Classic rig; keep rest pose, transforms, skin weights, and bone names. For a prop, start with one self-contained GLB in `models/`: set its origin where it attaches, export metallic/roughness materials and embed PNG textures. Add a short MP3/OGG cue only if it improves the beat.
4. From the Gopher source checkout, run `node --experimental-strip-types scripts/asset-pack.mjs stamp /absolute/path/to/this-pack`, then run the same command with `verify`. Stamping writes the exact sizes and SHA-256 hashes, deepest pack first. Do not manually enter hashes in a final distribution.
5. Test the actual pack in Creator Packs. Orbit front, side, and rear. A costume must fit without clipping or floating. Gear should be visibly attached. For a gag, press **Play effect**; ensure the prop appears, stays for the requested beat, and disappears. Check audio if supplied. Check a narrow/mobile viewport. A valid manifest or static render alone is not proof.
6. Include one real preview screenshot or clip with the result, validation output, source/credit and license information, and any unverified behavior. Starter assets are reference art under the Gopher project’s license; do not relabel them or imply redistribution rights. Only distribute art you have rights to share.

Authoring and local 3D preview are supported. Pack entries do not run in live rooms; they cannot change scores, execute JS, or make network requests. Do not publish or upload anything without the owner’s approval. For the field reference and examples, see `docs/asset-packs.md` in the Gopher checkout.
