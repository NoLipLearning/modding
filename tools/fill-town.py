"""Puts the models nobody had ever placed around town (Eric's yes, Dec 25: "84 objects get a place").
Re-runnable: takes out what it placed before first. A spot in the way of a road, a walk, a door or somebody's
place in a call is refused, with the reason."""
import glob, json, math, os, struct, sys

# The town, or the level named: `python3 tools/fill-town.py donut-shop`.
LEVEL = next((a for a in sys.argv[1:] if a[0] != '-'), 'neighborhood')
P = f'content/levels/{LEVEL}.json'
MODELS = 'packages/client/public/models/street/'
TAG = 'townprop'
L = json.load(open(P))
W, E, N = -math.pi / 2, math.pi / 2, math.pi
# (model, x, z, rotY, height off the ground)
exec(open('tools/fill-town-spots.py').read())
PLACED = PLACES[LEVEL]
HERE = lambda k: L.get(k) or []
# Flat, or thin enough to walk through or drive over.
SOFT = {'neon_sign', 'dartboard', 'speed_bump', 'laundry_pile', 'flamingos', 'power_pole', 'warning_sign', 'floor_lamp', 'duck_sign', 'sunk_boat'}


def bounds(name):
    b = open(f'{MODELS}{name}.glb', 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    g = json.loads(b[20:20 + n])
    lo, hi = [9e9] * 3, [-9e9] * 3

    def mat(nd):
        if 'matrix' in nd:
            m = nd['matrix']
            return [[m[c * 4 + r] for c in range(4)] for r in range(4)]
        x, y, z, w = nd.get('rotation', [0, 0, 0, 1])
        s, t = nd.get('scale', [1, 1, 1]), nd.get('translation', [0, 0, 0])
        r = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
             [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
             [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
        return [[r[i][j] * s[j] for j in range(3)] + [t[i]] for i in range(3)] + [[0, 0, 0, 1]]

    def walk(i, up):
        nd = g['nodes'][i]
        m = mat(nd)
        m = [[sum(up[r][k] * m[k][c] for k in range(4)) for c in range(4)] for r in range(4)]
        if 'mesh' in nd:
            for p in g['meshes'][nd['mesh']]['primitives']:
                a = g['accessors'][p['attributes']['POSITION']]
                for cx in (a['min'][0], a['max'][0]):
                    for cy in (a['min'][1], a['max'][1]):
                        for cz in (a['min'][2], a['max'][2]):
                            for r in range(3):
                                v = m[r][0] * cx + m[r][1] * cy + m[r][2] * cz + m[r][3]
                                lo[r], hi[r] = min(lo[r], v), max(hi[r], v)
        for c in nd.get('children', []):
            walk(c, m)

    for i in g['scenes'][g.get('scene', 0)]['nodes']:
        walk(i, [[1 if r == c else 0 for c in range(4)] for r in range(4)])
    return lo, hi


def placed(p):
    return p['kind'] == 'prop' and (p.get('params') or {}).get('fill')


L['props'] = [p for p in L['props'] if not placed(p)]
gone = [c for c in L['colliders'] if c.get('tag') == TAG]
def same(s, c):
    return all(abs(s[k] - c['center'][a] - d * c['half'][a]) < 0.01 for k, a, d in (('minX', 'x', -1), ('maxX', 'x', 1), ('minZ', 'z', -1), ('maxZ', 'z', 1)))


L['solids'] = [s for s in L['solids'] if not any(same(s, c) for c in gone)]
L['colliders'] = [c for c in L['colliders'] if c.get('tag') != TAG]


# What the game adds by itself (hedges, signs, parked cars, walls): `AROUND=file.json`, a list of colliders.
AROUND = json.load(open(os.environ['AROUND'])) if os.environ.get('AROUND') else []


def points(o, at=''):
    """Every named spot of a call or a site: somebody stands there."""
    if isinstance(o, dict):
        if isinstance(o.get('x'), (int, float)) and isinstance(o.get('z'), (int, float)):
            yield at, o['x'], o['z']
        for k, v in o.items():
            yield from points(v, f'{at}/{k}')
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from points(v, f'{at}/{i}')


SPOTS = list(points(L.get('sites'), 'site')) + list(points(L.get('points'), 'point')) + list(points(L.get('waits'), 'wait')) + list(points(L.get('doors'), 'door'))
for f in sorted(glob.glob('content/incidents/*.json')):
    inc = json.load(open(f))
    if inc.get('level') == LEVEL:
        SPOTS += points(inc, f.split('/')[-1][:-5])


def seg(px, pz, a, b):
    dx, dz = b['x'] - a['x'], b['z'] - a['z']
    t = max(0, min(1, ((px - a['x']) * dx + (pz - a['z']) * dz) / max(1e-9, dx * dx + dz * dz)))
    return math.hypot(px - a['x'] - dx * t, pz - a['z'] - dz * t)


def ground(x, z):
    """How high the little hills are here, on the safe side (`heightAt` in the shared package)."""
    return max([k['h'] * (1 - math.hypot((x - k['x']) / k['rx'], (z - k['z']) / k['rz'])) for k in HERE('hills')] + [0])


def wrong(x, z, hx, hz, name):
    out = []
    if max(ground(x + hx * i / 4, z + hz * j / 4) for i in range(-4, 5) for j in range(-4, 5)) > 0:
        out.append('on a hill')
    box = lambda cx, cz, bx, bz, r=0.0: abs(cx - x) < bx + hx + r and abs(cz - z) < bz + hz + r
    for c in L['colliders'] + ([] if name in INSIDE else AROUND):
        if c['center']['y'] - c['half']['y'] < 1.6 and box(c['center']['x'], c['center']['z'], c['half']['x'], c['half']['z']):
            out.append(f"in a {c.get('tag')} at {c['center']['x']:.1f},{c['center']['z']:.1f}")
    for b in [] if name in INSIDE else HERE('buildings'):
        a = b['area']
        if box((a['minX'] + a['maxX']) / 2, (a['minZ'] + a['maxZ']) / 2, (a['maxX'] - a['minX']) / 2, (a['maxZ'] - a['minZ']) / 2):
            out.append(f"in {b.get('sign', 'a building')}")
    for s in HERE('surfaces'):
        a = s['area']
        if s['kind'] == 'road' and box((a['minX'] + a['maxX']) / 2, (a['minZ'] + a['maxZ']) / 2, (a['maxX'] - a['minX']) / 2, (a['maxZ'] - a['minZ']) / 2):
            out.append(f"on the road {a}")
    for m in HERE('landmarks'):
        if 'at' in m and box(m['at']['x'], m['at']['z'], 0.35, 0.35):
            out.append(f"on a {m['kind']} at {m['at']['x']},{m['at']['z']}")
    for q in L['props']:
        if q['kind'] not in ('decor', 'house') and box(q['pos']['x'], q['pos']['z'], 0.25, 0.25):
            out.append(f"on a {q['params'].get('model', q['kind']) if 'params' in q else q['kind']}")
    for at, px, pz in SPOTS:
        # Behind a counter somebody has less room round them than out on the street.
        near = 0.45 if name in INSIDE else 0.9
        if box(px, pz, near, near):
            out.append(f'on {at}')
    for lines, room in ((HERE('walks'), 0.6), (HERE('routes'), 1.6)):
        for w in lines:
            for a, b in zip(w['points'], w['points'][1:]):
                n = 5
                near = min(seg(x + hx * i / n, z + hz * j / n, a, b) for i in range(-n, n + 1) for j in range(-n, n + 1))
                if near < room:
                    out.append(f"on the way of {w['id']}")
                    break
    return sorted(set(out))


bad = 0
for spot in PLACED:
    model, x, z, ry = spot[:4]
    y = spot[4] if len(spot) > 4 else 0
    lo, hi = bounds(model)
    s, c = math.sin(ry), math.cos(ry)
    cx, cz = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2
    wx, wz = (hi[0] - lo[0]) / 2, (hi[2] - lo[2]) / 2
    hx, hz = abs(c) * wx + abs(s) * wz, abs(s) * wx + abs(c) * wz
    mx, mz = x + cx * c + cz * s, z - cx * s + cz * c
    solid = model not in SOFT and y < 0.5
    why = wrong(mx, mz, max(0.05, hx - 0.08), max(0.05, hz - 0.08), model) if y < 0.5 else []
    if why:
        bad += 1
        free = [(math.hypot(i, j) * 0.4, x + i * 0.4, z + j * 0.4) for i in range(-25, 26) for j in range(-25, 26)] if '-s' in sys.argv else []
        near = next((f'{a:.1f},{b:.1f}' for _, a, b in sorted(free) if not wrong(a + mx - x, b + mz - z, hx + 0.25, hz + 0.25, model)), '')
        print('NO', near, model, x, z, f'{hx:.2f}x{hz:.2f}', '; '.join(why))
        continue
    L['props'].append({'kind': 'prop', 'pos': {'x': x, 'y': y, 'z': z}, 'rotY': round(ry, 4), 'params': {'model': model, 'fill': 1}})
    if solid:
        h = hi[1] / 2
        L['colliders'].append({'center': {'x': round(mx, 3), 'y': round(h, 3), 'z': round(mz, 3)}, 'half': {'x': round(hx, 3), 'y': round(h, 3), 'z': round(hz, 3)}, 'tag': TAG})
        L['solids'].append({'minX': round(mx - hx, 3), 'maxX': round(mx + hx, 3), 'minZ': round(mz - hz, 3), 'maxZ': round(mz + hz, 3)})
    if '-v' in sys.argv:
        print('ok', model, f'{hx:.2f}x{hz:.2f}x{hi[1]:.2f}')
print('placed', len(PLACED) - bad, 'refused', bad)
if '-n' not in sys.argv:
    json.dump(L, open(P, "w"), indent=1, ensure_ascii=False)
    open(P, 'a').write('\n')
