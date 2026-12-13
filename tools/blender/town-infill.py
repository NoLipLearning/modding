# Batch "town-infill" (town expansion v2, Tier 1): Urgent-ish Care, Fire Station 2 and the pop-up shop sets.
# Exec'd by more-props.py, which has the helpers (box, cyl, sphere, mat, C, wheel, legs4) and colours.
# Same rules: origin on the ground, front = -Y, each prop under 1,500 triangles (vehicles under 8,000).
# Materials named lamp_* glow in game; "lamp_flicker" is the one letter group the game can blink later.
FIRE_RED = C("fire_red", 0xb8201c, 0.45)
MINT = C("hospital_mint", 0x9fd8c4, 0.7)
CHAIR_BLUE = C("chair_blue", 0x3b6fb0, 0.5)
CARPET = C("carpet_beige", 0xc9b18c, 1.0)
CHILI = C("chili", 0x8a2a12, 0.6)
GOLD = C("gold", 0xe0b030, 0.3, 0.8)
RUBBER = C("rubber", 0x26282c, 0.8)
LIT_WHITE = C("lamp_white", 0xfff6e0, 0.3)
LIT_BLUE = C("lamp_blue", 0x3a7aff, 0.3)
FLICKER = C("lamp_flicker", 0xff9a3a, 0.3)
SCREEN_GREEN = C("screen_crypto", 0x30e070, 0.2)


def text(s, size, loc, m, rot=(R90, 0, 0), extrude=0.008, align="CENTER", res=1):
    """Flat chunky lettering, converted to a mesh. Default faces the front (-Y)."""
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.data.body = s
    o.data.size = size
    o.data.extrude = extrude
    o.data.resolution_u = res  # 1 keeps small words cheap; round glyphs (0, 2, C, $) need 3
    o.data.align_x = align
    o.data.align_y = "CENTER"
    o.data.materials.append(m)
    bpy.ops.object.convert(target="MESH")
    return o


def torus(R, r, loc, m, major=16, minor=6, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=major, minor_segments=minor, major_radius=R, minor_radius=r,
                                     location=loc, rotation=rot)
    o = _finish(bpy.context.object, m, 0)
    bpy.ops.object.shade_smooth()
    return o


def plus(cx, z, s, m, y=-0.06):
    box((s, 0.03, s * 0.32), (cx, y, z), m, 0)
    box((s * 0.32, 0.03, s), (cx, y, z), m, 0)


# ---- Urgent-ish Care ----
def er_sign():
    """Roadside ER sign on two legs; '-ISH' is its own flickering lamp."""
    for x in (-1.3, 1.3):
        box((0.14, 0.14, 1.6), (x, 0, 0.8), STEEL, 0.01)
    box((3.2, 0.25, 1.1), (0, 0, 2.15), WHITE, 0.04)
    box((3.0, 0.02, 0.9), (0, -0.13, 2.15), MINT, 0)
    plus(-1.15, 2.15, 0.6, LIT_BLUE, -0.15)
    text("URGENT", 0.38, (0.15, -0.15, 2.32), LIT_RED)
    text("-ISH", 0.34, (0.35, -0.15, 1.95), FLICKER)
    box((0.6, 0.05, 0.12), (1.1, -0.15, 1.85), BLACK, 0)  # a dead tube, never fixed
    box((3.3, 0.35, 0.12), (0, 0, 2.76), WHITE, 0.03)


def gurney():
    box((1.95, 0.7, 0.06), (0, 0, 0.82), STEEL, 0.01)
    box((1.9, 0.66, 0.14), (0, 0, 0.92), MINT, 0.04)  # mattress
    box((0.4, 0.5, 0.12), (0.7, 0, 1.04), WHITE, 0.04)  # pillow
    box((1.0, 0.66, 0.06), (-0.4, 0, 1.0), WHITE, 0.02)  # crumpled sheet
    for x in (-0.85, 0.85):
        for y in (-0.28, 0.28):
            cyl(0.025, 0.72, (x, y, 0.43), STEEL, 6)
            cyl(0.06, 0.04, (x, y, 0.07), RUBBER, 10, rot=(R90, 0, 0))
    cyl(0.02, 1.2, (-0.95, 0.3, 1.5), STEEL, 6)  # IV pole
    box((0.12, 0.05, 0.2), (-0.95, 0.3, 2.0), C("iv_bag", 0xd8f0ff, 0.2), 0.02)
    for y in (-0.34, 0.34):
        box((1.2, 0.03, 0.03), (0, y, 1.08), STEEL, 0)  # side rails


def waiting_chairs():
    """Row of four linked plastic chairs; one seat has given up."""
    box((3.0, 0.08, 0.06), (0, 0.05, 0.38), STEEL, 0)
    for x in (-1.2, 1.2):
        box((0.06, 0.5, 0.36), (x, 0.05, 0.18), STEEL, 0)
    for i in range(4):
        x = -1.05 + i * 0.7
        broken = i == 2
        r = (math.radians(-18), 0, 0) if broken else (0, 0, 0)
        box((0.56, 0.5, 0.06), (x, 0, 0.45 - (0.08 if broken else 0)), CHAIR_BLUE, 0.02, rot=r)
        box((0.56, 0.06, 0.5), (x, 0.26, 0.74), CHAIR_BLUE, 0.02, rot=(math.radians(-8), 0, 0))
        if i < 3:
            box((0.06, 0.4, 0.04), (x + 0.35, 0, 0.62), BLACK, 0)  # armrest
    box((0.22, 0.3, 0.02), (-1.05, -0.02, 0.5), WHITE, 0)  # abandoned clipboard form


def stuck_clock():
    """Big waiting-room wall clock, hung at 2.4 m. Both hands droop to the 6: time stopped caring."""
    z = 2.4
    cyl(0.42, 0.08, (0, 0, z), BLACK, 20, rot=(R90, 0, 0))
    cyl(0.37, 0.09, (0, 0, z), CREAM, 20, rot=(R90, 0, 0))
    for k in range(12):
        a = k * math.pi / 6
        box((0.03, 0.02, 0.07 if k % 3 else 0.11), (0.31 * math.sin(a), -0.05, z + 0.31 * math.cos(a)), BLACK, 0,
            rot=(0, a, 0))
    box((0.04, 0.02, 0.26), (0.0, -0.06, z - 0.13), BLACK, 0)  # minute hand
    box((0.05, 0.02, 0.18), (0.02, -0.065, z - 0.09), BLACK, 0, rot=(0, math.radians(8), 0))  # hour hand
    cyl(0.03, 0.03, (0, -0.07, z), RED, 8, rot=(R90, 0, 0))
    box((0.3, 0.02, 0.1), (0.25, -0.05, z - 0.48), YELLOW, 0, rot=(0, math.radians(-12), 0))  # taped note
    box((0.06, 0.06, 0.06), (0, 0.04, z + 0.43), STEEL, 0)  # hanging hook


def er_vending():
    """Hospital snack machine: one bag of chips, stuck on the spiral forever."""
    box((1.0, 0.85, 1.95), (0, 0, 0.98), C("er_vend", 0xd7dde2, 0.5), 0.04)
    box((0.66, 0.04, 1.35), (-0.1, -0.43, 1.15), GLASS, 0)
    for r in range(4):
        z = 0.65 + r * 0.32
        box((0.62, 0.3, 0.02), (-0.1, -0.2, z - 0.06), STEEL, 0)  # empty shelves
    box((0.16, 0.08, 0.2), (-0.15, -0.3, 1.02), YELLOW, 0.02, rot=(math.radians(25), 0, math.radians(10)))
    box((0.2, 0.06, 0.62), (0.36, -0.44, 1.3), BLACK, 0.01)  # keypad
    box((0.14, 0.02, 0.08), (0.36, -0.48, 1.52), SCREEN_DIM, 0)
    box((0.66, 0.06, 0.18), (-0.1, -0.44, 0.27), BLACK, 0)  # drop slot
    box((0.5, 0.02, 0.3), (-0.1, -0.46, 1.62), WHITE, 0, rot=(0, math.radians(4), 0))  # OUT OF ORDER page
    box((0.38, 0.021, 0.05), (-0.1, -0.47, 1.66), RED, 0, rot=(0, math.radians(4), 0))
    plus(-0.1, 1.85, 0.18, ORANGE, -0.44)


def ambulance():
    """Boxy ambulance: orange stripe, light bar, 'URGENT-ISH' down both sides."""
    _cab(WHITE, 2.3, 1.5, 1.3)
    box((1.0, 1.9, 0.5), (3.25, 0, 0.85), WHITE, 0.08)  # hood
    box((0.08, 1.6, 0.3), (3.77, 0, 0.8), STEEL, 0.01)  # grille
    box((4.0, 2.2, 2.4), (-0.6, 0, 1.75), WHITE, 0.1)  # patient box
    for y in (-1.11, 1.11):
        box((4.02, 0.04, 0.22), (-0.6, y, 1.35), ORANGE, 0)
        box((1.0, 0.03, 0.9), (-1.6 if y < 0 else 0.4, y, 1.75), GLASS, 0)
    text("URGENT-ISH", 0.34, (0.3, -1.13, 2.45), ORANGE)
    text("URGENT-ISH", 0.34, (-1.5, 1.13, 2.45), ORANGE, rot=(R90, 0, math.pi))
    plus(-2.61, 2.2, 0.6, ORANGE, 0)  # (rear doors)
    box((0.04, 1.0, 1.6), (-2.62, 0, 1.5), WHITE, 0.01)
    box((0.04, 0.02, 1.6), (-2.64, 0, 1.5), BLACK, 0)
    box((0.5, 1.7, 0.14), (2.4, 0, 2.27), WHITE, 0.03)
    for i, m in enumerate((LIT_RED, LIT_WHITE, LIT_RED)):
        box((0.35, 0.45, 0.14), (2.4, -0.55 + i * 0.55, 2.36), m, 0.02)
    for x in (2.6, -1.6):
        for y in (-0.95, 0.95):
            wheel(x, y, 0.42, 0.28)


def wheelchair():
    for y in (-0.3, 0.3):
        torus(0.3, 0.035, (0.05, y, 0.32), RUBBER, 16, 5, rot=(R90, 0, 0))
        cyl(0.27, 0.02, (0.05, y, 0.32), STEEL, 10, rot=(R90, 0, 0))
        cyl(0.07, 0.04, (-0.42, y, 0.07), RUBBER, 8, rot=(R90, 0, 0))
        box((0.55, 0.03, 0.03), (-0.15, y * 0.93, 0.5), STEEL, 0)
        box((0.03, 0.03, 0.55), (0.25, y * 0.93, 0.75), STEEL, 0)  # back post
        box((0.14, 0.03, 0.03), (0.3, y * 0.93, 1.02), RUBBER, 0)  # push handle
    box((0.48, 0.56, 0.05), (-0.05, 0, 0.52), BLACK, 0.01)  # seat
    box((0.04, 0.56, 0.45), (0.26, 0, 0.8), BLACK, 0.01)  # back
    box((0.18, 0.5, 0.03), (-0.45, 0, 0.18), STEEL, 0)  # footrest
    box((0.14, 0.12, 0.05), (0.33, 0.3, 1.06), RED, 0.01)  # a bike horn, for some reason


# ---- Fire Station 2 ----
def fire_engine():
    _cab(FIRE_RED, 2.9, 1.8, 1.7)
    box((5.2, 2.4, 1.9), (-0.9, 0, 1.55), FIRE_RED, 0.08)  # body with compartments
    for i in range(4):
        box((1.1, 2.42, 1.3), (1.0 - i * 1.25, 0, 1.4), CHROME, 0.02)
        box((1.0, 2.44, 0.06), (1.0 - i * 1.25, 0, 1.4), FIRE_RED, 0)
    box((5.4, 2.44, 0.12), (-0.9, 0, 0.62), WHITE, 0)  # bumper stripe
    for y in (-0.6, 0.6):  # ladder on top
        box((5.6, 0.08, 0.12), (-0.6, y, 2.68), WHITE, 0.01)
    for i in range(10):
        box((0.06, 1.2, 0.06), (-3.1 + i * 0.55, 0, 2.68), WHITE, 0)
    for x in (-3.1, 1.6):
        box((0.2, 1.4, 0.2), (x, 0, 2.55), STEEL, 0.01)
    box((0.5, 1.9, 0.14), (2.9, 0, 2.43), BLACK, 0.02)  # light bar
    for i, m in enumerate((LIT_RED, LIT_WHITE, LIT_RED, LIT_AMBER)):
        box((0.36, 0.38, 0.14), (2.9, -0.69 + i * 0.46, 2.55), m, 0.02)
    box((0.1, 1.9, 0.5), (3.85, 0, 1.0), CHROME, 0.02)  # front bumper / grille
    text("2", 0.7, (2.9, -1.21, 1.2), GOLD, res=3)
    text("2", 0.7, (2.9, 1.21, 1.2), GOLD, rot=(R90, 0, math.pi), res=3)
    for x in (2.9, -0.8, -2.4):
        for y in (-1.05, 1.05):
            wheel(x, y, 0.52, 0.34)


def hose_reel():
    for y in (-0.42, 0.42):
        cyl(0.5, 0.04, (0, y, 0.62), FIRE_RED, 14, rot=(R90, 0, 0))
        box((0.06, 0.06, 0.62), (0.32, y, 0.31), IRON, 0, rot=(0, math.radians(-25), 0))
        box((0.06, 0.06, 0.62), (-0.32, y, 0.31), IRON, 0, rot=(0, math.radians(25), 0))
    cyl(0.06, 0.9, (0, 0, 0.62), STEEL, 8, rot=(R90, 0, 0))
    for k in range(4):  # wound hose
        torus(0.22 + k * 0.05, 0.04, (0, -0.3 + k * 0.2, 0.62), C("hose", 0xd8c890, 0.8), 14, 4, rot=(R90, 0, 0))
    box((0.6, 0.12, 0.04), (0.4, -0.4, 0.02), C("hose", 0xd8c890, 0.8), 0)  # loose end
    cyl(0.05, 0.16, (0.75, -0.4, 0.04), CHROME, 8, rot=(0, R90, 0))  # nozzle


def bay_door():
    """Station bay frame with a roll-up door half open and a big '2' above it."""
    for x in (-2.3, 2.3):
        box((0.4, 0.5, 4.2), (x, 0, 2.1), C("brick", 0xa24a32, 0.95), 0.02)
    box((5.0, 0.5, 0.9), (0, 0, 4.55), C("brick", 0xa24a32, 0.95), 0.02)
    for i in range(6):  # roll-up slats, stuck halfway
        box((4.2, 0.1, 0.32), (0, 0.05, 2.35 + i * 0.32), WHITE, 0.01)
    box((4.2, 0.12, 0.05), (0, 0.05, 2.2), BLACK, 0)
    box((1.2, 0.08, 1.0), (0, -0.27, 4.55), WHITE, 0.03)
    text("2", 0.85, (0, -0.33, 4.52), FIRE_RED, extrude=0.02, res=3)
    box((0.3, 0.05, 0.4), (1.9, -0.27, 1.4), YELLOW, 0.01)  # door button
    box((4.2, 0.4, 0.04), (0, -0.4, 0.02), YELLOW, 0)  # painted 'keep clear' line


def chili_stove():
    """Station kitchen: four-burner stove, a cauldron of chili and the ladle of destiny."""
    box((0.9, 0.7, 0.9), (0, 0, 0.45), STEEL, 0.02)
    box((0.7, 0.02, 0.4), (0, -0.36, 0.42), BLACK, 0)  # oven window
    box((0.9, 0.12, 0.25), (0, 0.32, 1.02), STEEL, 0.02)  # back panel
    for i in range(4):
        cyl(0.03, 0.04, (-0.3 + i * 0.2, -0.36, 0.78), BLACK, 6, rot=(R90, 0, 0))  # knobs
    for x in (-0.2, 0.2):
        for y in (-0.15, 0.15):
            torus(0.1, 0.015, (x, y, 0.91), IRON, 10, 4)
    cyl(0.25, 0.4, (-0.18, -0.05, 1.12), IRON, 14)  # pot
    cyl(0.23, 0.02, (-0.18, -0.05, 1.3), CHILI, 14)
    for a in (0.5, 2.1, 3.9):
        sphere(0.04, (-0.18 + 0.12 * math.cos(a), -0.05 + 0.12 * math.sin(a), 1.32), C("bean", 0x5a1a0c, 0.6), 6)
    cyl(0.015, 0.5, (-0.1, 0.0, 1.45), STEEL, 6, rot=(math.radians(25), math.radians(-15), 0))  # ladle handle
    box((0.18, 0.02, 0.2), (0.28, -0.37, 0.98), WHITE, 0)  # 'DO NOT TOUCH - CAPT' card
    box((0.12, 0.021, 0.03), (0.28, -0.375, 1.02), RED, 0)


def cat_tree_sign():
    """Station board: 'DAYS SINCE LAST CAT IN TREE' with a flip number stuck on 0."""
    for x in (-0.8, 0.8):
        cyl(0.05, 1.1, (x, 0, 0.55), STEEL, 8)
    box((1.9, 0.08, 1.1), (0, 0, 1.6), WHITE, 0.03)
    box((1.8, 0.02, 0.26), (0, -0.05, 1.96), FIRE_RED, 0)
    text("DAYS SINCE LAST", 0.14, (0, -0.065, 1.98), WHITE, extrude=0.004)
    text("CAT IN TREE", 0.17, (0, -0.05, 1.72), BLACK, extrude=0.004)
    box((0.55, 0.04, 0.42), (0, -0.05, 1.3), BLACK, 0.01)
    text("0", 0.38, (0, -0.075, 1.3), LIT_AMBER, extrude=0.004, res=3)
    box((0.2, 0.05, 0.16), (0.62, -0.05, 1.28), C("cat", 0xe08a30, 0.9), 0.02)  # cat sticker
    sphere(0.06, (0.62, -0.06, 1.4), C("cat", 0xe08a30, 0.9), 6)


# ---- Pop-up shop sets (the FOR LEASE shop changes business per shift) ----
def washer_dryer():
    """Laundromat pair: coin washer, coin dryer, one lonely sock."""
    for x, body, door in ((-0.36, WHITE, GLASS), (0.36, CREAM, BLACK)):
        box((0.7, 0.72, 1.05), (x, 0, 0.53), body, 0.03)
        torus(0.22, 0.04, (x, -0.37, 0.5), STEEL, 14, 4, rot=(R90, 0, 0))
        cyl(0.2, 0.02, (x, -0.36, 0.5), door, 14, rot=(R90, 0, 0))
        box((0.66, 0.14, 0.2), (x, 0.28, 1.15), body, 0.02)  # control hump
        box((0.12, 0.05, 0.14), (x + 0.2, -0.37, 0.88), STEEL, 0.01)  # coin slide
        box((0.2, 0.02, 0.06), (x - 0.12, -0.37, 0.92), SCREEN_GREEN, 0)
    box((0.3, 0.1, 0.06), (0.25, -0.1, 1.09), PINK, 0.02, rot=(0, 0, math.radians(30)))  # the sock


def escape_door():
    """Escape-room door: plywood, six padlocks, one chain, a sign that oversells it."""
    box((1.3, 0.2, 2.35), (0, 0.05, 1.18), BLACK, 0.01)  # frame
    box((1.0, 0.08, 2.1), (0, -0.04, 1.06), C("plywood", 0xc49a5a, 0.95), 0.01)
    box((0.04, 0.06, 0.06), (0.4, -0.1, 1.05), STEEL, 0)  # handle
    for i, (x, z) in enumerate(((-0.25, 1.6), (0.2, 1.45), (-0.1, 1.2), (0.3, 0.95), (-0.3, 0.8), (0.05, 0.6))):
        box((0.1, 0.05, 0.09), (x, -0.12, z), (GOLD, STEEL, RED, BLUE, GOLD, STEEL)[i], 0.01)
        torus(0.035, 0.01, (x, -0.12, z + 0.06), STEEL, 8, 3, rot=(R90, 0, 0))
    for k in range(8):  # chain across, diagonal
        torus(0.05, 0.012, (-0.42 + k * 0.12, -0.13, 1.65 - k * 0.13), IRON, 6, 3,
              rot=(R90 if k % 2 else 0, 0, 0.8))
    box((1.2, 0.06, 0.3), (0, -0.05, 2.5), BLACK, 0.02)
    text("ESCAPE ROOM", 0.13, (0, -0.085, 2.5), LIT_RED, extrude=0.004)
    box((0.3, 0.02, 0.2), (0.3, -0.09, 1.85), YELLOW, 0, rot=(0, math.radians(-6), 0))  # 'HINT: PUSH'


def cat_tree():
    box((0.8, 0.7, 0.12), (0, 0, 0.06), CARPET, 0.02)
    for x, y, h in ((-0.2, 0.1, 1.0), (0.22, -0.1, 1.55)):
        cyl(0.07, h, (x, y, h / 2 + 0.1), C("sisal", 0xb8a070, 1.0), 8)
    box((0.55, 0.5, 0.08), (-0.15, 0.05, 1.12), CARPET, 0.02)
    box((0.5, 0.5, 0.36), (0.2, -0.05, 0.4), CARPET, 0.03)  # cubby
    cyl(0.12, 0.02, (0.2, -0.31, 0.4), BLACK, 10, rot=(R90, 0, 0))
    cyl(0.28, 0.08, (0.22, -0.1, 1.68), CARPET, 12)  # top perch
    cyl(0.005, 0.25, (-0.35, 0.05, 1.0), WHITE, 4)  # dangling toy
    sphere(0.05, (-0.35, 0.05, 0.86), PINK, 6)
    box((0.3, 0.2, 0.14), (0.25, -0.1, 1.79), C("cat", 0xe08a30, 0.9), 0.05)  # the cat, judging you
    sphere(0.08, (0.12, -0.1, 1.86), C("cat", 0xe08a30, 0.9), 6)


def dollar_sign():
    """Storefront sign for the shop where everything is a dollar and one cent."""
    box((3.0, 0.15, 0.8), (0, 0, 3.0), YELLOW, 0.04)
    box((2.9, 0.02, 0.7), (0, -0.08, 3.0), C("sign_green", 0x1f7a3a, 0.6), 0)
    text("$1.01", 0.34, (-0.85, -0.09, 3.0), YELLOW, extrude=0.01, res=3)
    text("EVERYTHING", 0.2, (0.6, -0.09, 3.05), WHITE, extrude=0.006)
    text("(MOST THINGS)", 0.09, (0.6, -0.09, 2.82), YELLOW, extrude=0.004)
    for x in (-1.3, 1.3):
        box((0.05, 0.3, 0.05), (x, 0.15, 3.38), STEEL, 0)


def crypto_cart():
    """Push cart selling 'investment opportunities'. The chart only goes one way."""
    box((1.5, 0.8, 0.9), (0, 0, 0.6), C("cart_purple", 0x5a2a9a, 0.5), 0.04)
    box((1.55, 0.85, 0.05), (0, 0, 1.07), CHROME, 0.01)
    for x in (-0.55, 0.55):
        cyl(0.2, 0.08, (x, -0.42, 0.2), RUBBER, 12, rot=(R90, 0, 0))
        cyl(0.2, 0.08, (x, 0.42, 0.2), RUBBER, 12, rot=(R90, 0, 0))
    box((0.06, 0.6, 0.06), (0.85, 0, 1.0), STEEL, 0)  # push bar
    cyl(0.025, 1.4, (-0.5, 0.2, 1.75), STEEL, 6)
    cyl(0.85, 0.35, (-0.5, 0.2, 2.5), GOLD, 10, r2=0.05)  # umbrella
    box((0.6, 0.05, 0.42), (0.1, -0.1, 1.32), BLACK, 0.02, rot=(math.radians(-10), 0, 0))  # screen
    for i, dz in enumerate((0.1, 0.05, 0.07, -0.02, -0.12)):  # chart line, falling
        box((0.11, 0.02, 0.02), (-0.1 + i * 0.1, -0.13, 1.33 + dz), SCREEN_GREEN if i < 2 else LIT_RED, 0,
            rot=(0, math.radians(20 if i > 1 else -15), 0))
    cyl(0.28, 0.05, (0.0, -0.43, 0.6), GOLD, 14, rot=(R90, 0, 0))  # giant coin on the front
    text("C", 0.3, (0.0, -0.46, 0.6), C("coin_dark", 0x8a6a10, 0.5), extrude=0.004, res=3)
    text("BUY THE DIP", 0.13, (0, -0.42, 0.9), WHITE, extrude=0.004)


def dumbbell_rack():
    """Pop-up gym rack, two tiers; the heaviest pair has never been touched."""
    for x in (-0.75, 0.75):
        box((0.08, 0.5, 0.85), (x, 0, 0.43), BLACK, 0.01)
    for z, y in ((0.45, -0.08), (0.78, 0.12)):
        box((1.6, 0.25, 0.04), (0, y, z), BLACK, 0.01, rot=(math.radians(-12), 0, 0))
    for i in range(5):
        x = -0.6 + i * 0.3
        for z, y in ((0.53, -0.08), (0.86, 0.12)):
            r = 0.05 + i * 0.012
            cyl(r, 0.06, (x - 0.08, y, z), IRON, 8, rot=(0, R90, 0))
            cyl(r, 0.06, (x + 0.08, y, z), IRON, 8, rot=(0, R90, 0))
            cyl(0.015, 0.12, (x, y, z), CHROME, 6, rot=(0, R90, 0))
    box((0.3, 0.02, 0.1), (0.6, -0.28, 0.3), WHITE, 0)  # 'RE-RACK YOUR WEIGHTS' plea


BATCHES["town-infill"] = [er_sign, gurney, waiting_chairs, stuck_clock, er_vending, ambulance, wheelchair,
                          fire_engine, hose_reel, bay_door, chili_stove, cat_tree_sign, washer_dryer, escape_door,
                          cat_tree, dollar_sign, crypto_cart, dumbbell_rack]
