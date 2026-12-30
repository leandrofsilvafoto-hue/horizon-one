# Blender works out how much light reaches every corner of the mothership, so that gaps, pipes and hangars get soft shadows for free.
# Run through tools/bake-carrier.mjs. Arguments after --: folder with <name>.places and <name>.faces files, names, output file.
import struct, sys
from pathlib import Path
import bpy
import numpy as np

folder, names, target = Path(sys.argv[1]), sys.argv[2].split(','), sys.argv[3]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 48
world = bpy.data.worlds.new('space')
scene.world = world
world.light_settings.distance = 7  # metres: further away things do not darken each other

skin = bpy.data.materials.new('skin')
things = []
for name in names:
    places = np.fromfile(folder / f'{name}.places', dtype='<f4').reshape(-1, 3)
    ways = np.fromfile(folder / f'{name}.ways', dtype='<f4').reshape(-1, 3)
    n = len(places)
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(n)
    mesh.vertices.foreach_set('co', places.ravel())
    mesh.loops.add(n)
    mesh.loops.foreach_set('vertex_index', np.arange(n, dtype=np.int32))
    mesh.polygons.add(n // 3)
    mesh.polygons.foreach_set('loop_start', np.arange(0, n, 3, dtype=np.int32))
    mesh.update(calc_edges=True)
    mesh.normals_split_custom_set(ways)
    mesh.materials.append(skin)
    colours = mesh.color_attributes.new('shade', 'FLOAT_COLOR', 'CORNER')
    mesh.color_attributes.active_color = colours
    thing = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(thing)
    things.append(thing)

out = b''
for thing in things:
    bpy.ops.object.select_all(action='DESELECT')
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    colours = thing.data.color_attributes['shade']
    got = np.empty(len(colours.data) * 4, dtype=np.float32)
    colours.data.foreach_get('color', got)
    shade = np.clip(got[::4], 0, 1)
    # Corners that touch in one place and face the same way share one value, which takes out the grain.
    places, ways = np.empty(len(shade) * 3, dtype=np.float32), np.fromfile(folder / f'{thing.name}.ways', dtype='<f4').reshape(-1, 3)
    thing.data.vertices.foreach_get('co', places)
    key = np.concatenate([np.round(places.reshape(-1, 3) * 50), np.round(ways * 4)], axis=1).astype(np.int64)
    _, own = np.unique(key, axis=0, return_inverse=True)
    own = own.ravel()
    shade = (np.bincount(own, shade) / np.bincount(own))[own]
    print(thing.name, len(shade), 'mean', round(float(shade.mean()), 3), 'under a third', round(float((shade < 0.33).mean()), 3), flush=True)
    out += struct.pack('<I', len(shade)) + np.round(shade * 15).astype(np.uint8).tobytes()
Path(target).write_bytes(out)
