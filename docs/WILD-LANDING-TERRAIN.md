# Approximate land cover for replay scenery

This optional visual fallback uses [NASA MODIS MCD12C1](https://ladsweb.modaps.eosdis.nasa.gov/missions-and-measurements/products/MCD12C1/) land-cover classes for 2012, not live imagery. The [indexed CC0 raster](https://commons.wikimedia.org/wiki/File:MCD12C1_A2012001_051_2013178154403_LCT-1.png) by Ivan Shmakov is a public-domain NASA data export. Land-cover classes are binned at 0.5° for offline lookup, then combined with scored elevation. The map is approximate, especially for small islands, lakes, coastlines, and places developed since 2012. Water uses an ocean visual stand-in; the classification does not change the shot physics or score.

To regenerate from the [pinned PNG](https://upload.wikimedia.org/wikipedia/commons/6/60/MCD12C1_A2012001_051_2013178154403_LCT-1.png), run `python3 scripts/generate-wild-land-cover.py MCD12C1_A2012001_051_2013178154403_LCT-1.png` with Pillow installed. The script checks the published file checksum.
