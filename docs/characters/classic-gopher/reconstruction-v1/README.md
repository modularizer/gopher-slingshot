# Classic Gopher reconstruction inputs

The [original approved character sheet](../00-original-approved-character-sheet.png)
is the visual authority for face, proportions, expression, and fur. These are
**drawn neutral-pose modeling guides**, not calibrated 3D camera projections.

## Image files

Every view has three matching 768×768 pixel images:

- `<view>-rgb.png`: full-color neutral modeling reference.
- `<view>-silhouette.png`: detailed black/white outline, including whiskers.
- `<view>-core-mask.png`: main-body silhouette without fine whiskers.

Available views: front, right, back, left, top, and underside. The artwork is
centered within each image, with at least 80 pixels of safe padding.

## Building a 3D character

1. Use the standing front/back and left/right core masks as approximate
   geometric constraints for a watertight starting body.
2. Model the cheeks, muzzle, nose, eyelids, small ears, paws, claws, and tail
   as separate volumes. The **upper incisors hang down**, close to the muzzle.
3. Preserve the approved character's friendly blue eyes, broad cheeks, and
   short-limbed burrowing proportions. Do not turn it into a bear.
4. Use the approved master for the happy open-mouth expression. The neutral
   reference closes the mouth to aid modeling.
5. Re-render the sculpt from the front, sides, and back for comparison before
   creating the rig, animations, or flight sprites.

Top and underside drawings are anatomical guides, not hard geometric
constraints. Do not interpret the artwork as measured photogrammetry.

## Reconstruction demonstration

An offline Python script demonstrates conversion from four silhouettes into
a watertight **coarse visual hull**, not a finished character:

```sh
python -m pip install pillow numpy scipy scikit-image trimesh
python reconstruct_visual_hull.py
```

The generated `coarse-visual-hull.glb` is intentionally not committed.
Those Python dependencies are not required by the web game.
The `manifest.json` includes source view labels, pixel bounds, and
hashes for automated asset verification.
