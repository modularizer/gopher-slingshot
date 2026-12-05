"""Build a coarse 3D visual hull from the neutral Classic Gopher 2D core masks.

This script verifies that the four view masks are usable as geometric constraints.
It is NOT an artist-quality model, rig, texturing pipeline, or physical scan.
Requires: pip install pillow numpy scipy scikit-image trimesh.
Run: python reconstruct_visual_hull.py
"""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes
import trimesh

ROOT = Path(__file__).resolve().parent
RESOLUTION = 128


def load_mask(name: str) -> np.ndarray:
    """Load a fixed 768px grayscale mask, rejecting incompatible images."""
    im = Image.open(ROOT / f"{name}-core-mask.png").convert("L")
    if im.size != (768, 768):
        raise ValueError(f"Unexpected mask size: {name}: {im.size}")
    return np.asarray(im) > 127


def sample(mask: np.ndarray, horizontal: np.ndarray, vertical: np.ndarray) -> np.ndarray:
    """Sample the orthographic binary silhouettes at regular pixel coordinates."""
    u = np.clip(np.rint(horizontal).astype(np.int64), 0, 767)
    v = np.clip(np.rint(vertical).astype(np.int64), 0, 767)
    return mask[v, u]


def main() -> None:
    """Intersect four approximate views and export a low-detail watertight hull."""
    front = load_mask("front")
    back = load_mask("back")
    right = load_mask("right")
    left = load_mask("left")

    # Z points up, positive Y points toward the gopher's face.
    xs = np.linspace(-1.12, 1.12, RESOLUTION)
    ys = np.linspace(-1.12, 1.12, RESOLUTION)
    zs = np.linspace(-0.06, 1.08, RESOLUTION)
    z_coords = 620 - 464 * zs[:, None]
    front_x = sample(front, 384 + 192 * xs[None, :], z_coords)
    back_x = sample(back, 384 - 192 * xs[None, :], z_coords)
    right_y = sample(right, 358 + 156 * ys[None, :], z_coords)
    left_y = sample(left, 418 - 156 * ys[None, :], z_coords)
    occupied = (front_x & back_x)[:, None, :] & (right_y & left_y)[:, :, None]

    # Keep surface inside grid; soften the stair-stepping before iso-surfacing.
    occupied[[0, -1], :, :] = False
    occupied[:, [0, -1], :] = False
    occupied[:, :, [0, -1]] = False
    field = gaussian_filter(occupied.astype(np.float32), sigma=1.1)
    vertices, faces, _, _ = marching_cubes(field, level=0.50)
    # marching_cubes returns Z/Y/X index order.
    vertices_xyz = np.stack([
        np.interp(vertices[:, 2], np.arange(RESOLUTION), xs),
        np.interp(vertices[:, 1], np.arange(RESOLUTION), ys),
        np.interp(vertices[:, 0], np.arange(RESOLUTION), zs),
    ], axis=1)
    mesh = trimesh.Trimesh(vertices=vertices_xyz, faces=faces, process=True)
    if len(mesh.vertices) < 100 or not mesh.is_watertight:
        raise RuntimeError("Reconstruction mask/hull validation failed")
    destination = ROOT / "coarse-visual-hull.glb"
    mesh.export(destination)
    print(f"Wrote {destination}: {len(mesh.vertices)} vertices, watertight={mesh.is_watertight}")


if __name__ == "__main__":
    main()