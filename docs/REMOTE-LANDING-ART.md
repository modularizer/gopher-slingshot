# Remote landing panorama art

These are representative environments, not photographs of the shot coordinates.
Each land fallback is a full 2:1 equirectangular photograph from Poly Haven,
converted from its 1K Radiance HDR rendition to a display-referred 1024×512
WebP with no cropping or seam changes. All sources are [CC0](https://polyhaven.com/license).

| Runtime asset   | Source                                                             | Photographer    |
| --------------- | ------------------------------------------------------------------ | --------------- |
| `forest.webp`   | [Forest Slope](https://polyhaven.com/a/forest_slope)               | Andreas Mischok |
| `dry.webp`      | [Goegap](https://polyhaven.com/a/goegap)                           | Greg Zaal       |
| `open.webp`     | [Dreifaltigkeitsberg](https://polyhaven.com/a/dreifaltigkeitsberg) | Andreas Mischok |
| `mountain.webp` | [Klippad Dawn 1](https://polyhaven.com/a/klippad_dawn_1)           | Greg Zaal       |
| `snow.webp`     | [Snowy Field](https://polyhaven.com/a/snowy_field)                 | Andreas Mischok |

The clear-water and overcast **open-water** panoramas are original procedural
art for this game. They show no coastline or vessel, so open-ocean shots are
never shown on a beach. Regenerate them with
`python3 scripts/generate-open-ocean.py` (NumPy and Pillow).
