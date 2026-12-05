# Gopher wardrobe source

The parent directory contains the canonical Classic animation rig, including independent blinking and revised shoulders and digging. The 19 costume meshes here are the editable wardrobe source for the finished 20 looks. Classic itself has no overlay. The corresponding approved illustrations are in `apps/web/public/characters`.

`wardrobe.py` assembles a full character locally with the shared rig, fitted costume correctives and covered guard hairs suppressed. Install its local authoring dependencies with `python -m pip install -r requirements.txt`, then run from this directory:

```sh
python wardrobe.py ../classic-gopher.glb source-meshes/02-pilot.glb pilot.glb --compact
```

The app loads browser-optimized versions from `apps/web/public/gopher/`, not these source files. All GLBs use the repository's existing Git LFS rules. Use `git lfs pull` after cloning so builds receive the assets rather than their text pointers. Generated proofs and comparison shots are not part of the app.
