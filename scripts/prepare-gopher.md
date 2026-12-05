# Gopher browser assets

`apps/web/public/gopher/classic.glb` is the browser LOD of the approved
**Classic Gopher – Rounded Shoulders and Dig** rig
(SHA-256 `1687fd1665a50b23bacc83f674a41b3df3ec9677a34d0a6c9308ca912a9b6ceb`).
The 19 companion GLBs are skinned costume overlays from the approved
**Gopher Slingshot – Complete 3D Wardrobe** archive
(SHA-256 `e464a770067d33c383be63fe047ee4d83c99b7268c2787aee97145d32420779b`).
Classic is the uncostumed lookup; costume filenames use the same stems as the
approved character art in `apps/web/public/characters`.

These are authorized derivative game assets; don't replace the source sculpt,
textures, rigs or outfit archive with these browser builds. The browser files
are Git LFS binaries. Use `git lfs pull` after cloning to hydrate them.

Each asset uses glTF 2 and `EXT_meshopt_compression`. Classic keeps the complete
22-joint skeleton, all 19 original clips, body pose correctives, separate eyelid
geometry and blink. Web geometry is simplified, with fewer individual guard hairs
and a 1024px coat normal texture. Costumes reuse the same skeleton, retain
material-batched 3D garments/accessories, and follow matching corrective morph
names on the body. The costumes are overlays, not nineteen copies of the base
and not per-frame collision simulations.

## Regenerate and verify

Run from the repo root using Node 22, Python 3 and the checked-in LFS source meshes. Use temporary paths outside the checkout for conversion dependencies
and uncompressed staging data.

```sh
export SRC=assets/characters/classic-gopher/wardrobe
TOOLS="$(mktemp -d)"
INTERMEDIATE="$(mktemp -d)"
python3 -m venv "$TOOLS/venv"
"$TOOLS/venv/bin/pip" install numpy scipy Pillow
npm install --prefix "$TOOLS" @gltf-transform/cli@4.4.1
"$TOOLS/venv/bin/python" scripts/prepare-gopher-geometry.py "$SRC" "$INTERMEDIATE"
node scripts/prepare-gopher-pack.mjs "$TOOLS" "$INTERMEDIATE" apps/web/public/gopher
node scripts/prepare-gopher-verify.mjs "$TOOLS" \
  "$SRC/../classic-gopher.glb"
```

Verification decodes each of the 20 files with the same Three.js Meshopt decoder
as the app, checks all indices and vertex/morph streams, compares source and web
animation curves, and checks every outfit's joint transforms, inverse bind
matrices and corrective morph names against Classic. The validator needs the
workspace dependencies installed (`pnpm install --frozen-lockfile`). The web
budget is 15 MB for Classic and 2 MB per outfit. The source GLB is about 195 MB
and never needs to be served by the game.
