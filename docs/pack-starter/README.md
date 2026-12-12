# Give this to the agent making a Gopher pack

The shortest path is to give the agent the prompt below and access to a Gopher checkout. It can work in its own directory or repository. It does not need write access to Gopher, npm dependencies for the pack tooling, or access to any online service.

> Build a Gopher asset pack for **[describe the look, prop, or gag]**. Follow the pack’s generated AGENTS.md and the Gopher asset-pack format. Start from the closest validated template, keep yourself out of the core game, and use a working 3D model, not a placeholder. Stamp and verify the pack. Import it into the real Creator Packs page and inspect it at a mobile width, from several angles. Deliver the pack folder, one actual preview image or clip, a list of source assets and licenses, and any behavior you could not test. Do not publish it.

## Copy/paste workflow

Use Node 22.12+ and run from the **Gopher checkout**, with an absolute path to a **new** folder:

```bash
node --experimental-strip-types scripts/asset-pack.mjs init /tmp/my-pack my-pack prop
node --experimental-strip-types scripts/asset-pack.mjs stamp /tmp/my-pack
node --experimental-strip-types scripts/asset-pack.mjs verify /tmp/my-pack
```

Replace `prop` with `costume` for a skinned Classic-rig overlay, or `bundle` for a working pack containing two independent subpacks. All templates initially contain **real Gopher reference art**. Change the files and entries to make the design your own; the copied art is not new art or permission to redistribute. Each template includes [instructions for the authoring agent](AGENTS.md). Set your license and keep attribution with your source.

1. **Open the unmodified starter first.** Start the game's dev server with `pnpm dev` and open `/creator-packs.html` on localhost. Select **Open pack folder** and choose the generated folder.
2. **Make and fit the art.** A costume is a skinned overlay, not a replacement skeleton. Blender users can import the working `models/pirate.glb` overlay for its rest pose and weights; preserve bone names and hierarchy, and export only the overlay. The game supplies the body and motion. For a first prop, reuse the existing origin/transform with a replacement GLB, check placement, and then tune the mount from the front and side. Prefer self-contained low-poly GLB with material colors for the first pass. A prop can be a static mesh, or a timed appearance plus sound; arbitrary animation logic is not supported.
3. **Stamp after changes.** Edit `gopher-pack.json` for placement and assets. For a new declaration, add its relative `path` and `kind`; the stamp command writes sizes and digests. For a nested pack, put it under `packs/<folder>/` and add its manifest `path`. Stamp checks every declaration and rewrites descendant hashes before the parent. It refuses unsafe paths and invalid packs.
4. **Verify and preview again.** After stamping, verify from the command line and reopen the folder in the actual game preview. An editor can use the [JSON Schema for a stamped manifest](../../packages/asset-packs/gopher-pack.schema.json); configure it externally so no editor metadata goes into the shipped JSON. The CLI also checks linked files, hashes, nested budgets and GLB structure, which JSON Schema alone cannot prove.
5. **Review the handoff.** For costumes, check the silhouette and fit while orbiting. For a gift or gag, test the real **Play effect** start and end and listen to its cue. Share the exact validated version and viewing evidence rather than a detached mockup. Saving locally for testing does not authorize publishing a pack.

See the [full format and limits](../asset-packs.md). The pack preview does not prove live-room animation: background sync exchanges the files, not new gameplay logic.
