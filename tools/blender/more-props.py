# Batches 2-8 of Paid Leave PD's props (models roadmap, Dec 12). Exec'd by street-props.py, which owns
# the helpers (box, cyl, sphere, mat, hexc) and the colours. Same rules: origin on the ground, front = -Y.
R90 = math.radians(90)
C = lambda name, h, rough=0.7, metal=0.0: mat(name, hexc(h), rough, metal)  # noqa: E731
BROWN = C("brown", 0x6b4a2e, 0.9)
FABRIC = C("fabric_olive", 0x7d8a4a, 0.95)
STAIN = C("stain", 0x8a6a2a, 0.95)
CREAM = C("cream", 0xe8dcc0, 0.8)
GREY = C("grey", 0x6d7178, 0.6)
PURPLE = C("purple", 0x6a4a9a, 0.6)
FELT = C("felt", 0x2a7a3a, 0.95)
DONUT = C("donut", 0xd8a060, 0.8)
ICING = C("icing", 0xf080b0, 0.5)
SKIN_PINK = C("flamingo", 0xff7fb0, 0.5)
STONE = C("stone", 0x8d8f92, 0.95)
NEON = C("lamp_neon", 0xff40c0, 0.3)
SCREEN_DIM = C("screen_tv", 0x4a7ad0, 0.2)
BAGBLK = C("bag_black", 0x202226, 0.4)
TAPE = C("tape_yellow", 0xffd21a, 0.5)
WATER = C("glass_water", 0x5ab0e0, 0.1)
CHROME = STEEL


def legs4(w, d, h, m, t=0.06, z0=0):
    for x in (-w / 2 + t, w / 2 - t):
        for y in (-d / 2 + t, d / 2 - t):
            box((t, t, h), (x, y, z0 + h / 2), m, 0)


def wheel(x, y, r=0.35, w=0.25, z=None):
    # Axle along Y: vehicles run along X. Tyre plus a chunky hub on each side.
    cyl(r, w, (x, y, r if z is None else z), BLACK, 14, rot=(R90, 0, 0))
    cyl(r * 0.55, w + 0.04, (x, y, r if z is None else z), STEEL, 10, rot=(R90, 0, 0))


def sign_post(face, h=2.2, shape=4, size=0.35):
    cyl(0.035, h, (0, 0, h / 2), STEEL, 8)
    cyl(size, 0.03, (0, -0.04, h), face, shape, rot=(R90, 0, math.radians(45 if shape == 4 else 0)))


# ---- Batch 2: streets ----
def hydrant():
    cyl(0.16, 0.6, (0, 0, 0.3), RED, 10)
    sphere(0.17, (0, 0, 0.62), RED, 8)
    cyl(0.07, 0.36, (0, 0, 0.4), RED, 8, rot=(0, R90, 0))
    cyl(0.08, 0.1, (0, -0.17, 0.4), RED, 8, rot=(R90, 0, 0))
    cyl(0.2, 0.06, (0, 0, 0.03), RED, 10)


def crosswalk_sign():
    sign_post(YELLOW, 2.3, 4, 0.4)
    box((0.12, 0.02, 0.3), (0, -0.065, 2.3), BLACK, 0)


def kids_sign():
    cyl(0.035, 1.2, (0, 0, 0.6), STEEL, 8)
    cyl(0.035, 1.1, (0.25, 0, 1.6), STEEL, 8, rot=(0, math.radians(-28), 0))  # bent by a reversing van
    box((0.55, 0.03, 0.5), (0.5, -0.04, 2.1), YELLOW, 0.01, rot=(0, math.radians(-28), 0))


def speed_bump():
    cyl(0.25, 3.6, (0, 0, 0.0), YELLOW, 10, rot=(0, R90, 0))
    for x in (-1.2, 0, 1.2):
        box((0.4, 0.52, 0.02), (x, 0, 0.245), BLACK, 0)


def manhole():
    cyl(0.4, 0.03, (0, 0, 0.015), IRON, 14)
    for x in (-0.2, 0, 0.2):
        box((0.04, 0.6, 0.01), (x, 0, 0.035), BLACK, 0)


def storm_drain():
    box((0.9, 0.4, 0.05), (0, 0, 0.025), IRON, 0)
    for x in range(-3, 4):
        box((0.06, 0.34, 0.02), (x * 0.12, 0, 0.06), BLACK, 0)


def bike_rack():
    for x in (-0.6, -0.2, 0.2, 0.6):
        cyl(0.03, 0.8, (x, 0, 0.4), STEEL, 6)
    box((1.4, 0.05, 0.05), (0, 0, 0.8), STEEL, 0)
    wheel(-0.2, -0.35, 0.32, 0.04)  # the bike: one wheel left, the rest stolen
    box((0.04, 0.04, 0.6), (-0.2, -0.35, 0.55), RED, 0, rot=(0, math.radians(20), 0))


def utility_box():
    box((0.9, 0.5, 1.2), (0, 0, 0.6), C("box_green", 0x5c7a58), 0.03)
    for i, m in enumerate((WHITE, YELLOW, PINK, CREAM)):
        box((0.22, 0.01, 0.28), (-0.3 + i * 0.2, -0.26, 0.5 + (i % 2) * 0.35), m, 0, rot=(0, math.radians(i * 7 - 10), 0))


def mailbox_cluster():
    cyl(0.06, 0.9, (0, 0, 0.45), GREY, 8)
    box((1.0, 0.45, 0.8), (0, 0, 1.3), GREY, 0.03)
    for r in range(3):
        for c in range(4):
            box((0.2, 0.02, 0.2), (-0.34 + c * 0.23, -0.23, 1.05 + r * 0.25), STEEL, 0)


def recycling():
    for x, m in ((-0.35, BLUE), (0.35, GREEN)):
        box((0.6, 0.7, 0.95), (x, 0, 0.48), m, 0.04)
        box((0.64, 0.74, 0.06), (x, 0, 0.98), m, 0.02, rot=(math.radians(-8), 0, 0))
        wheel(x, 0.3, 0.08, 0.05)


def sandwich_board():
    for s in (-1, 1):
        box((0.6, 0.03, 0.95), (0, s * 0.18, 0.45), BLACK, 0.01, rot=(math.radians(s * 15), 0, 0))
        box((0.5, 0.01, 0.7), (0, s * 0.2, 0.47), CREAM, 0, rot=(math.radians(s * 15), 0, 0))


def planter():
    box((1.2, 0.6, 0.5), (0, 0, 0.25), CONCRETE, 0.03)
    box((1.1, 0.5, 0.05), (0, 0, 0.5), BROWN, 0)
    for x in (-0.35, 0, 0.35):
        sphere(0.22, (x, 0, 0.66), GREEN, 7)


def power_pole():
    cyl(0.14, 9, (0, 0, 4.5), DARKWOOD, 8)
    box((2.2, 0.12, 0.12), (0, 0, 8.4), DARKWOOD, 0)
    cyl(0.32, 0.9, (0, 0.35, 7.2), GREY, 10)
    for x in (-0.9, 0, 0.9):
        cyl(0.05, 0.15, (x, 0, 8.53), WHITE, 6)


def sawhorse():
    box((1.6, 0.12, 0.22), (0, 0, 0.9), WHITE, 0.01)
    for x in (-0.5, -0.1, 0.3, 0.7):
        box((0.16, 0.13, 0.22), (x - 0.1, 0, 0.9), ORANGE, 0)
    for x in (-0.65, 0.65):
        for s in (-1, 1):
            box((0.06, 0.06, 1.0), (x, s * 0.15, 0.48), WHITE, 0, rot=(math.radians(s * 15), 0, 0))
    cyl(0.07, 0.08, (-0.65, 0, 1.06), LIT_AMBER, 8)


# ---- Batch 3: Quik Fuel + Harbor Plaza ----
def fuel_pump():
    box((0.8, 0.5, 0.15), (0, 0, 0.075), CONCRETE, 0.02)
    box((0.7, 0.4, 1.7), (0, 0, 1.0), WHITE, 0.03)
    box((0.72, 0.42, 0.3), (0, 0, 1.75), RED, 0.02)
    box((0.4, 0.02, 0.25), (0, -0.21, 1.3), SCREEN_DIM, 0)
    box((0.08, 0.12, 0.25), (0.39, 0, 1.0), BLACK, 0.01)  # nozzle
    cyl(0.025, 0.9, (0.42, -0.1, 0.6), BLACK, 6)  # hose
    box((0.25, 0.02, 0.2), (-0.15, -0.21, 0.8), GREY, 0, rot=(0, math.radians(12), 0))  # dent


def ice_freezer():
    box((1.3, 0.7, 1.3), (0, 0, 0.65), WHITE, 0.04)
    box((1.1, 0.02, 0.45), (0, -0.36, 0.9), BLUE, 0)
    box((0.05, 0.04, 0.6), (0.55, -0.37, 0.8), STEEL, 0)


def propane_cage():
    box((1.2, 0.7, 1.4), (0, 0, 0.7), C("cage", 0x3a3d44, 0.5, 0.3), 0, )
    for x in (-0.35, 0, 0.35):
        for z in (0.25, 0.85):
            cyl(0.15, 0.45, (x, -0.0, z), WHITE, 10)


def air_machine():
    box((0.5, 0.4, 1.3), (0, 0, 0.65), RED, 0.03)
    box((0.3, 0.02, 0.2), (0, -0.21, 1.0), CREAM, 0)
    cyl(0.25, 0.04, (0.27, 0, 0.7), BLACK, 12, rot=(0, R90, 0))  # coiled hose


def car_wash():
    for x in (-1.9, 1.9):
        box((0.4, 1.2, 3.0), (x, 0, 1.5), BLUE, 0.04)
    box((4.2, 1.2, 0.5), (0, 0, 3.2), BLUE, 0.04)
    for x in (-1.5, 1.5):
        cyl(0.35, 2.4, (x, 0, 1.4), PINK, 10)  # big brushes


def lottery_sign():
    cyl(0.05, 1.5, (0, 0, 0.75), STEEL, 8)
    box((0.9, 0.06, 0.7), (0, 0, 1.8), YELLOW, 0.02)
    sphere(0.2, (0, -0.05, 1.8), RED, 8)


def cart_corral():
    for y in (-0.6, 0.6):
        box((2.4, 0.05, 0.05), (0, y, 0.95), STEEL, 0)
        for x in (-1.15, 1.15):
            cyl(0.03, 0.95, (x, y, 0.48), STEEL, 6)
    box((0.05, 1.2, 0.05), (1.15, 0, 0.95), STEEL, 0)


def security_pillars():
    for x in (-0.6, 0.6):
        box((0.1, 0.4, 1.5), (x, 0, 0.75), GREY, 0.02)
        box((0.12, 0.42, 0.1), (x, 0, 1.4), LIT_RED, 0)


def pony_ride():
    box((1.0, 0.6, 0.25), (0, 0, 0.12), RED, 0.03)
    box((0.9, 0.3, 0.4), (0, 0, 0.75), WHITE, 0.08)  # body
    for x in (-0.35, 0.35):
        for y in (-0.1, 0.1):
            box((0.08, 0.08, 0.4), (x, y, 0.35), WHITE, 0)
    box((0.18, 0.2, 0.45), (0.45, 0, 1.05), WHITE, 0.05, rot=(0, math.radians(20), 0))
    box((0.3, 0.18, 0.15), (0.6, 0, 1.25), WHITE, 0.04)
    box((0.08, 0.22, 0.4), (0.35, 0, 1.1), DARKWOOD, 0)  # mane
    sphere(0.04, (0.62, -0.09, 1.3), BLACK, 6)  # one sad eye


def dumpster2():
    box((1.9, 1.1, 1.2), (0, 0, 0.65), C("dump_green", 0x2e5a3c, 0.6), 0.03)
    box((1.95, 0.6, 0.06), (0, 0.3, 1.3), BLACK, 0.01, rot=(math.radians(-10), 0, 0))
    box((1.95, 0.6, 0.06), (0, -0.4, 1.45), BLACK, 0.01, rot=(math.radians(35), 0, 0))  # lid propped by a mattress
    box((1.2, 0.2, 0.9), (0.3, -0.45, 1.2), WHITE, 0.06, rot=(math.radians(-60), 0, 0))
    for x in (-0.8, 0.8):
        wheel(x, 0.4, 0.07, 0.05)


# ---- Batch 4: homes ----
def couch():
    box((2.0, 0.9, 0.45), (0, 0, 0.3), FABRIC, 0.06)
    box((2.0, 0.25, 0.55), (0, 0.33, 0.75), FABRIC, 0.06)
    for x in (-0.95, 0.95):
        box((0.2, 0.9, 0.35), (x, 0, 0.65), FABRIC, 0.06)
    box((0.5, 0.4, 0.02), (0.3, -0.05, 0.53), STAIN, 0)


def recliner():
    box((0.9, 0.9, 0.45), (0, 0, 0.3), BROWN, 0.06)
    box((0.9, 0.25, 0.7), (0, 0.4, 0.8), BROWN, 0.06, rot=(math.radians(-20), 0, 0))
    box((0.8, 0.5, 0.1), (0, -0.6, 0.35), BROWN, 0.03)  # footrest stuck out


def crt_tv():
    box((1.0, 0.5, 0.5), (0, 0, 0.25), DARKWOOD, 0.02)
    box((0.75, 0.6, 0.6), (0, 0.05, 0.8), GREY, 0.06)
    box((0.58, 0.02, 0.44), (0, -0.26, 0.82), SCREEN_DIM, 0)
    cyl(0.01, 0.4, (0.1, 0.1, 1.25), STEEL, 4, rot=(0, math.radians(30), 0))  # rabbit ears
    cyl(0.01, 0.4, (-0.1, 0.1, 1.25), STEEL, 4, rot=(0, math.radians(-30), 0))


def coffee_table():
    box((1.2, 0.6, 0.06), (0, 0, 0.42), WOOD, 0.01)
    legs4(1.2, 0.6, 0.4, DARKWOOD)
    for i in range(3):
        box((0.42, 0.42, 0.05), (0.2 - i * 0.04, 0, 0.47 + i * 0.05), CREAM, 0.005, rot=(0, 0, math.radians(i * 9)))


def bed():
    box((1.5, 2.0, 0.3), (0, 0, 0.25), DARKWOOD, 0.02)
    box((1.45, 1.95, 0.22), (0, 0, 0.5), WHITE, 0.06)
    box((1.4, 1.2, 0.08), (0, -0.35, 0.64), BLUE, 0.03)
    box((0.6, 0.35, 0.12), (-0.35, 0.75, 0.66), WHITE, 0.05)
    box((1.5, 0.08, 0.9), (0, 1.0, 0.45), DARKWOOD, 0.02)


def mattress():
    box((1.4, 1.95, 0.22), (0, 0, 0.11), CREAM, 0.06)
    box((0.6, 0.5, 0.01), (0.2, 0.3, 0.225), STAIN, 0)


def crib():
    box((1.3, 0.7, 0.08), (0, 0, 0.4), WHITE, 0.01)
    legs4(1.3, 0.7, 1.0, WHITE, 0.05)
    for i in range(11):
        for y in (-0.32, 0.32):
            cyl(0.015, 0.5, (-0.6 + i * 0.12, y, 0.7), WHITE, 5)
    box((1.3, 0.05, 0.05), (0, -0.32, 0.97), WHITE, 0)
    box((1.3, 0.05, 0.05), (0, 0.32, 0.97), WHITE, 0)


def kitchen_table():
    box((1.4, 0.9, 0.06), (0, 0, 0.75), CREAM, 0.01)
    legs4(1.4, 0.9, 0.72, STEEL, 0.04)
    for x, y, r in ((-0.5, -0.65, 0), (0.5, -0.7, 15), (0, 0.65, 180)):
        box((0.42, 0.42, 0.05), (x, y, 0.45), RED, 0.01, rot=(0, 0, math.radians(r)))
        legs4(0.4, 0.4, 0.44, STEEL, 0.03, 0) if False else None
        box((0.42, 0.05, 0.45), (x, y + (0.2 if r < 90 else -0.2), 0.7), RED, 0.01)
        cyl(0.02, 0.44, (x, y, 0.22), STEEL, 6)


def microwave():
    box((0.55, 0.4, 0.33), (0, 0, 0.165), WHITE, 0.02)
    box((0.35, 0.02, 0.25), (-0.07, -0.205, 0.17), BLACK, 0)
    box((0.1, 0.02, 0.25), (0.2, -0.205, 0.17), GREY, 0)


def laundry_pile():
    for i, m in enumerate((BLUE, RED, WHITE, FABRIC, PURPLE, YELLOW)):
        a = i * 1.1
        sphere(0.25 - i * 0.02, (math.cos(a) * 0.25, math.sin(a) * 0.25, 0.12 + (i % 3) * 0.08), m, 6)


def washer():
    for x in (-0.34, 0.34):
        box((0.64, 0.64, 0.9), (x, 0, 0.45), WHITE, 0.03)
        cyl(0.2, 0.03, (x, -0.33, 0.45), GLASS, 14, rot=(R90, 0, 0))
        box((0.6, 0.1, 0.12), (x, 0.27, 0.96), WHITE, 0.01)


def toilet():
    box((0.4, 0.2, 0.4), (0, 0.25, 0.6), WHITE, 0.04)
    cyl(0.2, 0.4, (0, -0.02, 0.2), WHITE, 10, r2=0.13)
    cyl(0.22, 0.05, (0, -0.05, 0.42), WHITE, 12)


def bathtub():
    box((1.6, 0.75, 0.55), (0, 0, 0.28), WHITE, 0.08)
    box((1.4, 0.55, 0.02), (0, 0, 0.45), WATER, 0)
    cyl(0.03, 0.2, (0.7, 0.3, 0.65), CHROME, 6, rot=(R90, 0, 0))


def bookshelf():
    box((1.0, 0.35, 1.8), (0, 0.0, 0.9), DARKWOOD, 0.01)
    for z in (0.35, 0.8, 1.25):
        for i in range(7):
            m = (RED, BLUE, CREAM, GREEN, YELLOW)[i % 5]
            box((0.08, 0.25, 0.3 + (i % 3) * 0.04), (-0.35 + i * 0.1, -0.06, z + 0.17), m, 0, rot=(0, math.radians(8 if i == 6 else 0), 0))


def floor_lamp():
    cyl(0.18, 0.04, (0, 0, 0.02), BLACK, 10)
    cyl(0.02, 1.5, (0, 0, 0.77), STEEL, 6)
    cyl(0.22, 0.3, (0, 0, 1.6), CREAM, 10, r2=0.14)
    sphere(0.06, (0, 0, 1.5), C("lamp_bulb", 0xfff0b0, 0.3), 6)


def gaming_chair():
    cyl(0.3, 0.05, (0, 0, 0.08), BLACK, 5)
    cyl(0.04, 0.35, (0, 0, 0.3), STEEL, 6)
    box((0.55, 0.55, 0.12), (0, 0, 0.5), BLACK, 0.04)
    box((0.55, 0.12, 0.85), (0, 0.27, 0.95), BLACK, 0.04)
    box((0.3, 0.13, 0.6), (0, 0.27, 1.0), RED, 0.03)


def fish_tank():
    box((1.0, 0.4, 0.6), (0, 0, 0.3), BLACK, 0.01)
    box((0.9, 0.35, 0.5), (0, 0, 0.88), WATER, 0)
    box((0.95, 0.4, 0.06), (0, 0, 1.15), BLACK, 0.01)
    sphere(0.05, (0.1, 0, 0.95), ORANGE, 6)
    box((0.06, 0.02, 0.04), (0.16, 0, 0.95), ORANGE, 0)


def treadmill():
    box((0.8, 1.8, 0.2), (0, 0, 0.1), BLACK, 0.03)
    for x in (-0.35, 0.35):
        box((0.06, 0.06, 1.2), (x, -0.8, 0.7), GREY, 0)
    box((0.8, 0.25, 0.15), (0, -0.85, 1.3), GREY, 0.02)
    for i, m in enumerate((BLUE, RED, WHITE)):
        box((0.75, 0.04, 0.7 - i * 0.15), (0, -0.83 + i * 0.03, 0.9), m, 0.01)  # clothes draped on the rail


# ---- Batch 5: bar + donuts ----
def bar_stool():
    cyl(0.2, 0.03, (0, 0, 0.02), STEEL, 10)
    cyl(0.03, 0.7, (0, 0, 0.37), STEEL, 6)
    cyl(0.2, 0.1, (0, 0, 0.76), RED, 12)


def pool_table():
    box((2.4, 1.3, 0.2), (0, 0, 0.75), DARKWOOD, 0.03)
    box((2.2, 1.1, 0.02), (0, 0, 0.86), FELT, 0)
    legs4(2.2, 1.1, 0.68, DARKWOOD, 0.12)
    for i, m in enumerate((RED, YELLOW, BLUE, WHITE, PURPLE)):
        sphere(0.03, (0.4 + (i % 3) * 0.07, -0.1 + i * 0.05, 0.9), m, 6)
    cyl(0.015, 1.45, (-0.3, 0.2, 0.89), WOOD, 5, rot=(0, R90, math.radians(10)))


def jukebox():
    box((0.9, 0.6, 1.3), (0, 0, 0.65), DARKWOOD, 0.04)
    cyl(0.45, 0.6, (0, 0, 1.3), DARKWOOD, 14, rot=(R90, 0, 0))
    box((0.6, 0.02, 0.35), (0, -0.31, 1.15), GLASS, 0)
    for x in (-0.38, 0.38):
        box((0.06, 0.02, 1.1), (x, -0.31, 0.75), NEON, 0)


def dartboard():
    cyl(0.25, 0.04, (0, 0, 1.73), BLACK, 16, rot=(R90, 0, 0))
    cyl(0.17, 0.045, (0, 0, 1.73), CREAM, 16, rot=(R90, 0, 0))
    cyl(0.05, 0.05, (0, 0, 1.73), RED, 12, rot=(R90, 0, 0))
    cyl(0.006, 0.12, (0.15, -0.06, 1.8), YELLOW, 4, rot=(R90, 0, 0))  # one dart, nowhere near


def neon_sign():
    box((1.2, 0.05, 0.6), (0, 0, 1.8), BLACK, 0.01)
    box((0.9, 0.06, 0.05), (0, -0.02, 1.95), NEON, 0)
    box((0.06, 0.06, 0.3), (-0.3, -0.02, 1.75), NEON, 0)
    box((0.06, 0.06, 0.3), (0.3, -0.02, 1.75), C("lamp_neon2", 0x40e0ff, 0.3), 0)


def keg():
    for i, z in enumerate((0.3, 0.9)):
        cyl(0.22, 0.58, (0.0 + i * 0.05, 0, z), CHROME, 12)
        cyl(0.23, 0.05, (0.0 + i * 0.05, 0, z + 0.2), GREY, 12)


def booth():
    box((1.4, 0.55, 0.45), (0, 0, 0.23), RED, 0.04)
    box((1.4, 0.15, 0.8), (0, 0.25, 0.85), RED, 0.04)
    box((1.4, 0.7, 0.05), (0, -0.7, 0.75), DARKWOOD, 0.01)
    cyl(0.04, 0.72, (0, -0.7, 0.37), STEEL, 6)


def donut_case():
    box((1.6, 0.7, 0.8), (0, 0, 0.4), WHITE, 0.02)
    box((1.6, 0.6, 0.5), (0, 0.04, 1.05), GLASS, 0)
    for r in range(2):
        for c in range(6):
            cyl(0.07, 0.04, (-0.6 + c * 0.24, 0.0 + r * 0.25, 0.85), DONUT, 10)
            cyl(0.06, 0.045, (-0.6 + c * 0.24, 0.0 + r * 0.25, 0.86), (ICING, CREAM, BROWN)[(r + c) % 3], 10)


def coffee_urn():
    cyl(0.18, 0.55, (0, 0, 0.28), CHROME, 12)
    cyl(0.18, 0.06, (0, 0, 0.58), BLACK, 12)
    box((0.06, 0.08, 0.06), (0, -0.2, 0.12), BLACK, 0)


def donut_tower():
    for i in range(6):
        box((0.42, 0.42, 0.1), (0.02 * ((i * 3) % 5 - 2), 0.02 * ((i * 7) % 5 - 2), 0.05 + i * 0.105), PINK, 0.005,
            rot=(0, 0, math.radians(i * 6 - 12)))


def register_counter():
    box((2.0, 0.7, 1.0), (0, 0, 0.5), CREAM, 0.02)
    box((2.05, 0.75, 0.05), (0, 0, 1.02), DARKWOOD, 0.01)
    box((0.4, 0.35, 0.18), (0.5, 0, 1.13), GREY, 0.02)
    box((0.3, 0.05, 0.2), (0.5, 0.1, 1.3), SCREEN_DIM, 0, rot=(math.radians(-20), 0, 0))
    box((0.25, 0.25, 0.3), (-0.6, 0, 1.2), GLASS, 0)  # tip jar, empty


def menu_board():
    box((2.0, 0.06, 0.9), (0, 0, 2.3), BLACK, 0.02)
    for i in range(5):
        box((0.8, 0.02, 0.06), (-0.45, -0.035, 2.6 - i * 0.14), WHITE, 0)
        box((0.15, 0.02, 0.06), (0.75, -0.035, 2.6 - i * 0.14), YELLOW, 0)


# ---- Batch 6: vehicles ----
def _cab(color, x, l=1.6, h=1.3):
    box((l, 1.8, h), (x, 0, 0.55 + h / 2), color, 0.08)
    box((l * 0.6, 1.82, 0.5), (x - l * 0.1, 0, 0.55 + h * 0.8), GLASS, 0)


def tow_truck():
    _cab(YELLOW, 1.9)
    box((3.4, 1.9, 0.4), (-0.6, 0, 0.75), GREY, 0.03)
    box((0.15, 0.15, 2.2), (-1.6, 0, 1.6), YELLOW, 0, rot=(0, math.radians(-35), 0))
    box((0.6, 0.3, 0.12), (1.9, 0, 1.95), LIT_AMBER, 0.01)
    for x in (2.0, -1.2):
        for y in (-0.85, 0.85):
            wheel(x, y, 0.45)


def ice_cream_truck():
    box((5.0, 2.1, 2.2), (0, 0, 1.6), WHITE, 0.1)
    box((1.4, 2.12, 0.8), (1.9, 0, 2.0), GLASS, 0)
    box((1.6, 0.05, 0.8), (-0.6, -1.06, 1.8), BLACK, 0)  # serving window
    box((2.0, 0.06, 0.25), (-0.6, -1.07, 2.4), PINK, 0)
    sphere(0.45, (-0.8, 0, 3.0), PINK, 8)  # giant scoop on the roof
    cyl(0.3, 0.7, (-0.8, 0, 2.6), DONUT, 8, r2=0.05)
    for x in (1.6, -1.6):
        for y in (-0.95, 0.95):
            wheel(x, y, 0.42)


def food_truck():
    box((5.2, 2.2, 2.4), (0, 0, 1.7), ORANGE, 0.1)
    box((1.2, 2.22, 0.8), (2.1, 0, 2.2), GLASS, 0)
    box((2.2, 0.05, 1.0), (-0.6, -1.11, 1.9), BLACK, 0)
    box((2.4, 0.8, 0.06), (-0.6, -1.5, 2.6), YELLOW, 0.01, rot=(math.radians(-25), 0, 0))  # awning flap
    for x in (1.7, -1.7):
        for y in (-1.0, 1.0):
            wheel(x, y, 0.42)


def garbage_truck():
    _cab(WHITE, 2.4, 1.6, 1.5)
    box((4.4, 2.3, 2.6), (-0.9, 0, 1.9), GREEN, 0.08)
    box((0.3, 2.0, 1.6), (-3.2, 0, 1.4), GREY, 0.04)
    for x in (2.4, -0.6, -2.2):
        for y in (-1.0, 1.0):
            wheel(x, y, 0.5, 0.35)


def motorbike():
    wheel(0.75, 0, 0.32, 0.12)
    wheel(-0.75, 0, 0.32, 0.12)
    box((1.2, 0.3, 0.3), (0, 0, 0.65), BLACK, 0.05)
    box((0.6, 0.35, 0.25), (0.2, 0, 0.85), RED, 0.08)
    box((0.5, 0.28, 0.1), (-0.35, 0, 0.85), BLACK, 0.04)
    box((0.05, 0.7, 0.05), (0.65, 0, 1.1), STEEL, 0)
    cyl(0.03, 0.6, (0.62, 0, 0.75), STEEL, 6, rot=(0, math.radians(-20), 0))


def golf_cart():
    box((2.2, 1.2, 0.35), (0, 0, 0.5), WHITE, 0.06)
    box((0.8, 1.1, 0.4), (-0.1, 0, 0.85), CREAM, 0.05)
    box((0.12, 1.1, 0.6), (-0.45, 0, 1.15), CREAM, 0.03)
    for x in (0.8, -0.8):
        for y in (-0.5, 0.5):
            cyl(0.03, 1.2, (x * 0.9, y, 1.4), STEEL, 6)
            wheel(x, y, 0.2, 0.15)
    box((2.0, 1.25, 0.06), (0, 0, 2.0), GREEN, 0.02)


def school_bus():
    box((9.0, 2.4, 2.6), (0, 0, 1.8), YELLOW, 0.12)
    box((1.4, 2.3, 1.4), (5.0, 0, 1.2), YELLOW, 0.08)
    for i in range(8):
        box((0.8, 2.42, 0.7), (3.5 - i * 1.0, 0, 2.4), GLASS, 0)
    box((9.0, 2.44, 0.1), (0, 0, 1.6), BLACK, 0)
    for x in (4.6, -2.8):
        for y in (-1.05, 1.05):
            wheel(x, y, 0.5, 0.3)


def sunk_boat():
    box((4.0, 1.6, 0.8), (0, 0, 0.4), WHITE, 0.15, rot=(math.radians(14), math.radians(-6), 0))
    box((1.0, 1.3, 0.25), (1.6, 0, 0.6), BLUE, 0.05, rot=(math.radians(14), 0, 0))
    box((1.2, 1.0, 0.8), (-0.5, 0.15, 1.1), WHITE, 0.08, rot=(math.radians(14), 0, 0))
    cyl(0.03, 2.4, (-0.5, 0.35, 2.4), STEEL, 6, rot=(math.radians(25), 0, 0))
    box((0.6, 0.01, 0.4), (-0.5, 0.6, 3.2), RED, 0, rot=(math.radians(25), 0, 0))


# ---- Batch 7: graveyard, trailer park, substation ----
def tombstone_a():
    box((0.6, 0.2, 0.8), (0, 0, 0.4), STONE, 0.06)
    cyl(0.3, 0.2, (0, 0, 0.8), STONE, 12, rot=(R90, 0, 0))


def tombstone_b():
    box((0.12, 0.12, 1.1), (0, 0, 0.55), STONE, 0.02)
    box((0.6, 0.12, 0.12), (0, 0, 0.8), STONE, 0.02)


def tombstone_c():
    box((0.7, 0.25, 0.5), (0, 0, 0.25), STONE, 0.05, rot=(0, math.radians(12), 0))  # leaning


def tombstone_d():
    box((0.8, 0.4, 0.25), (0, 0, 0.12), STONE, 0.04)
    box((0.3, 0.3, 1.2), (0, 0, 0.85), STONE, 0.02)
    cyl(0.18, 0.4, (0, 0, 1.65), STONE, 4, r2=0.0)


def mausoleum():
    box((3.0, 3.6, 0.3), (0, 0, 0.15), STONE, 0.03)
    box((2.6, 3.2, 2.4), (0, 0.1, 1.5), STONE, 0.04)
    for x in (-1.1, -0.4, 0.4, 1.1):
        cyl(0.15, 2.4, (x, -1.6, 1.5), CREAM, 8)
    box((3.0, 3.6, 0.3), (0, 0, 2.85), STONE, 0.03)
    cyl(1.6, 0.8, (0, 0, 3.4), STONE, 3, rot=(0, R90, R90 / 3 * 0), r2=None)
    box((0.9, 0.05, 1.6), (0, -1.5, 1.1), IRON, 0)


def wheelbarrow():
    box((0.7, 1.0, 0.3), (0, 0.1, 0.5), GREEN, 0.04)
    wheel(0, -0.45, 0.18, 0.08) if False else cyl(0.18, 0.08, (0, -0.45, 0.18), BLACK, 10, rot=(0, R90, 0))
    for x in (-0.25, 0.25):
        box((0.04, 1.3, 0.04), (x, 0.3, 0.45), WOOD, 0, rot=(math.radians(10), 0, 0))
        box((0.04, 0.04, 0.35), (x, 0.4, 0.17), STEEL, 0)


def flamingos():
    for i, (x, y, r) in enumerate(((0, 0, 0), (0.5, 0.25, 40), (-0.45, 0.2, -30))):
        cyl(0.01, 0.5, (x, y, 0.25), BLACK, 4)
        sphere(0.12, (x, y, 0.58), SKIN_PINK, 6)
        cyl(0.025, 0.3, (x + 0.08, y, 0.8), SKIN_PINK, 5, rot=(0, math.radians(20), 0))
        sphere(0.05, (x + 0.12, y, 0.95), SKIN_PINK, 6)


def kiddie_pool():
    cyl(0.9, 0.25, (0, 0, 0.125), C("pool_blue", 0x4ab0e8, 0.4), 16)
    cyl(0.82, 0.02, (0, 0, 0.2), C("glass_pool", 0x7ccbd8, 0.1), 16)
    sphere(0.12, (0.3, 0.2, 0.25), YELLOW, 6)  # rubber duck, the only resident


def grill():
    cyl(0.3, 0.35, (0, 0, 0.85), BLACK, 12)
    sphere(0.3, (0, 0, 1.0), BLACK, 8)
    for a in (0, 2.1, 4.2):
        cyl(0.02, 0.8, (math.cos(a) * 0.18, math.sin(a) * 0.18, 0.4), STEEL, 4)


def satellite_dish():
    cyl(0.04, 1.2, (0, 0, 0.6), GREY, 6)
    cyl(0.45, 0.12, (0, -0.15, 1.3), CREAM, 14, r2=0.05, rot=(math.radians(60), 0, 0))
    cyl(0.015, 0.5, (0, -0.35, 1.25), GREY, 4, rot=(math.radians(60), 0, 0))


def lawn_chairs():
    for x, r in ((-0.4, -15), (0.4, 20)):
        for z, t in ((0.3, 0), (0.6, 60)):
            box((0.5, 0.45, 0.04), (x, 0.05 * (t / 60), z), C("chair_stripe", 0x48c0a8, 0.6), 0,
                rot=(math.radians(t), 0, math.radians(r)))
        legs4(0.5, 0.45, 0.3, STEEL, 0.02) if x < 0 else None


def transformer_box():
    box((1.8, 1.4, 1.6), (0, 0, 0.8), C("sub_grey", 0x7a8490, 0.5, 0.3), 0.03)
    for i in range(6):
        box((0.05, 1.45, 1.2), (-0.75 + i * 0.3, 0, 0.8), GREY, 0)
    for x in (-0.5, 0, 0.5):
        cyl(0.08, 0.5, (x, 0, 1.85), CREAM, 6)
    box((0.35, 0.02, 0.3), (0, -0.71, 1.2), YELLOW, 0)


def warning_sign():
    box((0.6, 0.03, 0.45), (0, 0, 1.4), WHITE, 0.01)
    box((0.58, 0.035, 0.12), (0, 0, 1.55), RED, 0)
    cyl(0.12, 0.04, (0, -0.01, 1.35), YELLOW, 3, rot=(R90, 0, 0))
    cyl(0.03, 1.4, (0, 0.03, 0.7), STEEL, 6)


def fence_gate():
    for x in (-1.0, 1.0):
        cyl(0.05, 2.2, (x, 0, 1.1), STEEL, 8)
    box((2.0, 0.02, 1.8), (0, 0, 1.0), C("glass_chain", 0x9aa3ab, 0.4), 0)
    box((2.0, 0.05, 0.05), (0, 0, 1.9), STEEL, 0)
    for x in range(-4, 5):
        box((0.02, 0.02, 0.3), (x * 0.24, 0, 2.15), STEEL, 0, rot=(0, math.radians(20 * (x % 2 * 2 - 1)), 0))


# ---- Batch 8: police gear and evidence ----
def evidence_bag():
    box((0.3, 0.02, 0.4), (0, 0, 0.01), C("glass_bag", 0xe8e8e8, 0.3), 0, rot=(R90, 0, 0))
    box((0.3, 0.025, 0.08), (0, -0.16, 0.012), RED, 0, rot=(R90, 0, 0))


def evidence_markers():
    for i in range(4):
        x = i * 0.35 - 0.5
        box((0.12, 0.12, 0.15), (x, 0, 0.075), YELLOW, 0.005, rot=(math.radians(25), 0, math.radians(i * 20)))
        box((0.04, 0.01, 0.06), (x, -0.07, 0.08), BLACK, 0)


def traffic_cone2():
    box((0.4, 0.4, 0.04), (0, 0, 0.02), ORANGE, 0.005)
    cyl(0.15, 0.7, (0, 0, 0.39), ORANGE, 10, r2=0.03)
    cyl(0.12, 0.1, (0, 0, 0.42), WHITE, 10, r2=0.1)


def road_flare():
    cyl(0.025, 0.3, (0, 0, 0.025), RED, 8, rot=(0, R90, 0))
    sphere(0.06, (0.17, 0, 0.04), C("lamp_flare", 0xff4020, 0.2), 6)


def spike_strip2():
    for i in range(6):
        box((0.4, 0.15, 0.04), (i * 0.42 - 1.05, 0, 0.02), BLACK, 0, rot=(0, 0, math.radians((i % 2) * 18 - 9)))
        for k in (-0.1, 0.1):
            cyl(0.02, 0.1, (i * 0.42 - 1.05 + k, 0, 0.08), STEEL, 4, r2=0.0)


def breathalyzer():
    box((0.07, 0.03, 0.15), (0, 0, 0.075), YELLOW, 0.01)
    box((0.04, 0.005, 0.03), (0, -0.016, 0.11), SCREEN_DIM, 0)
    cyl(0.008, 0.08, (0, 0, 0.18), WHITE, 6)


def clipboard():
    box((0.23, 0.01, 0.32), (0, 0, 0.005), BROWN, 0, rot=(R90, 0, 0))
    box((0.21, 0.012, 0.26), (0, 0.01, 0.006), WHITE, 0, rot=(R90, 0, 0))
    box((0.08, 0.015, 0.03), (0, -0.15, 0.012), STEEL, 0, rot=(R90, 0, 0))


def tape_stand():
    for x in (-1.2, 1.2):
        cyl(0.05, 1.0, (x, 0, 0.5), BLACK, 8)
        cyl(0.2, 0.05, (x, 0, 0.025), BLACK, 10)
    box((2.4, 0.01, 0.07), (0, 0, 0.95), TAPE, 0)


def body_bag():
    box((0.65, 1.9, 0.3), (0, 0, 0.15), BAGBLK, 0.1)
    box((0.02, 1.7, 0.02), (0, 0, 0.31), STEEL, 0)
    sphere(0.18, (0, 0.7, 0.3), BAGBLK, 7)  # head end bulge


def roof_coffee():
    cyl(0.045, 0.14, (0, 0, 0.07), WHITE, 10, r2=0.038)
    cyl(0.047, 0.02, (0, 0, 0.145), BLACK, 10)
    cyl(0.046, 0.04, (0, 0, 0.06), BROWN, 10)


# ---- Batch 9: park and harbor ----
def swing_set():
    for x in (-1.3, 1.3):
        for s in (-1, 1):
            box((0.08, 0.08, 2.3), (x, s * 0.45, 1.1), RED, 0, rot=(math.radians(s * 12), 0, 0))
    box((2.7, 0.1, 0.1), (0, 0, 2.2), RED, 0)
    for x in (-0.6, 0.6):
        for k in (-0.2, 0.2):
            cyl(0.01, 1.6, (x + k, 0, 1.4), STEEL, 4)
        box((0.5, 0.2, 0.04), (x, 0, 0.6), BLACK, 0.01)


def slide():
    box((0.6, 0.6, 0.06), (-1.0, 0, 1.5), YELLOW, 0.01)
    legs4(0.6, 0.6, 1.5, BLUE, 0.06)
    box((0.5, 2.4, 0.05), (0.1, 0, 0.8), YELLOW, 0.01, rot=(math.radians(38), 0, R90))
    for i in range(5):
        box((0.5, 0.05, 0.05), (-1.25, 0, 0.3 * i + 0.2), BLUE, 0)


def spring_rider():
    cyl(0.04, 0.4, (0, 0, 0.2), STEEL, 6)
    box((0.6, 0.25, 0.3), (0, 0, 0.55), C("rider_green", 0x60c040, 0.5), 0.08)  # an anxious frog
    sphere(0.17, (0.3, 0, 0.8), C("rider_green", 0x60c040, 0.5), 8)
    for y in (-0.08, 0.08):
        sphere(0.06, (0.36, y, 0.95), WHITE, 6)


def water_fountain():
    cyl(0.15, 0.85, (0, 0, 0.43), GREY, 10)
    cyl(0.25, 0.12, (0, 0, 0.9), STEEL, 12, r2=0.2)
    cyl(0.02, 0.08, (0.08, 0, 0.98), STEEL, 6)


def statue():
    box((1.0, 1.0, 1.0), (0, 0, 0.5), STONE, 0.04)
    box((0.5, 0.3, 0.7), (0, 0, 1.45), C("bronze", 0x8a6a3a, 0.4, 0.6), 0.05)  # the Founder, holding a donut
    sphere(0.22, (0, 0, 2.0), C("bronze", 0x8a6a3a, 0.4, 0.6), 8)
    box((0.1, 0.1, 0.5), (0.3, 0, 1.75), C("bronze", 0x8a6a3a, 0.4, 0.6), 0, rot=(0, math.radians(-30), 0))
    cyl(0.1, 0.04, (0.42, -0.05, 2.0), DONUT, 10, rot=(R90, 0, 0))
    sphere(0.1, (0.1, -0.1, 2.25), WHITE, 6)  # pigeon, permanent resident


def duck_sign():
    cyl(0.04, 1.2, (0, 0, 0.6), WOOD, 6)
    box((0.7, 0.04, 0.45), (0, 0, 1.35), WHITE, 0.01)
    sphere(0.1, (-0.1, -0.03, 1.35), YELLOW, 6)
    box((0.5, 0.05, 0.05), (0, -0.04, 1.35), RED, 0, rot=(0, math.radians(45), 0))  # NO duck arrests


def park_bin():
    cyl(0.28, 0.9, (0, 0, 0.45), GREEN, 12)
    cyl(0.3, 0.06, (0, 0, 0.92), BLACK, 12)


def bollard():
    cyl(0.18, 0.6, (0, 0, 0.3), IRON, 10)
    sphere(0.2, (0, 0, 0.62), IRON, 8)
    cyl(0.08, 0.04, (0.18, 0, 0.45), C("rope", 0xc8a870, 0.9), 8, rot=(0, R90, 0))


def life_ring():
    box((0.1, 0.1, 1.4), (0, 0.05, 0.7), WOOD, 0)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.3, minor_radius=0.08, major_segments=12, minor_segments=6,
                                     location=(0, -0.05, 1.2), rotation=(R90, 0, 0))
    _finish(bpy.context.object, ORANGE, 0)


def dinghy():
    box((2.2, 1.0, 0.4), (0, 0, 0.2), C("dinghy_grey", 0x8a9aa8, 0.6), 0.15)
    box((0.3, 0.95, 0.06), (0, 0, 0.4), WOOD, 0)
    box((0.2, 0.2, 0.4), (-1.15, 0, 0.5), BLACK, 0.03)  # outboard


def bait_cooler():
    box((0.7, 0.45, 0.45), (0, 0, 0.23), WHITE, 0.04)
    box((0.72, 0.47, 0.1), (0, 0, 0.5), BLUE, 0.03)
    box((0.3, 0.02, 0.15), (0, -0.24, 0.3), YELLOW, 0)


def bbq_park():
    cyl(0.05, 0.9, (0, 0, 0.45), IRON, 6)
    box((0.7, 0.5, 0.25), (0, 0, 0.95), BLACK, 0.02)
    box((0.68, 0.48, 0.02), (0, 0, 1.08), IRON, 0)


BATCHES = {
    "2-streets": [hydrant, crosswalk_sign, kids_sign, speed_bump, manhole, storm_drain, bike_rack, utility_box,
                  mailbox_cluster, recycling, sandwich_board, planter, power_pole, sawhorse],
    "3-gas-and-plaza": [fuel_pump, ice_freezer, propane_cage, air_machine, car_wash, lottery_sign, cart_corral,
                        security_pillars, pony_ride, dumpster2],
    "4-homes": [couch, recliner, crt_tv, coffee_table, bed, mattress, crib, kitchen_table, microwave, laundry_pile,
                washer, toilet, bathtub, bookshelf, floor_lamp, gaming_chair, fish_tank, treadmill],
    "5-bar-and-donuts": [bar_stool, pool_table, jukebox, dartboard, neon_sign, keg, booth, donut_case, coffee_urn,
                         donut_tower, register_counter, menu_board],
    "6-vehicles": [tow_truck, ice_cream_truck, food_truck, garbage_truck, motorbike, golf_cart, school_bus, sunk_boat],
    "7-odd-places": [tombstone_a, tombstone_b, tombstone_c, tombstone_d, mausoleum, wheelbarrow, flamingos,
                     kiddie_pool, grill, satellite_dish, lawn_chairs, transformer_box, warning_sign, fence_gate],
    "8-police-gear": [evidence_bag, evidence_markers, traffic_cone2, road_flare, spike_strip2, breathalyzer,
                      clipboard, tape_stand, body_bag, roof_coffee],
    "9-park-and-harbor": [swing_set, slide, spring_rider, water_fountain, statue, duck_sign, park_bin, bollard,
                          life_ring, dinghy, bait_cooler, bbq_park],
}
exec(open(__file__.replace('street-props.py', 'town-infill.py')).read())
for fns in BATCHES.values():
    for f in fns:
        MODELS[f.__name__] = f
import json as _json  # noqa: E402

with open(f"{OUT}/batches.json", "w") as _f:
    _json.dump({"1-main-st": list(MODELS)[:14], **{k: [f.__name__ for f in v] for k, v in BATCHES.items()}}, _f, indent=1)
