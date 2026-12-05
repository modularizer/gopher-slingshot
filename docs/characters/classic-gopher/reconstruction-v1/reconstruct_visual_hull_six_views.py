"""Carve a coarse visual hull from all six Classic Gopher core masks and optionally open it in Blender.

Coordinates: Z up, +Y toward the face, +X toward the gopher's right paw; 1 unit = standing height.
The drawings are not calibrated cameras. Front/back/left/right share one scale (front mask height = 1 unit).
Top and underside are fitted anisotropically so their mask bounding boxes match the extents
measured from the other four views. Treat the result as a starting block for sculpting.

Requires: pip install pillow numpy scipy scikit-image trimesh
Run: python reconstruct_visual_hull_six_views.py [--out hull.glb] [--four] [--blender]
"""

import argparse
import json
from functools import cache
import shutil
import subprocess
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image
from scipy.ndimage import binary_fill_holes, binary_opening, distance_transform_edt, gaussian_filter, label, map_coordinates, maximum_filter
from skimage.measure import marching_cubes

ROOT = Path(__file__).resolve().parent
VIEWS = ("front", "right", "back", "left", "top", "underside")  # sheet order, row-major, 3 columns
SHEET: Path | None = None  # set from --sheet; otherwise use the repo's 768px core masks
STEP = 1 / 200  # voxel edge in units
BOUNDS = {"x": (-0.6, 0.6), "y": (-0.6, 0.6), "z": (-0.02, 1.02)}


def masks_from_sheet(path: Path) -> dict[str, np.ndarray]:
    """Cut a 3x2 turnaround sheet (front, right, back / left, top, underside) into silhouettes.

    Foreground is anything saturated or dark against the white background; thin whiskers and
    floor shadows are removed by opening, holes are filled, and only the largest blob is kept.
    """
    rgb = np.asarray(Image.open(path).convert("RGB")).astype(int)
    tile_h, tile_w = rgb.shape[0] // 2, rgb.shape[1] // 3
    inset = 6  # skip the divider lines between tiles
    masks = {}
    for index, view in enumerate(VIEWS):
        row, col = divmod(index, 3)
        tile = rgb[row * tile_h : (row + 1) * tile_h, col * tile_w : (col + 1) * tile_w]
        tile = tile[inset:-inset, inset:-inset]
        foreground = ((tile.max(2) - tile.min(2)) > 38) | (tile.mean(2) < 150)
        foreground = binary_fill_holes(binary_opening(foreground, iterations=2))
        blobs, count = label(foreground)
        if count == 0:
            raise ValueError(f"No silhouette found for {view}")
        largest = 1 + int(np.argmax(np.bincount(blobs.ravel())[1:]))
        canvas = np.zeros((tile_h, tile_w), dtype=bool)
        canvas[inset:-inset, inset:-inset] = blobs == largest
        masks[view] = canvas
    return masks


@cache
def load_masks() -> dict[str, np.ndarray]:
    """Load the six masks from --sheet, or from the repo's 768px core-mask files."""
    if SHEET is not None:
        return masks_from_sheet(SHEET)
    masks = {}
    for view in VIEWS:
        image = Image.open(ROOT / f"{view}-core-mask.png").convert("L")
        if image.size != (768, 768):
            raise ValueError(f"Unexpected mask size for {view}: {image.size}")
        masks[view] = np.asarray(image) > 127
    return masks


def bbox(mask: np.ndarray) -> tuple[int, int, int, int]:
    """Return (left, right, top, bottom) pixel bounds of a mask."""
    rows, cols = np.where(mask)
    return int(cols.min()), int(cols.max()), int(rows.min()), int(rows.max())


def hit(mask: np.ndarray, u: np.ndarray, v: np.ndarray) -> np.ndarray:
    """Nearest-pixel lookup; samples outside the image count as empty."""
    ui, vi = np.rint(u).astype(np.int64), np.rint(v).astype(np.int64)
    height, width = mask.shape
    inside = (ui >= 0) & (ui < width) & (vi >= 0) & (vi < height)
    return inside & mask[np.clip(vi, 0, height - 1), np.clip(ui, 0, width - 1)]


def build_views() -> dict[str, tuple[np.ndarray, callable]]:
    """Return {view: (mask, project)} where project(x, y, z) -> (u, v) pixel coordinates."""
    masks = load_masks()
    fl, fr, front_top, ground = bbox(masks["front"])
    s = float(ground - front_top + 1)  # pixels per unit: the front mask is one unit tall
    ground_v = float(ground)
    bl, br, _, _ = bbox(masks["back"])
    rl, rr, _, _ = bbox(masks["right"])
    ll, lr, _, _ = bbox(masks["left"])
    width_units = (fr - fl) / s  # body width from the front view
    depth_units = (rr - rl) / s  # body depth from the right view

    def fitted(view: str) -> tuple[float, float, float, float]:
        left, right, top, bottom = bbox(masks[view])
        return (left + right) / 2, (top + bottom) / 2, (right - left) / width_units, (bottom - top) / depth_units

    tcx, tcy, tsx, tsy = fitted("top")
    ucx, ucy, usx, usy = fitted("underside")
    views = {
        # Viewer in front looks along -Y, so screen-right is -X.
        "front": (masks["front"], lambda x, y, z: ((fl + fr) / 2 - s * x, ground_v - s * z)),
        "back": (masks["back"], lambda x, y, z: ((bl + br) / 2 + s * x, ground_v - s * z)),
        # Face points screen-right in "right" and screen-left in "left".
        "right": (masks["right"], lambda x, y, z: ((rl + rr) / 2 + s * y, ground_v - s * z)),
        "left": (masks["left"], lambda x, y, z: ((ll + lr) / 2 - s * y, ground_v - s * z)),
        # Top: face toward image bottom, right paw toward image left.
        "top": (masks["top"], lambda x, y, z: (tcx - tsx * x, tcy + tsy * y)),
        # Underside: face toward image top, right paw toward image left.
        "underside": (masks["underside"], lambda x, y, z: (ucx - usx * x, ucy - usy * y)),
    }
    return views


def reference_images() -> dict[str, Image.Image]:
    """RGB reference picture for each view, matching the pixel grid of its mask."""
    if SHEET is None:
        return {view: Image.open(ROOT / f"{view}-rgb.png").convert("RGB") for view in VIEWS}
    sheet = Image.open(SHEET).convert("RGB")
    tile_w, tile_h = sheet.width // 3, sheet.height // 2
    inset = 6
    tiles = {}
    for index, view in enumerate(VIEWS):
        row, col = divmod(index, 3)
        tile = sheet.crop((col * tile_w, row * tile_h, (col + 1) * tile_w, (row + 1) * tile_h))
        pixels = np.asarray(tile).copy()
        for edge in (pixels[:inset], pixels[-inset:], pixels[:, :inset], pixels[:, -inset:]):
            edge[:] = 255  # hide the divider lines between sheet tiles
        tiles[view] = Image.fromarray(pixels)
    return tiles


def export_references(folder: Path) -> None:
    """Write transparent-background view images and placement data for the Blender setup script.

    For each view: pixel (u0, v0) is where the world origin falls, and px_u / px_v are pixels
    per world unit along the image's horizontal and vertical axes.
    """
    folder.mkdir(parents=True, exist_ok=True)
    placements = {}
    for view, (_, project) in build_views().items():
        u0, v0 = (float(value) for value in project(*(np.float64(0),) * 3))
        du = [float(project(*np.eye(3)[axis])[0]) - u0 for axis in range(3)]
        dv = [float(project(*np.eye(3)[axis])[1]) - v0 for axis in range(3)]
        picture = reference_images()[view]
        whiteness = np.asarray(picture).min(axis=2).astype(np.float32)
        alpha = np.clip((250.0 - whiteness) / 40.0, 0.0, 1.0)  # white background -> transparent
        rgba = np.dstack([np.asarray(picture), (alpha * 255).astype(np.uint8)])
        Image.fromarray(rgba, "RGBA").save(folder / f"{view}.png")
        placements[view] = {
            "file": f"{view}.png",
            "width": picture.width,
            "height": picture.height,
            "u0": u0,
            "v0": v0,
            "px_u": float(np.linalg.norm(du)),
            "px_v": float(np.linalg.norm(dv)),
        }
    (folder / "placements.json").write_text(json.dumps(placements, indent=2))
    print(f"Wrote reference images and placements.json to {folder}")


def carve(names: list[str]) -> tuple[np.ndarray, tuple[np.ndarray, np.ndarray, np.ndarray]]:
    """Intersect the selected views on a regular grid; returns occupancy and the axis arrays."""
    views = build_views()
    xs = np.arange(*BOUNDS["x"], STEP)
    ys = np.arange(*BOUNDS["y"], STEP)
    zs = np.arange(*BOUNDS["z"], STEP)
    gx, gy, gz = np.meshgrid(xs, ys, zs, indexing="ij")
    occupied = np.ones(gx.shape, dtype=bool)
    for name in names:
        mask, project = views[name]
        u, v = project(gx, gy, gz)
        occupied &= hit(mask, u, v)
    return occupied, (xs, ys, zs)


def signed_distance(mask: np.ndarray, blur: float) -> np.ndarray:
    """Pixel-unit signed distance (positive inside) of a mask, lightly blurred to kill stair-steps."""
    inside = distance_transform_edt(mask) - distance_transform_edt(~mask)
    return gaussian_filter(inside.astype(np.float32), blur)


def carve_smooth(names: list[str], blur: float, sigma: float) -> tuple[np.ndarray, tuple[np.ndarray, ...]]:
    """Intersect views as continuous fields (min of signed distances), then blur in 3D.

    Returns the smoothed field (positive inside, in pixels) and the axis arrays.
    """
    views = build_views()
    xs = np.arange(*BOUNDS["x"], STEP)
    ys = np.arange(*BOUNDS["y"], STEP)
    zs = np.arange(*BOUNDS["z"], STEP)
    gx, gy, gz = np.meshgrid(xs, ys, zs, indexing="ij")
    field = np.full(gx.shape, np.inf, dtype=np.float32)
    for name in names:
        mask, project = views[name]
        u, v = project(gx, gy, gz)
        distance = signed_distance(mask, blur * mask.shape[0] / 768)
        # Bilinear lookup; outside the image counts as clearly outside.
        sample = map_coordinates(distance, [v.ravel(), u.ravel()], order=1, mode="nearest").reshape(gx.shape)
        field = np.minimum(field, sample)
    if sigma > 0:
        field = gaussian_filter(field, sigma)
    return field, (xs, ys, zs)


def silhouette_scores(occupied: np.ndarray, axes: tuple[np.ndarray, ...]) -> dict[str, float]:
    """IoU between each input mask and the hull's own projection, as a registration check."""
    views = build_views()
    xs, ys, zs = axes
    gx, gy, gz = np.meshgrid(xs, ys, zs, indexing="ij")
    scores = {}
    for name, (mask, project) in views.items():
        u, v = project(gx[occupied], gy[occupied], gz[occupied])
        height, width = mask.shape
        canvas = np.zeros((height, width), dtype=bool)
        ui, vi = np.rint(u).astype(int), np.rint(v).astype(int)
        keep = (ui >= 0) & (ui < width) & (vi >= 0) & (vi < height)
        canvas[vi[keep], ui[keep]] = True
        canvas = maximum_filter(canvas, size=4)  # close gaps between projected voxel centres
        scores[name] = float((canvas & mask).sum() / max(1, (canvas | mask).sum()))
    return scores


def to_mesh(occupied: np.ndarray, axes: tuple[np.ndarray, ...], field: np.ndarray | None = None, taubin: int = 6) -> trimesh.Trimesh:
    """Keep the largest solid component and extract a watertight surface.

    With a continuous field the surface is the zero level set; otherwise the binary hull is blurred.
    """
    labels, count = label(occupied)
    if count == 0:
        raise RuntimeError("Hull is empty; the views do not overlap.")
    sizes = np.bincount(labels.ravel())[1:]
    solid = labels == (1 + int(np.argmax(sizes)))
    solid = np.pad(solid, 1)
    if field is None:
        verts, faces, _, _ = marching_cubes(gaussian_filter(solid.astype(np.float32), 1.2), level=0.5)
    else:
        padded = np.pad(np.where(solid[1:-1, 1:-1, 1:-1], field, np.minimum(field, 0)), 1, constant_values=-10.0)
        verts, faces, _, _ = marching_cubes(padded, level=0.0)
    xs, ys, zs = axes
    mesh_verts = np.stack(
        [
            np.interp(verts[:, 0] - 1, np.arange(len(xs)), xs),
            np.interp(verts[:, 1] - 1, np.arange(len(ys)), ys),
            np.interp(verts[:, 2] - 1, np.arange(len(zs)), zs),
        ],
        axis=1,
    )
    mesh = trimesh.Trimesh(mesh_verts, faces, process=True)
    trimesh.smoothing.filter_taubin(mesh, iterations=taubin)
    return mesh


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--out", type=Path, default=ROOT / "six-view-hull.glb")
    parser.add_argument("--sheet", type=Path, help="3x2 turnaround sheet image to use instead of the repo masks")
    parser.add_argument("--refs", type=Path, help="also write reference images + placements.json to this folder")
    parser.add_argument("--four", action="store_true", help="use only front/back/left/right")
    parser.add_argument("--smooth", type=float, default=4.0, metavar="VOXELS",
                        help="3D blur of the distance field in voxels (0 = old stepped binary hull)")
    parser.add_argument("--mask-blur", type=float, default=3.0, metavar="PX",
                        help="2D blur of each mask's distance field in pixels")
    parser.add_argument("--taubin", type=int, default=10, help="volume-preserving mesh smoothing passes")
    parser.add_argument("--blender", action="store_true", help="open the result in Blender")
    args = parser.parse_args()
    global SHEET
    SHEET = args.sheet

    names = ["front", "back", "right", "left"] + ([] if args.four else ["top", "underside"])
    if args.smooth > 0:
        field, axes = carve_smooth(names, args.mask_blur, args.smooth)
        occupied = field > 0
    else:
        occupied, axes = carve(names)
        field = None
    print(f"Views: {', '.join(names)}; occupied voxels: {int(occupied.sum())}")
    for name, iou in silhouette_scores(occupied, axes).items():
        print(f"  {name:10s} silhouette IoU {iou:.3f}")
    mesh = to_mesh(occupied, axes, field, args.taubin)
    # glTF is Y-up/-Z-forward; Blender's importer converts back to Z-up with +Y toward the face.
    mesh.apply_transform(np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], dtype=float))
    mesh.export(args.out)
    print(f"Wrote {args.out}: {len(mesh.vertices)} vertices, watertight={mesh.is_watertight}")

    if args.refs:
        export_references(args.refs)

    if args.blender:
        blender = shutil.which("blender")
        if blender is None:
            raise SystemExit("blender not found on PATH")
        expr = (
            "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True); "
            f"bpy.ops.import_scene.gltf(filepath={str(args.out.resolve())!r})"
        )
        subprocess.Popen([blender, "--python-expr", expr])


if __name__ == "__main__":
    main()
