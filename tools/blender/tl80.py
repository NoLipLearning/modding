"""TL80's front-loader garbage truck, his dumpster and TL80 himself, as small chunky .glb files.

Run: python tools/blender/tl80.py <out_dir> [--render <png_dir>]   (needs `pip install bpy`)
Parts (all origin on the ground, truck front = +X in Blender = +X in glTF; up = +Z -> +Y in glTF):
  tl80_truck.glb   cab + hopper + wheels (no arms)
  tl80_arms.glb    the two lift arms + forks, origin at the hinge. Rest pose = forks low in front.
                   Lift = rotate about the Blender Y axis (glTF -Z axis), up to about 150 degrees.
  tl80_bin.glb     the dumpster, origin at the centre of its bottom
  tl80_man.glb     TL80 (plain grey generic uniform, big moustache and beard), seated origin at the seat.
Hinge position in the truck's frame is printed as HINGE.
"""
import math
import sys

import bpy

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
OUT = ARGS[0]
RENDER = ARGS[ARGS.index("--render") + 1] if "--render" in ARGS else None
R90 = math.radians(90)
MATS = {}
HINGE = (1.9, 0.0, 2.25)


def hexc(h):
    return ((h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255)


def mat(name, h, rough=0.7, metal=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*[c ** 2.2 for c in hexc(h)], 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    MATS[name] = m
    return m


GREEN = mat("tl_green", 0x2f8a45, 0.55)
DGREEN = mat("tl_dgreen", 0x1d5a2e, 0.6)
BINGREEN = mat("tl_bin", 0x2d5d4a, 0.7)
STEEL = mat("tl_steel", 0x9aa3ab, 0.35, 0.7)
IRON = mat("tl_iron", 0x2b2e33, 0.5, 0.4)
BLACK = mat("tl_black", 0x16171a, 0.6)
GLASS = mat("glass", 0x9fd3e6, 0.1)
YELLOW = mat("tl_yellow", 0xf2c230, 0.6)
ORANGE = mat("tl_orange", 0xf07a1a, 0.5)
WHITE = mat("tl_white", 0xf1ede2, 0.6)
GREY = mat("tl_grey", 0x8a8f94, 0.85)  # the uniform: plain grey, nothing on it
DGREY = mat("tl_dgrey", 0x5d6368, 0.85)
SKIN = mat("tl_skin", 0xd9a384, 0.8)
HAIR = mat("tl_hair", 0x6b4a2f, 0.9)
BRASS = mat("tl_brass", 0xc9a23a, 0.4, 0.6)
BOOT = mat("tl_boot", 0x2a1f18, 0.8)
CHROME = mat("tl_chrome", 0xdfe6ee, 0.15, 1.0)
GRIME = mat("tl_grime", 0x16301f, 0.95)
RUST = mat("tl_rust", 0x8a4a22, 0.95)
LAMP_HEAD = mat("lamp_head", 0xfff2c0, 0.2)
LAMP_TAIL = mat("lamp_tail", 0xff2a1a, 0.3)
LAMP_BEACON = mat("lamp_beacon", 0xffa020, 0.3)
LEATHER = mat("tl_leather", 0x3a2a20, 0.8)
PAINT_LIGHT = mat("tl_paint_light", 0x3da259, 0.5)

OBJS = []


def _fin(o, m, bevel, seg=1):
    o.data.materials.append(m)
    if bevel:
        md = o.modifiers.new("b", "BEVEL")
        md.width = bevel
        md.segments = seg
        md.limit_method = "ANGLE"
    OBJS.append(o)
    return o


def box(size, loc, m, bevel=0.03, rot=(0, 0, 0), seg=1):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return _fin(o, m, bevel, seg)


def cyl(r, h, loc, m, verts=12, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    return _fin(bpy.context.object, m, bevel)


def sph(r, loc, m, seg=10, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(4, seg // 2), radius=r, location=loc)
    o = bpy.context.object
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    o = _fin(o, m, 0)
    bpy.ops.object.shade_smooth()
    return o


def wheel(x, y, r=0.55, w=0.42):
    side = 1 if y > 0 else -1
    cyl(r, w, (x, y, r), BLACK, 20, rot=(R90, 0, 0), bevel=0.04)  # tyre
    cyl(r * 0.98, w * 0.5, (x, y + side * 0.14, r), mat("tl_tyre2", 0x23252a, 0.9), 20, rot=(R90, 0, 0))
    cyl(r * 0.6, w + 0.05, (x, y, r), STEEL, 14, rot=(R90, 0, 0))  # rim
    cyl(r * 0.28, w + 0.1, (x, y, r), CHROME, 10, rot=(R90, 0, 0))  # hub cap
    for i in range(8):  # lug nuts
        t = i / 8 * math.tau
        cyl(0.035, 0.07, (x + math.cos(t) * r * 0.42, y + side * (w / 2 + 0.05), r + math.sin(t) * r * 0.42), IRON, 6, rot=(R90, 0, 0))
    for i in range(14):  # tread lugs
        t = i / 14 * math.tau
        box((0.1, w + 0.02, 0.07), (x + math.cos(t) * (r + 0.01), y, r + math.sin(t) * (r + 0.01)), BLACK, 0.01, rot=(0, -t + R90, 0))


def reset():
    OBJS.clear()
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)


def export(name):
    for o in OBJS:
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.object.select_all(action="DESELECT")
    for o in OBJS:
        o.select_set(True)
    bpy.context.view_layer.objects.active = OBJS[0]
    bpy.ops.object.join()
    bpy.context.object.name = name
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/{name}.glb", export_format="GLB", export_apply=True,
                              export_yup=True, export_materials="EXPORT")
    tris = sum(len(p.vertices) - 2 for p in bpy.context.object.data.polygons)
    print(f"MODEL {name} tris={tris}")


# ---------------------------------------------------------------- truck
SEAT = (2.75, 0.55, 1.42)  # driver's hips (x forward, y left, z up)


def truck():
    # ---- chassis
    box((8.6, 1.6, 0.3), (-0.6, 0, 0.95), IRON, 0.03)
    for s in (-1, 1):
        box((8.0, 0.1, 0.18), (-0.4, s * 0.75, 0.75), STEEL, 0.02)
    box((0.5, 2.3, 0.4), (4.0, 0, 0.7), IRON, 0.06, seg=2)  # front bumper
    box((0.54, 1.5, 0.1), (4.02, 0, 0.92), CHROME, 0.02)
    for s in (-1, 1):
        cyl(0.07, 0.3, (4.2, s * 0.8, 0.6), YELLOW, 8, rot=(0, R90, 0))  # tow hooks
        box((0.9, 0.34, 0.03), (3.0, s * 1.18, 0.62), BLACK, 0.01)  # step boards
    # ---- cab: open sides so the driver shows, rounded, glass
    box((1.9, 2.3, 0.75), (3.0, 0, 1.58), GREEN, 0.12, seg=3)
    box((1.9, 2.32, 0.18), (3.0, 0, 1.2), DGREEN, 0.05, seg=2)
    box((0.2, 2.0, 0.5), (3.95, 0, 1.52), GREEN, 0.08, seg=2)
    for sx in (2.1, 3.9):
        for s in (-1, 1):
            box((0.14, 0.14, 1.05), (sx, s * 1.1, 2.4), GREEN, 0.03, seg=2)
    box((2.1, 2.5, 0.16), (3.0, 0, 3.0), DGREEN, 0.07, seg=3)
    box((0.04, 2.0, 0.85), (4.0, 0, 2.5), GLASS, 0)  # windscreen
    for s in (-1, 1):
        box((1.6, 0.03, 0.8), (3.0, s * 1.1, 2.5), GLASS, 0)
        box((0.5, 0.14, 0.14), (3.55, s * 1.12, 1.76), CHROME, 0.04)  # door handles
        box((0.1, 0.55, 0.06), (3.9, s * 1.4, 2.7), CHROME, 0.02)  # mirror arm
        box((0.12, 0.2, 0.45), (3.95, s * 1.7, 2.55), IRON, 0.04, seg=2)  # mirror
        cyl(0.2, 0.1, (4.2, s * 0.85, 1.42), CHROME, 12, rot=(0, R90, 0))  # headlamp ring
        cyl(0.15, 0.12, (4.23, s * 0.85, 1.42), LAMP_HEAD, 12, rot=(0, R90, 0))  # lens
        cyl(0.09, 0.08, (4.3, s * 0.45, 0.78), YELLOW, 8, rot=(0, R90, 0))  # fog lamp
        box((0.34, 0.2, 0.1), (3.5, s * 0.8, 3.14), LAMP_BEACON, 0.03)
        box((0.5, 0.18, 0.1), (3.0, s * 1.22, 3.14), LAMP_BEACON, 0.02)
    box((0.08, 1.5, 0.62), (4.12, 0, 1.52), CHROME, 0.03)  # grille
    for i in range(6):
        box((0.1, 1.38, 0.05), (4.14, 0, 1.3 + i * 0.1), BLACK, 0)
    box((0.1, 0.3, 0.16), (4.17, 0, 1.78), YELLOW, 0.02)
    box((0.04, 0.5, 0.2), (4.28, 0, 0.7), WHITE, 0.01)  # plate
    for ox in (-0.18, -0.06, 0.06, 0.18):
        box((0.01, 0.08, 0.1), (4.3, ox, 0.7), BLACK, 0)
    for s in (-1, 1):
        box((0.05, 0.7, 0.03), (4.05, s * 0.5, 2.15), BLACK, 0, rot=(0.25 * s, 0, 0))  # wipers
    # interior: seats, cooler, dash, wheel, dice, air freshener
    box((0.9, 2.0, 0.1), (2.7, 0, 2.0), DGREEN, 0.03)
    box((0.9, 0.55, 0.18), (2.55, 0.55, 1.42), LEATHER, 0.05, seg=2)
    box((0.14, 0.55, 0.7), (2.15, 0.55, 1.85), LEATHER, 0.05, seg=2)
    box((0.9, 0.55, 0.18), (2.55, -0.45, 1.42), LEATHER, 0.05, seg=2)
    box((0.14, 0.55, 0.7), (2.15, -0.45, 1.85), LEATHER, 0.05, seg=2)
    box((0.5, 0.45, 0.4), (2.65, -0.45, 1.75), mat("tl_cooler", 0x2f6fb0, 0.6), 0.04)
    box((0.52, 0.47, 0.06), (2.65, -0.45, 1.98), WHITE, 0.02)
    box((0.5, 1.9, 0.35), (3.7, 0, 1.75), DGREY, 0.06, seg=2)
    cyl(0.22, 0.04, (3.45, 0.55, 1.95), BLACK, 14, rot=(math.radians(25), 0, 0))
    cyl(0.03, 0.4, (3.55, 0.55, 1.82), IRON, 6, rot=(math.radians(-65), 0, 0))
    for s in (-1, 1):
        box((0.09, 0.09, 0.09), (3.95, 0.1 + s * 0.12, 2.5), WHITE, 0.02, rot=(0.4, 0.4, 0))
    box((0.02, 0.11, 0.16), (3.95, -0.1, 2.55), mat("tl_pine", 0x2faa4a, 0.6), 0.01)
    # ---- hopper: ribs, seams, rivets, dents, grime, rust
    box((5.6, 2.4, 2.2), (-0.7, 0, 2.3), GREEN, 0.18, seg=3)
    box((5.62, 2.42, 0.22), (-0.7, 0, 1.3), DGREEN, 0.06, seg=2)
    box((2.0, 2.0, 0.35), (1.3, 0, 3.5), DGREEN, 0.07, seg=2)
    box((0.3, 2.2, 1.5), (-3.65, 0, 2.3), DGREEN, 0.1, seg=2)
    for s in (-1, 1):
        for i in range(5):
            box((0.03, 0.03, 1.9), (-3.1 + i * 1.1, s * 1.205, 2.35), GRIME, 0)
        for i in range(10):
            cyl(0.03, 0.04, (-3.1 + i * 0.55, s * 1.22, 1.45), STEEL, 6, rot=(R90, 0, 0))
            cyl(0.03, 0.04, (-3.1 + i * 0.55, s * 1.22, 3.22), STEEL, 6, rot=(R90, 0, 0))
        for x0, w, h in ((-2.6, 0.18, 0.9), (-1.7, 0.12, 1.1), (-0.2, 0.2, 0.8), (0.9, 0.12, 0.9)):
            box((w, 0.02, h), (x0, s * 1.21, 3.05 - h / 2), GRIME, 0)
        box((0.8, 0.02, 0.3), (-2.2, s * 1.21, 1.5), RUST, 0)
        box((0.5, 0.02, 0.25), (0.3, s * 1.21, 1.52), RUST, 0)
        box((1.4, 0.02, 0.9), (-1.0, s * 1.21, 2.6), PAINT_LIGHT, 0)
        box((0.5, 0.04, 0.4), (-1.9, s * 1.2, 2.2), DGREEN, 0.06, rot=(0, 0, 0.15))
    # ---- tail: hazard stripes, lamps, bumper, ladder, stickers
    box((1.4, 0.06, 0.5), (-3.82, 0, 1.5), WHITE, 0.02)
    for i in range(6):
        box((0.07, 0.4, 0.2), (-3.84, -1.0 + i * 0.4, 1.75), YELLOW if i % 2 == 0 else BLACK, 0.005)
    box((0.1, 1.5, 0.12), (-3.9, 0, 0.9), IRON, 0.03)
    for s in (-1, 1):
        box((0.1, 0.22, 0.28), (-3.82, s * 1.0, 1.0), LAMP_TAIL, 0.03)
        box((0.1, 0.1, 1.2), (-3.88, s * 1.05, 2.0), STEEL, 0.02)
    for i in range(3):
        for s in (-1, 1):
            box((0.1, 0.14, 0.05), (-3.88, s * 0.97, 1.6 + i * 0.4), STEEL, 0.01)
    cyl(0.12, 2.2, (1.3, 1.1, 3.0), STEEL, 10)  # exhaust stack
    cyl(0.17, 0.12, (1.3, 1.1, 4.1), IRON, 10)
    cyl(0.1, 0.5, (1.3, 1.1, 4.3), CHROME, 10)
    box((0.7, 2.4, 0.12), (1.3, 0, 3.64), YELLOW, 0.02)
    for s in (-1, 1):
        for x in (-3.0, -3.6):
            box((0.05, 0.5, 0.5), (x, s * 1.0, 0.45), BLACK, 0.01)
    for i, c in enumerate((ORANGE, mat("tl_stk2", 0xd04040, 0.6), mat("tl_stk3", 0x40a0d0, 0.6))):
        box((0.04, 0.3, 0.12), (-3.84, 0.5 - i * 0.35, 1.2), c, 0.01)
    # ---- TL80 lettering: across the tail, and on both hopper sides
    GL = {"T": ["111", "010", "010", "010", "010", "010", "010"], "L": ["100"] * 6 + ["111"],
          "8": ["111", "101", "101", "111", "101", "101", "111"], "0": ["111", "101", "101", "101", "101", "101", "111"]}

    def word(txt, cell, place):
        total = len(txt) * 3 + (len(txt) - 1)
        for li, ch in enumerate(txt):
            for r, row in enumerate(GL[ch]):
                for c, v in enumerate(row):
                    if v == "1":
                        u = (li * 4 + c - (total - 1) / 2) * cell
                        place(u, (3 - r) * cell, cell)

    word("TL80", 0.11, lambda u, v, c: box((0.06, c * 0.95, c * 0.95), (-3.84, -u, 2.5 + v), WHITE, 0.005))
    word("TL80", 0.16, lambda u, v, c: box((c * 0.95, 0.06, c * 0.95), (-2.0 + u, -1.22, 2.5 + v), WHITE, 0.005))
    word("TL80", 0.16, lambda u, v, c: box((c * 0.95, 0.06, c * 0.95), (-2.0 - u, 1.22, 2.5 + v), WHITE, 0.005))
    # ---- arm hinges and ram barrels
    for s in (-1, 1):
        box((0.7, 0.3, 0.7), (HINGE[0], s * 1.35, HINGE[2]), IRON, 0.06, seg=2)
        cyl(0.18, 0.4, (HINGE[0], s * 1.4, HINGE[2]), CHROME, 12, rot=(R90, 0, 0))
        cyl(0.12, 1.2, (0.3, s * 1.4, 2.1), STEEL, 10, rot=(0, math.radians(55), 0))
    # ---- wheels and fender flares
    for x in (3.0, -1.9, -3.2):
        for s in (-1, 1):
            wheel(x, s * 1.05)
            box((1.5, 0.12, 0.2), (x, s * 1.28, 1.2), DGREEN, 0.03)
            box((1.3, 0.2, 0.12), (x, s * 1.14, 1.12), DGREEN, 0.04)


def arms():
    """Origin = hinge. Rest pose: arms slope forward-down, forks level and low."""
    ang = math.radians(-35)
    ln = 4.1
    c, sn = math.cos(ang), math.sin(ang)
    for s in (-1, 1):
        y = s * 1.45
        cx, cz = ln / 2 * c, ln / 2 * sn
        box((ln, 0.3, 0.46), (cx, y, cz), YELLOW, 0.06, rot=(0, -ang, 0), seg=2)  # arm tube
        for i in range(7):  # black hazard chevrons along the arm
            t = 0.4 + i * 0.5
            box((0.18, 0.32, 0.48), (t * c, y, t * sn), BLACK, 0.01, rot=(0, -ang, 0))
        cyl(0.24, 0.34, (0, y, 0), CHROME, 14, rot=(R90, 0, 0))  # hinge pin cap
        cyl(0.1, 2.0, (1.5 * c, y + s * 0.2, 1.5 * sn + 0.28), CHROME, 10, rot=(0, math.radians(35), 0))  # ram rod
    ex, ez = ln * c, ln * sn
    box((0.34, 3.2, 0.34), (ex, 0, ez), YELLOW, 0.06, seg=2)  # cross bar
    for s in (-1, 1):  # gussets and fork tines
        box((0.2, 0.34, 0.9), (ex + 0.05, s * 1.0, ez + 0.05), YELLOW, 0.04, rot=(0, math.radians(-12), 0))
        box((1.9, 0.24, 0.16), (ex + 0.95, s * 0.8, ez - 0.17), IRON, 0.03, seg=2)
        box((0.5, 0.24, 0.12), (ex + 1.95, s * 0.8, ez - 0.17), STEEL, 0.02)  # polished tip
        box((0.2, 0.34, 0.7), (ex + 0.12, s * 0.8, ez + 0.02), YELLOW, 0.04)


# ---------------------------------------------------------------- bin
def dumpster():
    """Front-load dumpster. Pocket (fork) side faces -X: the truck drives at it from -X heading +X.
    Width across Y 1.9, depth X 1.3, tall 1.3. Lids on top, casters underneath."""
    lid = mat("tl_lid", 0x1b3a2e, 0.7)
    box((1.3, 1.9, 0.14), (0, 0, 0.2), IRON, 0.02)  # base frame
    box((1.2, 1.8, 0.9), (0.02, 0, 0.72), BINGREEN, 0.05)  # body
    box((1.28, 1.88, 0.1), (0.02, 0, 1.24), IRON, 0.02)  # rim
    for i in (-1, 0, 1):  # vertical ribs on the sides
        box((0.1, 1.86, 0.78), (0.02 + i * 0.38, 0, 0.72), IRON, 0.01)
    # two lid flaps, sloped, one propped half open
    box((0.7, 1.78, 0.07), (-0.28, 0, 1.36), lid, 0.02, rot=(0, math.radians(8), 0))
    box((0.7, 1.78, 0.07), (0.34, 0, 1.43), lid, 0.02, rot=(0, math.radians(-26), 0))
    # fork pockets on the -X face: two square tubes the forks slide into
    for s in (-1, 1):
        box((0.5, 0.26, 0.28), (-0.78, s * 0.55, 0.8), IRON, 0.02)
        box((0.5, 0.18, 0.18), (-0.78, s * 0.55, 0.8), BLACK, 0.0)
        box((0.14, 0.3, 0.7), (-0.52, s * 0.55, 0.78), IRON, 0.02)  # pocket brace
    # a big white number so it reads like a route bin
    for s in (-1, 1):
        cyl(0.09, 0.1, (0.55, s * 0.8, 0.09), BLACK, 8, rot=(R90, 0, 0))  # casters
        cyl(0.09, 0.1, (-0.5, s * 0.8, 0.09), BLACK, 8, rot=(R90, 0, 0))
    box((0.06, 0.7, 0.28), (-0.6, 0, 1.02), WHITE, 0.01)  # a tag plate, no text
    box((0.1, 0.3, 0.5), (0.7, 0.5, 0.75), IRON, 0.01)  # hasp
    # bin lining spill: a few chunky "trash" cubes poking over the rim
    for x, y, z, c in ((0.1, -0.5, 1.32, ORANGE), (-0.1, 0.4, 1.34, WHITE), (0.3, 0.1, 1.3, YELLOW)):
        box((0.22, 0.28, 0.16), (x, y, z), c, 0.03, rot=(0, 0.3, 0.4))


# ---------------------------------------------------------------- TL80
def man(seated=True):
    """Chunky 1.5 m style. Origin: seat height, centre. Head is big, body a barrel."""
    z0 = 0.0
    box((0.5, 0.6, 0.18), (0, 0, z0 + 0.09), DGREY, 0.05)  # hips / trousers on the seat
    for s in (-1, 1):
        box((0.62, 0.22, 0.2), (0.35, s * 0.15, z0 + 0.12), DGREY, 0.04)  # thighs forward
        box((0.2, 0.2, 0.5), (0.7, s * 0.15, z0 - 0.2), DGREY, 0.04)  # shins down
        box((0.38, 0.22, 0.14), (0.8, s * 0.15, z0 - 0.5), BOOT, 0.03)  # boots
    # grey jacket barrel + belt
    box((0.46, 0.62, 0.62), (-0.02, 0, z0 + 0.5), GREY, 0.09)
    box((0.48, 0.64, 0.1), (-0.02, 0, z0 + 0.22), BOOT, 0.02)  # belt
    box((0.04, 0.1, 0.1), (0.2, 0, z0 + 0.22), BRASS, 0.01)  # belt buckle (plain, no symbol)
    for i in range(4):  # plain brass buttons, double row
        for s in (-1, 1):
            sph(0.035, (0.23, s * 0.1, z0 + 0.32 + i * 0.12), BRASS, 6)
    box((0.1, 0.5, 0.1), (0.2, 0, z0 + 0.8), GREY, 0.03)  # collar
    # arms, forearms resting on the wheel (reaching forward)
    for s in (-1, 1):
        box((0.2, 0.2, 0.42), (0.0, s * 0.42, z0 + 0.6), GREY, 0.04)
        box((0.4, 0.18, 0.18), (0.28, s * 0.42, z0 + 0.52), GREY, 0.03)
        sph(0.1, (0.5, s * 0.42, z0 + 0.52), SKIN, 8)  # hands
    # head
    sph(0.27, (0.02, 0, z0 + 1.06), SKIN, 12, (1, 1, 1.05))
    # moustache: two fat bars with curled tips, big
    for s in (-1, 1):
        box((0.16, 0.34, 0.1), (0.25, s * 0.17, z0 + 1.0), HAIR, 0.03, rot=(0, 0, s * math.radians(-12)))
        sph(0.08, (0.22, s * 0.38, z0 + 1.05), HAIR, 6)  # up-curl tips
    # beard: chunky wedge down the chin
    box((0.3, 0.5, 0.46), (0.1, 0, z0 + 0.78), HAIR, 0.08)
    box((0.1, 0.3, 0.14), (0.02, 0, z0 + 0.7), HAIR, 0.04)
    # sideburns + hair under the cap
    for s in (-1, 1):
        box((0.15, 0.08, 0.3), (-0.02, s * 0.26, z0 + 1.0), HAIR, 0.02)
    box((0.1, 0.46, 0.2), (-0.2, 0, z0 + 1.1), HAIR, 0.03)
    # cigarette: white stick with a glowing tip, hanging off the side of his mouth
    box((0.3, 0.05, 0.05), (0.42, 0.08, z0 + 0.93), WHITE, 0.005, rot=(0, math.radians(-12), 0))
    box((0.05, 0.06, 0.06), (0.57, 0.08, z0 + 0.9), ORANGE, 0.005)
    # eyes, brow, nose
    for s in (-1, 1):
        sph(0.04, (0.26, s * 0.1, z0 + 1.1), BLACK, 6)
        box((0.06, 0.15, 0.04), (0.26, s * 0.1, z0 + 1.18), HAIR, 0.01, rot=(0, 0, s * math.radians(10)))
    sph(0.07, (0.3, 0, z0 + 1.04), SKIN, 6)
    # plain grey peaked cap (no badge, no symbols)
    cyl(0.3, 0.14, (0.0, 0, z0 + 1.3), GREY, 14, bevel=0.0)
    box((0.3, 0.5, 0.04), (0.3, 0, z0 + 1.26), DGREY, 0.01)  # visor
    box((0.04, 0.5, 0.06), (0.0, 0, z0 + 1.24), DGREY, 0.0)


def build_all(render_pose=None):
    pass


def setup_scene():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    sc.render.resolution_x = 960
    sc.render.resolution_y = 600
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.55, 0.72, 0.9, 1)
    bg.inputs[1].default_value = 1.0
    bpy.ops.object.light_add(type="SUN", location=(5, -5, 10))
    sun = bpy.context.object
    sun.data.energy = 4
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
    g = bpy.context.object
    g.data.materials.append(mat("tl_road", 0x4a4d52, 0.95))


def shot(name, loc, target, lens=35):
    bpy.ops.object.camera_add(location=loc)
    cam = bpy.context.object
    cam.data.lens = lens
    d = bpy.data.objects.new("t", None)
    bpy.context.scene.collection.objects.link(d)
    d.location = target
    c = cam.constraints.new("TRACK_TO")
    c.target = d
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    bpy.context.scene.camera = cam
    bpy.context.scene.render.filepath = f"{RENDER}/{name}.png"
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)


if __name__ == "__main__" or True:
    if "--render-only" not in ARGS:
        for fn, nm in ((truck, "tl80_truck"), (arms, "tl80_arms"), (dumpster, "tl80_bin")):
            reset()
            fn()
            export(nm)
    if RENDER:
        reset()
        setup_scene()
        truck()
        # driver in the cab, seat at x=2.6, z=1.55
        start = len(OBJS)
        arms()
        pivot = bpy.data.objects.new("hinge", None)
        bpy.context.scene.collection.objects.link(pivot)
        pivot.location = HINGE
        for o in OBJS[start:]:
            o.parent = pivot
        bpy.context.view_layer.update()
        dump_start = len(OBJS)
        dumpster()
        for o in OBJS[dump_start:]:
            o.location.x += 7.2
        # shot 1: arms down, bin in front
        shot("truck-rest", (11, -9, 4.2), (1, 0, 1.6), 38)
        shot("bin-closeup", (6.0, -5.0, 2.4), (7.4, 0, 0.8), 45)
        shot("tl80-closeup", (6.0, -3.6, 2.7), (3.2, 0, 2.3), 50)
        for o in OBJS[dump_start:]:
            o.location.x += 30
        pivot.rotation_euler = (0, math.radians(-110), 0)
        bpy.context.view_layer.update()
        shot("tl80-face", (8.0, -2.0, 2.9), (3.0, 0, 2.4), 60)
        pivot.rotation_euler = (0, 0, 0)
        for o in OBJS[dump_start:]:
            o.location.x -= 30
        # shot 2: arms halfway
        pivot.rotation_euler = (0, math.radians(-70), 0)
        for o in OBJS[dump_start:]:
            o.location.x -= 3.2
            o.location.z += 1.4
        bpy.context.view_layer.update()
        shot("truck-lifting", (11, -9, 4.2), (1, 0, 2.0), 38)
        # extra: rear view with the number, and the bin facing the forks
        shot("truck-rear", (-12, -6, 3.6), (-2, 0, 2.2), 38)
