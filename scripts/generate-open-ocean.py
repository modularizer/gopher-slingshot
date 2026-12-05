"""Render the game's two original 360° open-water standoff panoramas (NumPy, Pillow)."""

from pathlib import Path

import numpy as np
from PIL import Image


W, H = 1280, 640
LON, LAT = np.meshgrid(
    (np.arange(W) + 0.5) / W * (2 * np.pi),
    np.pi / 2 - (np.arange(H) + 0.5) / H * np.pi,
)
X, Z, Y = np.sin(LON) * np.cos(LAT), np.cos(LON) * np.cos(LAT), np.sin(LAT)


def rgb(values):
    """Use an RGB vector broadcast across the environment."""
    return np.array(values, dtype=float)


def waves(x, z):
    """Bounded derivatives of a multi-directional shallow capillary wave field."""
    dx = np.zeros_like(x)
    dz = np.zeros_like(z)
    for a, b, weight in [(1.7, 0.8, .13), (.8, -4.7, .08), (-7.3, 3.3, .04), (10.3, 5.8, .028), (-14.7, 12.4, .018)]:
        sample = np.cos(x * a + z * b + a) * weight
        dx += sample * (a / np.hypot(a, b))
        dz += sample * (b / np.hypot(a, b))
    return dx, dz


def noise(x, y, z):
    """Continuous deterministic value noise, including across the spherical seam."""
    ix, iy, iz = np.floor(x), np.floor(y), np.floor(z)
    tx, ty, tz = x - ix, y - iy, z - iz
    tx, ty, tz = (v * v * (3 - 2 * v) for v in (tx, ty, tz))
    result = np.zeros_like(x)
    for a in range(2):
        for b in range(2):
            for c in range(2):
                dot = 127.1 * (ix + a) + 311.7 * (iy + b) + 74.7 * (iz + c)
                weight = (tx if a else 1 - tx) * (ty if b else 1 - ty) * (tz if c else 1 - tz)
                result += np.mod(np.sin(dot) * 43758.5453, 1) * weight
    return result


def skies(x, y, z, overcast):
    """Sample a continuous diffuse sky and cloud field with no longitude seam."""
    horizon = rgb([176, 188, 193] if overcast else [172, 213, 239])
    zenith = rgb([84, 104, 124] if overcast else [35, 119, 197])
    up = np.minimum(1, np.maximum(0, y)) ** .6
    background = horizon + up[..., None] * (zenith - horizon)
    cloud = np.zeros_like(x)
    for scale, weight in [(4.1, .59), (9.5, .24), (23.7, .12), (52.0, .05)]:
        cloud += noise(scale * x + 13.5, scale * y * 1.8 + 3.8, scale * z - 8.4) * weight
    haze = np.clip((cloud - (.31 if overcast else .53)) / .17, 0, 1)
    haze = haze * haze * (3 - 2 * haze) * np.clip(y * 12, 0, 1)
    cloud_tint = rgb([188, 197, 200] if overcast else [249, 249, 245])
    return background * (1 - haze[..., None]) + cloud_tint * haze[..., None]


def panorama(overcast: bool):
    """Reflect the procedural sky over a real spherical panorama of unbroken sea."""
    depth = np.maximum(-Y, .013)
    distance = 1.9 / depth
    dx, dz = waves(X * distance, Z * distance)
    nx = -dx * (1.22 if overcast else .74) * np.clip(19 / distance, .22, 1)
    nz = -dz * (1.22 if overcast else .74) * np.clip(19 / distance, .22, 1)
    inv = 1 / np.sqrt(1 + nx * nx + nz * nz)
    nx, ny, nz = nx * inv, inv, nz * inv
    dot = np.clip(-(X * nx + Y * ny + Z * nz), 0, 1)
    reflected = skies(X + 2 * dot * nx, Y + 2 * dot * ny, Z + 2 * dot * nz, overcast)
    water = rgb([22, 58, 76] if overcast else [9, 91, 117])
    fresnel = (.15 + .61 * (1 - dot) ** 4)[..., None]
    sea = water + (reflected - water) * fresnel
    deep = .35 * np.exp(-depth * 6)
    sea = sea + (rgb([137, 166, 180]) - sea) * deep[..., None]
    foam = np.maximum(np.hypot(dx, dz) - .205, 0) * np.clip(depth * 45, 0, 1)
    sea += foam[..., None] * (90 if overcast else 44)
    sky = skies(X, Y, Z, overcast)
    if not overcast:
        sun = np.exp(-(1 - np.clip(.78 * X + .32 * Y + .538 * Z, -1, 1)) * 34)
        sky += sun[..., None] * rgb([75, 64, 42])
        glints = np.maximum(0, .78 * (X + 2 * dot * nx) + .32 * (Y + 2 * dot * ny) + .538 * (Z + 2 * dot * nz)) ** 35
        sea += glints[..., None] * rgb([80, 75, 59])
    mix = np.clip((Y + .004) / .008, 0, 1)[..., None]
    return Image.fromarray(np.clip(sea * (1 - mix) + sky * mix, 0, 255).astype(np.uint8))


if __name__ == "__main__":
    assets = Path(__file__).resolve().parent.parent / "apps/web/public/landing-scenes"
    for name, clouds in [("ocean", False), ("ocean-overcast", True)]:
        panorama(clouds).save(assets / f"{name}.webp", quality=84, method=6)
