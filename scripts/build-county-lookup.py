#!/usr/bin/env python3
"""Build a lazy U.S. county lookup and collector labels from a Census cartographic archive."""

import gzip
import json
import pathlib
import subprocess
import sys
import tempfile
import zipfile


def main():
    root = pathlib.Path(__file__).resolve().parents[1]
    archive = pathlib.Path(sys.argv[1]).resolve()
    with tempfile.TemporaryDirectory() as directory:
        with zipfile.ZipFile(archive) as data:
            source = next(name for name in data.namelist() if name.endswith(".shp"))
            for name in data.namelist():
                if name.startswith(source[:-4] + ".") and "/" not in name:
                    data.extract(name, directory)
        geo = pathlib.Path(directory) / "counties.json"
        subprocess.run([
            "ogr2ogr", "-f", "GeoJSON", "-t_srs", "EPSG:4326", "-wrapdateline",
            "-select", "GEOID,NAMELSAD,STATE_NAME", "-simplify", "0.00075",
            "-lco", "COORDINATE_PRECISION=4", geo, pathlib.Path(directory) / source,
        ], check=True)
        features = json.loads(geo.read_text())["features"]
    rows = []
    names = {}
    for feature in sorted(features, key=lambda feature: feature["properties"]["GEOID"]):
        detail = feature["properties"]
        county = detail["GEOID"]
        if len(county) != 5 or not county.isdecimal():
            raise ValueError("Expected a U.S. Census county GEOID")
        names[county] = detail["NAMELSAD"]
        names[county[:2]] = detail["STATE_NAME"]
        geometry = feature["geometry"]
        kind = geometry["type"]
        if kind not in ("Polygon", "MultiPolygon"):
            raise ValueError("Unexpected boundary geometry: " + kind)
        polygons = geometry["coordinates"] if kind == "MultiPolygon" else [geometry["coordinates"]]
        for polygon in polygons:
            rings = [
                [round(coordinate * 10_000) for point in ring for coordinate in point[:2]]
                for ring in polygon
            ]
            outer = rings[0]
            bounds = [min(outer[::2]), min(outer[1::2]), max(outer[::2]), max(outer[1::2])]
            delta_rings = [
                ring[:2] + [value - ring[index - 2] for index, value in enumerate(ring) if index >= 2]
                for ring in rings
            ]
            rows.append([county, *bounds, delta_rings])
    catalog = root / "scripts/telemetry-collector/us-county-names.json"
    catalog.write_text(json.dumps(names, ensure_ascii=False, indent=2) + "\n")
    dataset = root / "apps/web/public/telemetry/us-counties-2025.json.gz"
    data = json.dumps(rows, separators=(",", ":")).encode()
    dataset.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    print(f"{len(names):,} counties; {len(rows):,} polygons; {dataset.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
