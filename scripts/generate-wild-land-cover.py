#!/usr/bin/env python3
"""Build a small flight-replay land-cover grid from the CC0 MODIS 2012 raster."""
from collections import Counter
from hashlib import sha1
from itertools import groupby
from pathlib import Path
import sys

from PIL import Image

# Indexed palette in the exact pinned 2012 Commons export, not MODIS class IDs.
SOURCE_SHA1 = "9b8a065f0a2e8f28b82c0264a328acb5e4a01d6f"

source = Path(sys.argv[1])
if sha1(source.read_bytes()).hexdigest() != SOURCE_SHA1:
    raise ValueError("Input is not the documented 2012 MODIS indexed PNG")
img = Image.open(source)
if img.mode != "P" or img.size != (7200, 3600):
    raise ValueError("Expected an indexed 0.05-degree plate carrée source")

# water, permanent ice, grass, barren, conifer, open shrub, open savanna,
# wetland, crops, deciduous forest, deciduous forest, forest, grass/shrub,
# built-up, mixed crops, woody savanna, tropical forest.
classes = "wsodfdooooffoooff"
rows = []
for y in range(0, 3600, 10):
    row = []
    for x in range(0, 7200, 10):
        data = img.crop((x, y, x + 10, y + 10)).tobytes()
        count = Counter(classes[pixel] for pixel in data)
        row.append(count.most_common(1)[0][0])
    rows.append("".join(str(len(list(run))) + cover for cover, run in groupby(row)))

root = Path(__file__).resolve().parents[1]
output = root / "apps/web/src/gopher/wildLandCover.generated.ts"
output.write_text(
    "/** NASA MODIS 2012 dominant 0.5° cover. See docs/WILD-LANDING-TERRAIN.md. */\n"
    "export const wildLandCover = [\n"
    + "".join(f'  "{row}",\n' for row in rows)
    + "] as const;\n"
)
