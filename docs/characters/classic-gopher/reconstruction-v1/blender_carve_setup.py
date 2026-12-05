"""Build a Blender start file for carving the Classic Gopher from a visual-hull block.

Imports the block, voxel-remeshes it, turns on X symmetry for sculpting, and places the six
reference pictures as image empties that show only in their own orthographic view.

Run (after reconstruct_visual_hull_six_views.py --refs <folder> has written the inputs):
    blender -b --python blender_carve_setup.py -- <block.glb|box> <refs-folder> <out.blend>
Pass "box" instead of a glTF file to start from a plain rectangular block.
Units: 1 Blender unit = standing height. Z up, +Y toward the face, +X toward the right paw.
"""

import json
import math
import sys
from pathlib import Path

import bpy

# Plain block (units): slightly larger than the reference silhouettes so every cut removes wood.
BOX_HALF_WIDTH, BOX_HALF_DEPTH, BOX_HEIGHT = 0.44, 0.36, 1.02
BOX_VOXEL_SIZE = 0.008
VOXEL_SIZE = 0.006  # remesh resolution in units (about 0.6% of the gopher's height)

# Euler XYZ rotations that face each image plane toward its viewer with the right orientation.
ROTATIONS = {
    "front": (90, 0, 180),
    "back": (90, 0, 0),
    "right": (90, 0, 90),
    "left": (90, 0, -90),
    "top": (0, 0, 180),
    "underside": (0, 180, 0),
}


def import_block(path: Path) -> bpy.types.Object:
    """Import the glTF block and return it as a single mesh object with its origin at the world origin."""
    bpy.ops.import_scene.gltf(filepath=str(path))
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not meshes:
        raise SystemExit(f"No mesh found in {path}")
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    block = bpy.context.view_layer.objects.active
    for parent in [obj for obj in bpy.context.scene.objects if obj.type == "EMPTY" and not obj.children]:
        bpy.data.objects.remove(parent)  # glTF import leaves an empty root behind
    block.parent = None
    block.matrix_world.identity()
    block.name = "GopherBlock"
    return block


def make_box() -> bpy.types.Object:
    """Create a rectangular block standing on the ground plane, centred on X and Y."""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, BOX_HEIGHT / 2))
    block = bpy.context.view_layer.objects.active
    block.scale = (BOX_HALF_WIDTH * 2, BOX_HALF_DEPTH * 2, BOX_HEIGHT)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    block.name = "GopherBlock"
    return block


def prepare_block(block: bpy.types.Object, voxel_size: float = VOXEL_SIZE) -> None:
    """Remesh to even voxels, shade smooth, add a wood-like material and enable sculpt symmetry."""
    block.data.remesh_voxel_size = voxel_size
    block.data.use_remesh_preserve_volume = True
    bpy.ops.object.voxel_remesh()
    bpy.ops.object.shade_smooth()
    material = bpy.data.materials.new("Wood")
    material.use_nodes = True
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (0.62, 0.42, 0.24, 1.0)
    shader.inputs["Roughness"].default_value = 0.65
    block.data.materials.clear()
    block.data.materials.append(material)
    block.use_mesh_mirror_x = True  # edit-mode and weight-paint mirroring
    bpy.context.scene.tool_settings.sculpt.use_symmetry_x = True  # sculpt-mode mirroring


def add_references(folder: Path) -> None:
    """Add each view's picture as an image empty aligned to the world origin and the block's scale."""
    placements = json.loads((folder / "placements.json").read_text())
    collection = bpy.data.collections.new("References")
    bpy.context.scene.collection.children.link(collection)
    for view, info in placements.items():
        image = bpy.data.images.load(str(folder / info["file"]))
        empty = bpy.data.objects.new(f"ref_{view}", None)
        empty.empty_display_type = "IMAGE"
        empty.data = image
        empty.empty_display_size = 1.0  # image's longer side = 1 unit before scaling
        # Scale so one world unit spans the measured number of pixels in each direction.
        empty.scale = (info["width"] / info["px_u"], info["height"] / info["px_v"], 1.0)
        # Shift the image so the world origin lands on the pixel that matches it.
        empty.empty_image_offset = (-info["u0"] / info["width"], -(info["height"] - info["v0"]) / info["height"])
        empty.rotation_euler = tuple(math.radians(angle) for angle in ROTATIONS[view])
        empty.show_empty_image_only_axis_aligned = True  # visible only in its own orthographic view
        empty.show_empty_image_perspective = False
        empty.use_empty_image_alpha = True
        empty.color = (1.0, 1.0, 1.0, 0.45)
        empty.show_in_front = False
        collection.objects.link(empty)


def main() -> None:
    arguments = sys.argv[sys.argv.index("--") + 1 :]
    if len(arguments) != 3:
        raise SystemExit("usage: blender -b --python blender_carve_setup.py -- <block.glb|box> <refs-folder> <out.blend>")
    block_path, refs_folder, output = Path(arguments[0]), Path(arguments[1]), Path(arguments[2])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if arguments[0] == "box":
        block = make_box()
        prepare_block(block, BOX_VOXEL_SIZE)
    else:
        block = import_block(block_path)
        prepare_block(block)
    add_references(refs_folder)
    bpy.ops.wm.save_as_mainfile(filepath=str(output))
    print(f"Saved {output}: {len(block.data.vertices)} vertices")


main()
