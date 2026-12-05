"""Render an equirectangular flight texture from the bundled public-domain NOAA ETOPO1 grid."""

from base64 import b64decode
from pathlib import Path
import re

import numpy as np
from PIL import Image


def render(height: np.ndarray) -> Image.Image:
    """Shade land cover, relief and ocean depth without painting artificial coastlines."""
    lat = np.linspace(90, -90, height.shape[0])[:, None]
    depth = np.clip(-height / 6100, 0, 1)
    elevation = np.clip(height / 4900, 0, 1)
    warm = np.exp(-((np.abs(lat) - 27) / 11) ** 2) * 0.87
    east = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) / 2800
    north = np.gradient(height, axis=0) / 2300
    shade = np.clip(east + north, -0.22, 0.22)
    ocean = np.stack((8 + 31 * (1 - depth) ** 4, 30 + 61 * (1 - depth) ** 4, 70 + 59 * (1 - depth) ** 3), axis=-1)
    land = np.stack((68 + 76 * warm + 64 * elevation, 103 + 39 * warm + 30 * elevation, 70 + 23 * warm + 53 * elevation), axis=-1)
    ice = np.clip((np.abs(lat) - 65) / 15 + np.maximum(elevation - 0.57, 0) * 1.55, 0, 1)
    land += (np.array([213, 222, 220]) - land) * ice[..., None]
    coast = np.clip((height + 3) / 12, 0, 1)[..., None]
    rgb = (ocean * (1 - coast) + land * coast) * (1 + shade[..., None])
    return Image.fromarray(np.clip(rgb, 0, 255).astype("uint8"), "RGB")


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    src = root / "apps/web/src/terrain/terrain-data.generated.ts"
    encoded = re.search(r'heightsBase64:\s*"([A-Za-z0-9+/=]+)"', src.read_text())
    if not encoded:
        raise ValueError("Bundled NOAA terrain data was not found")
    grid = np.frombuffer(b64decode(encoded[1]), dtype="<i2").reshape(361, 721).astype(float)
    # Longitude begins at -180°; the +180° sample repeats the first column.
    texture = render(grid[:360, :720])
    texture.save(root / "apps/web/public/launch-scenes/flight-earth.webp", method=6, quality=89)
