#!/usr/bin/env python3
"""Prepare rig-compatible browser LODs from the approved Gopher Slingshot wardrobe."""
from __future__ import annotations

import argparse
import io
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components


def strand_lod(glb, mesh, fraction, seed):
    """Keep complete, spatially distributed strand islands with their skinning and morphs."""
    prim, = mesh["primitives"]
    faces = glb.get(prim["indices"]).reshape(-1, 3)
    positions = glb.get(prim["attributes"]["POSITION"])
    graph = coo_matrix((np.ones(faces.size, "u1"),
                       (faces.ravel(), faces[:, [1, 2, 0]].ravel())),
                      shape=(len(positions), len(positions))).tocsr()
    count, islands = connected_components(graph, directed=False)
    # Seeded uniform sampling leaves no bands/patches from the input ordering.
    keep = np.random.default_rng(seed).random(count) < fraction
    used, indices = np.unique(faces[keep[islands[faces[:, 0]]]].ravel(), return_inverse=True)
    prim["indices"] = glb.put(indices, 5123, "SCALAR", 34963)
    for name, old_index in prim["attributes"].items():
        old = glb.doc["accessors"][old_index]
        component = 5126 if old.get("normalized") else old["componentType"]
        prim["attributes"][name] = glb.put(glb.get(old_index)[used], component,
                                            old["type"], 34962, bounds=name == "POSITION")
    for target in prim.get("targets", []):
        for name, old_index in target.items():
            target[name] = glb.put(glb.get(old_index)[used], bounds=name == "POSITION", sparse=True)


def base_geometry(wardrobe, source, output):
    """Preserve every mesh, animation, eye feature, and body corrective in the LOD."""
    glb = wardrobe.GLB(source)
    for idx, label, fraction in (
        (5, "Modeled short fur • instep L", 0.17),
        (8, "Fine fibers on rounded tail", 0.15),
        (11, "Folded fur filaments", 0.06),
        (14, "Modeled short fur • muzzle L", 0.24),
    ):
        mesh = glb.doc["meshes"][idx]
        if mesh["name"] != label:
            raise ValueError(f"Unexpected source mesh: {mesh['name']!r}, expected {label!r}")
        strand_lod(glb, mesh, fraction, seed=797 + idx)
    for texture in glb.doc["images"]:
        if texture.get("name") != "gopher-strand-normal":
            continue
        view = glb.doc["bufferViews"][texture["bufferView"]]
        start = view.get("byteOffset", 0)
        image = Image.open(io.BytesIO(glb.buf[start:start + view["byteLength"]]))
        image.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        image.save(buf, "PNG", optimize=True)
        texture["bufferView"] = glb.view(buf.getvalue())
    wardrobe.compact(glb)
    glb.save(output)


def significant_targets(glb, primitive):
    """Omit rigid/zero morphs to avoid allocating GPU pages that never move."""
    return {i: glb.get(target["POSITION"])
            for i, target in enumerate(primitive.get("targets", []))
            if (a := glb.doc["accessors"][target["POSITION"]])
            and max(abs(x) for x in a["min"] + a["max"]) > 0.0006}


def fused_primitive(glb, material, pieces):
    """Batch disconnected garment pieces; pad missing morphs only within a fabric batch."""
    attrs = {}
    indices, offset = [], 0
    target_ids = sorted({slot for _, poses in pieces for slot in poses})
    values = {slot: [] for slot in target_ids}
    for primitive, poses in pieces:
        source = primitive["attributes"]
        positions = glb.get(source["POSITION"])
        for key in ("POSITION", "NORMAL", "JOINTS_0", "WEIGHTS_0"):
            attrs.setdefault(key, []).append(glb.get(source[key]))
        indices.append(glb.get(primitive["indices"]) + offset)
        offset += len(positions)
        for slot in target_ids:
            values[slot].append(poses.get(slot, np.zeros_like(positions)))
    accessors = {}
    for key, arrays in attrs.items():
        values_array = np.concatenate(arrays)
        comp = 5123 if key == "JOINTS_0" else 5126
        kind = "VEC3" if values_array.shape[1] == 3 else "VEC4"
        accessors[key] = glb.put(values_array, comp, kind, 34962, bounds=key == "POSITION")
    index_type = 5123 if offset <= 65535 else 5125
    result = {"attributes": accessors,
              "indices": glb.put(np.concatenate(indices), index_type, "SCALAR", 34963),
              "material": material}
    if target_ids:
        result["targets"] = [
            {"POSITION": glb.put(np.concatenate(values[slot]), bounds=True, sparse=True)}
            for slot in target_ids
        ]
    return result, target_ids


def wardrobe_geometry(wardrobe, source, raw, output):
    """Fit fabric off the canonical body and retain only outfit drawables and the common rig."""
    initial = wardrobe.GLB
    source_mesh = initial(raw)
    if source_mesh.doc.get("textures"):
        raise ValueError(f"{raw} has new textures; extend material remapping before exporting.")
    material_count = len(source_mesh.doc["materials"])

    class Capture(initial):
        def save(self, path):
            doc = self.doc
            garment_id = len(doc["nodes"]) - 1
            garment_node = doc["nodes"].pop()
            rig_node = next(node for node in doc["nodes"] if garment_id in node.get("children", []))
            rig_node["children"].remove(garment_id)
            garment = doc["meshes"][garment_node["mesh"]]
            names = garment["extras"]["targetNames"]
            by_material = defaultdict(list)
            material_offset = len(doc["materials"]) - material_count
            for p in garment["primitives"]:
                p["material"] -= material_offset
                poses = significant_targets(self, p)
                by_material[(p["material"], bool(poses))].append((p, poses))

            for node in doc["nodes"]:
                for key in ("mesh", "skin", "weights"):
                    node.pop(key, None)
            doc["meshes"] = []
            doc["materials"] = doc["materials"][material_offset:]
            for key in ("images", "textures", "samplers", "animations", "extensionsUsed", "extensionsRequired"):
                doc.pop(key, None)
            for (material, soft), pieces in sorted(by_material.items()):
                primitive, targets = fused_primitive(self, material, pieces)
                name = f"Wardrobe {raw.stem} {'fabric' if soft else 'trim'} {material}"
                mesh = {"name": name, "primitives": [primitive]}
                if targets:
                    mesh.update(weights=[0] * len(targets),
                                extras={"targetNames": [names[i] for i in targets]})
                idx = len(doc["meshes"])
                doc["meshes"].append(mesh)
                rig_node["children"].append(len(doc["nodes"]))
                doc["nodes"].append({"name": name, "mesh": idx, "skin": 0})
            wardrobe.compact(self)
            super().save(path)

    wardrobe.GLB = Capture
    try:
        wardrobe.merge(source, raw, output, mask=False)
    finally:
        wardrobe.GLB = initial


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("wardrobe", type=Path, help="Extracted wardrobe or committed wardrobe source directory")
    parser.add_argument("output", type=Path, help="Temporary uncompressed LOD directory")
    parser.add_argument("--only", default="", help="classic or the roster filename without .glb")
    args = parser.parse_args()
    sys.path.insert(0, str(args.wardrobe.resolve()))
    import wardrobe
    source = args.wardrobe / "base" / "Classic Gopher - Rounded Shoulders and Dig.glb"
    if not source.is_file():
        source = args.wardrobe.parent / "classic-gopher.glb"
    if not source.is_file():
        parser.error("Missing canonical Classic GLB; hydrate it with git lfs pull.")
    args.output.mkdir(parents=True, exist_ok=True)
    if args.only in ("", "classic"):
        base_geometry(wardrobe, source, args.output / "classic.glb")
    for raw in sorted((args.wardrobe / "source-meshes").glob("*.glb")):
        if args.only in ("", raw.stem):
            wardrobe_geometry(wardrobe, source, raw, args.output / raw.name)


if __name__ == "__main__":
    main()
