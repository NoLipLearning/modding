"""Builds Paid Leave PD's street-furniture models and exports one small .glb each.

Run: python tools/blender/street-props.py <out_dir>   (needs `pip install bpy`; Python 3.11)
Style: chunky, slightly goofy, bevelled low-poly blocks in flat colours. The game toonifies
materials on load, so only base colour and roughness matter. Origin = centre of the footprint
on the ground; +Z in Blender (up) becomes +Y in glTF; the "front" faces -Y in Blender (+Z in game).
"""
import math
import sys

import bpy
from mathutils import Vector

OUT = sys.argv[-1]
MATS = {}


def mat(name, rgb, rough=0.7, metal=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*[c ** 2.2 for c in rgb], 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    MATS[name] = m
    return m


def hexc(h):
    return ((h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255)


def _finish(o, m, bevel):
    o.data.materials.append(m)
    if bevel:
        mod = o.modifiers.new("b", "BEVEL")
        mod.width = bevel
        mod.segments = 1
        mod.limit_method = "ANGLE"
    return o


def box(size, loc, m, bevel=0.015, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return _finish(o, m, bevel)


def cyl(r, h, loc, m, verts=10, rot=(0, 0, 0), r2=None, bevel=0.0):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=loc, rotation=rot)
    return _finish(bpy.context.object, m, bevel)


def sphere(r, loc, m, seg=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(4, seg // 2), radius=r, location=loc)
    o = _finish(bpy.context.object, m, 0)
    bpy.ops.object.shade_smooth()
    return o


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)


def export(name):
    for o in bpy.data.objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = bpy.data.objects[0]
    for o in bpy.data.objects:
        for md in list(o.modifiers):
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=md.name)
    for o in bpy.data.objects:
        o.select_set(True)
    bpy.ops.object.join()
    bpy.context.object.name = name
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/{name}.glb", export_format="GLB", export_apply=True,
                              export_yup=True, export_materials="EXPORT")
    tris = sum(len(p.vertices) - 2 for p in bpy.context.object.data.polygons)
    print(f"MODEL {name} tris={tris}")


GREEN = mat("park_green", hexc(0x2f6b45))
WOOD = mat("wood", hexc(0xb07a45), 0.9)
DARKWOOD = mat("wood_dark", hexc(0x7a5230), 0.9)
IRON = mat("iron", hexc(0x2b2e33), 0.5, 0.4)
STEEL = mat("steel", hexc(0x9aa3ab), 0.35, 0.7)
GLASS = mat("glass", hexc(0x9fd3e6), 0.1)
RED = mat("red", hexc(0xc8302a), 0.5)
WHITE = mat("white", hexc(0xf1ede2), 0.6)
YELLOW = mat("yellow", hexc(0xf2c230), 0.6)
ORANGE = mat("orange", hexc(0xf07a1a), 0.6)
BLUE = mat("blue", hexc(0x2c5fa8), 0.5)
CONCRETE = mat("concrete", hexc(0xb9b4aa), 0.95)
BLACK = mat("black", hexc(0x16171a), 0.6)
LIT_RED = mat("lamp_red", hexc(0xff3b2a), 0.3)
LIT_AMBER = mat("lamp_amber", hexc(0xffb020), 0.3)
LIT_GREEN = mat("lamp_green", hexc(0x3bff6a), 0.3)
PLASTIC_BLUE = mat("plastic_blue", hexc(0x3a8fd0), 0.5)
TEAL = mat("teal", hexc(0x2f9c95), 0.5)
PINK = mat("pink", hexc(0xe77fa8), 0.5)


def bench():
    for x in (-0.75, 0.75):  # chunky cast-iron sides
        box((0.08, 0.5, 0.42), (x, 0, 0.21), IRON, 0.02)
        box((0.08, 0.08, 0.5), (x, 0.24, 0.62), IRON, 0.02)
    for i in range(3):  # seat slats
        box((1.8, 0.12, 0.05), (0, -0.16 + i * 0.14, 0.45), WOOD)
    for i in range(2):  # back slats, leaning back
        box((1.8, 0.05, 0.12), (0, 0.27, 0.62 + i * 0.17), WOOD, rot=(math.radians(-12), 0, 0))


def bus_stop():
    box((3.0, 1.3, 0.08), (0, 0, 2.35), BLUE, 0.03)  # roof
    for x in (-1.45, 1.45):
        for y in (-0.55, 0.55):
            cyl(0.05, 2.3, (x, y, 1.15), STEEL, 8)
    box((2.9, 0.04, 1.8), (0, 0.6, 1.25), GLASS, 0)  # back glass
    box((0.04, 1.1, 1.8), (-1.45, 0, 1.25), GLASS, 0)  # side glass
    box((0.06, 1.1, 1.8), (1.45, 0, 1.25), YELLOW, 0.01)  # ad panel
    box((2.2, 0.35, 0.06), (0, 0.35, 0.48), STEEL)  # seat
    box((0.6, 0.15, 0.18), (0, -0.62, 2.2), WHITE, 0.01)  # stop placard
    cyl(0.05, 2.6, (1.8, -0.4, 1.3), STEEL, 8)  # sign pole
    cyl(0.25, 0.04, (1.8, -0.4, 2.55), BLUE, 12, rot=(math.radians(90), 0, 0))


def news_box():
    box((0.5, 0.45, 0.65), (0, 0, 0.55), RED, 0.03)
    box((0.42, 0.02, 0.28), (0, -0.23, 0.68), GLASS, 0)
    box((0.52, 0.47, 0.05), (0, 0, 0.9), RED, 0.02)
    box((0.12, 0.05, 0.08), (0.12, -0.25, 0.52), STEEL)  # coin slot
    for x in (-0.18, 0.18):
        box((0.05, 0.38, 0.22), (x, 0, 0.11), IRON)


def vending():
    box((0.95, 0.8, 1.9), (0, 0, 0.95), TEAL, 0.04)
    box((0.6, 0.04, 1.4), (-0.12, -0.41, 1.1), GLASS, 0)
    for r in range(4):  # cans behind the glass
        for c in range(4):
            cyl(0.05, 0.12, (-0.33 + c * 0.14, -0.36, 0.6 + r * 0.33), [RED, YELLOW, ORANGE, PINK][(r + c) % 4], 8)
    box((0.2, 0.06, 0.6), (0.33, -0.42, 1.3), BLACK)  # buttons panel
    box((0.6, 0.06, 0.16), (-0.12, -0.42, 0.25), BLACK)  # drop slot


def stop_sign():
    cyl(0.04, 2.3, (0, 0, 1.15), STEEL, 8)
    cyl(0.4, 0.03, (0, -0.04, 2.3), RED, 8, rot=(math.radians(90), 0, math.radians(22.5)))
    cyl(0.34, 0.035, (0, -0.045, 2.3), WHITE, 8, rot=(math.radians(90), 0, math.radians(22.5)))
    cyl(0.31, 0.04, (0, -0.05, 2.3), RED, 8, rot=(math.radians(90), 0, math.radians(22.5)))
    box((0.36, 0.02, 0.08), (0, -0.075, 2.3), WHITE, 0)  # chunky "word" bar


def traffic_light():
    cyl(0.11, 5.0, (0, 0, 2.5), IRON, 10)
    cyl(0.2, 0.2, (0, 0, 0.1), IRON, 10)
    box((0.08, 3.6, 0.08), (0, -1.8, 4.9), IRON, 0.01)  # arm out over the road
    for y in (-2.2, -3.4):
        box((0.38, 0.32, 1.05), (0, y, 4.3), YELLOW, 0.04)
        for i, m in enumerate((LIT_RED, LIT_AMBER, LIT_GREEN)):
            cyl(0.11, 0.05, (-0.2, y, 4.62 - i * 0.32), m, 12, rot=(0, math.radians(90), 0))
            box((0.12, 0.26, 0.04), (-0.25, y, 4.75 - i * 0.32), BLACK, 0)  # visor
    box((0.3, 0.25, 0.4), (0, 0.13, 1.2), BLACK, 0.02)  # crossing button box


def parking_meter():
    cyl(0.04, 1.1, (0, 0, 0.55), IRON, 8)
    box((0.2, 0.16, 0.34), (0, 0, 1.25), STEEL, 0.04)
    sphere(0.12, (0, 0, 1.42), STEEL, 8)
    box((0.14, 0.02, 0.1), (0, -0.085, 1.33), GLASS, 0)
    box((0.06, 0.02, 0.02), (0, -0.085, 1.18), BLACK, 0)
    box((0.08, 0.02, 0.1), (0, -0.09, 1.2), RED, 0)  # "EXPIRED" flag, always


def picnic_table():
    for i in range(4):
        box((1.8, 0.18, 0.05), (0, -0.27 + i * 0.18, 0.74), WOOD)
    for y in (-0.75, 0.75):
        box((1.8, 0.28, 0.05), (0, y, 0.45), WOOD)
    for x in (-0.7, 0.7):
        for s in (-1, 1):
            box((0.08, 0.08, 1.05), (x, s * 0.35, 0.37), DARKWOOD, rot=(math.radians(s * 38), 0, 0))
        box((0.08, 1.7, 0.08), (x, 0, 0.4), DARKWOOD)


def barrel():
    cyl(0.3, 0.06, (0, 0, 0.03), BLACK, 12)
    cyl(0.28, 0.95, (0, 0, 0.53), ORANGE, 12, r2=0.24)
    for z in (0.35, 0.65):
        cyl(0.29 - z * 0.045, 0.1, (0, 0, z), WHITE, 12)
    cyl(0.1, 0.06, (0, 0, 1.02), ORANGE, 10)


def porta_potty():
    box((1.1, 1.1, 2.1), (0, 0, 1.08), PLASTIC_BLUE, 0.05)
    cyl(0.6, 0.25, (0, 0, 2.18), WHITE, 12, r2=0.45)
    box((0.85, 0.05, 1.8), (0, -0.56, 0.98), PLASTIC_BLUE, 0.02)  # door
    box((0.16, 0.03, 0.06), (0.25, -0.6, 1.05), RED, 0)  # OCCUPIED slider
    box((0.04, 0.05, 0.2), (0.33, -0.6, 0.95), STEEL)  # handle
    for z in (1.85, 1.92):
        box((0.5, 0.03, 0.03), (0, -0.57, z), BLACK, 0)  # vent slots


def shopping_cart():
    s = 0.03
    # basket: tapered wire frame as thin bars
    for x in (-0.28, 0.28):
        box((s, 0.85, s), (x, 0, 0.55), STEEL, 0)
        box((s, 0.95, s), (x, -0.02, 0.95), STEEL, 0)
    for y in (-0.48, 0.45):
        box((0.6, s, s), (0, y, 0.95), STEEL, 0)
        box((0.6, s, s), (0, y * 0.9, 0.55), STEEL, 0)
    for i in range(7):
        y = -0.42 + i * 0.13
        box((0.58, s * 0.6, 0.42), (0, y, 0.75), STEEL, 0)  # mesh ribs
    box((0.62, 0.05, 0.05), (0, 0.55, 1.05), RED, 0.01)  # handle
    for x in (-0.25, 0.25):  # chassis + wheels
        box((s, 1.0, s), (x, 0, 0.18), STEEL, 0)
        for y in (-0.45, 0.45):
            box((s, s, 0.35), (x, y * 0.95, 0.36), STEEL, 0)
            cyl(0.06, 0.04, (x, y, 0.07), BLACK, 10, rot=(0, math.radians(90), 0))


def payphone():
    box((0.85, 0.85, 0.12), (0, 0, 2.35), WHITE, 0.03)
    box((0.85, 0.85, 0.15), (0, 0, 0.07), CONCRETE, 0.02)
    for x in (-0.4, 0.4):
        for y in (-0.4, 0.4):
            box((0.06, 0.06, 2.2), (x, y, 1.2), STEEL, 0)
    for x in (-0.42, 0.42):
        box((0.02, 0.75, 1.5), (x, 0, 1.3), GLASS, 0)
    box((0.75, 0.02, 1.5), (0, 0.42, 1.3), GLASS, 0)
    box((0.82, 0.82, 0.25), (0, 0, 2.18), BLUE, 0.02)  # lit header band
    box((0.35, 0.15, 0.55), (0, 0.32, 1.35), STEEL, 0.03)  # phone unit
    box((0.08, 0.08, 0.25), (-0.1, 0.22, 1.45), BLACK, 0.02)  # handset


def atm():
    box((0.8, 0.7, 1.55), (0, 0, 0.78), mat("atm_grey", hexc(0x5b6470), 0.5), 0.04)
    box((0.8, 0.25, 0.08), (0, -0.4, 1.0), BLACK, 0.02)  # keypad shelf
    box((0.5, 0.04, 0.32), (0, -0.36, 1.25), mat("screen", hexc(0x4ad0ff), 0.2), 0)
    box((0.82, 0.3, 0.12), (0, -0.25, 1.62), GREEN, 0.02)  # header
    box((0.3, 0.03, 0.03), (0, -0.36, 0.85), BLACK, 0)  # cash slot


def pallets():
    for k in range(3):
        z = k * 0.15
        r = math.radians([0, 7, -4][k])
        for i in range(5):
            box((1.2, 0.14, 0.025), (0, -0.4 + i * 0.2, z + 0.135), WOOD, 0, rot=(0, 0, r))
        for y in (-0.4, 0, 0.4):
            box((1.2, 0.1, 0.1), (0, y, z + 0.06), DARKWOOD, 0, rot=(0, 0, r))


MODELS = dict(bench=bench, bus_stop=bus_stop, news_box=news_box, vending=vending, stop_sign=stop_sign,
              traffic_light=traffic_light, parking_meter=parking_meter, picnic_table=picnic_table,
              barrel=barrel, porta_potty=porta_potty, shopping_cart=shopping_cart, payphone=payphone,
              atm=atm, pallets=pallets)

exec(open(__file__.replace('street-props.py', 'more-props.py')).read())

# ONLY_BATCH=town-infill rebuilds just that batch (other .glb files stay byte-for-byte as committed).
_only = __import__("os").environ.get("ONLY_BATCH")
for name, build in MODELS.items():
    if _only and build not in BATCHES.get(_only, []):
        continue
    clear()
    build()
    export(name)
