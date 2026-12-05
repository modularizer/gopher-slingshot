#!/usr/bin/env bash
# Replace the classic gopher GLB with the newest .glb in the downloads folder.
# Usage: scripts/update-gopher-glb.sh [downloads-dir]   (default: ~/Downloads)
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dest="$repo/assets/characters/classic-gopher/classic-gopher.glb"
manifest="$repo/assets/characters/classic-gopher/manifest.json"
downloads="${1:-$HOME/Downloads}"

[[ -d "$downloads" ]] || { echo "No such directory: $downloads" >&2; exit 1; }

# Newest top-level .glb by modification time; NUL-delimited so odd filenames are safe.
latest="$(find "$downloads" -maxdepth 1 -type f -iname '*.glb' -printf '%T@ %p\0' \
  | sort -z -rn | head -z -n1 | cut -z -d' ' -f2- | tr -d '\0')"
[[ -n "$latest" ]] || { echo "No .glb files found in $downloads" >&2; exit 1; }

[[ "$(head -c 4 "$latest")" == "glTF" ]] || { echo "Not a binary glTF file: $latest" >&2; exit 1; }

if cmp -s "$latest" "$dest"; then
  echo "Already up to date: $latest is identical to the current model."
  exit 0
fi

cp -- "$latest" "$dest"
echo "Replaced $(basename "$dest") with $latest ($(stat -c %s "$dest") bytes)"

# Keep the checksum manifest in step when it exists.
if [[ -f "$manifest" ]]; then
  python3 - "$repo" "$manifest" <<'PY'
import hashlib, json, pathlib, sys
repo, manifest = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
data = json.loads(manifest.read_text())
for entry in data["files"]:
    if entry["path"].endswith("/classic-gopher.glb"):
        blob = (repo / entry["path"]).read_bytes()
        entry["size"], entry["sha256"] = len(blob), hashlib.sha256(blob).hexdigest()
manifest.write_text(json.dumps(data, indent=2) + "\n")
print("Updated manifest.json checksum")
PY
fi
echo "Review with git status, then commit."
