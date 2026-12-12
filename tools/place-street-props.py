"""Adds Blender street props (kind 'prop') to the neighborhood level along Main St, with colliders for solid ones.
Re-runnable: removes earlier 'prop' entries and their 'streetprop' colliders first."""
import json, math
P = 'content/levels/neighborhood.json'
L = json.load(open(P))
L['props'] = [p for p in L['props'] if p['kind'] != 'prop']
old = [c for c in L['colliders'] if c.get('tag') == 'streetprop']
oldk = {(round(c['center']['x'] - c['half']['x'], 3), round(c['center']['z'] - c['half']['z'], 3)) for c in old}
L['solids'] = [s for s in L['solids'] if (round(s['minX'], 3), round(s['minZ'], 3)) not in oldk]
L['colliders'] = [c for c in L['colliders'] if c.get('tag') != 'streetprop']
# name: (half-x, half-z, height) footprint in model space; None = walk-through (small)
SOLID = {'bench': (0.9, 0.3, 0.5), 'bus_stop': (1.5, 0.65, 1.2), 'vending': (0.5, 0.42, 1.0), 'news_box': (0.27, 0.25, 0.5),
         'porta_potty': (0.58, 0.58, 1.1), 'payphone': (0.45, 0.45, 1.2), 'atm': (0.42, 0.37, 0.8), 'picnic_table': (0.9, 0.9, 0.4),
         'pallets': (0.65, 0.55, 0.25), 'traffic_light': (0.15, 0.15, 2.5), 'stop_sign': None, 'parking_meter': None,
         'barrel': (0.3, 0.3, 0.5), 'shopping_cart': None,
         'hydrant': None, 'crosswalk_sign': None, 'kids_sign': None, 'manhole': None, 'storm_drain': None, 'bike_rack': None,
         'utility_box': (0.45, 0.25, 0.6), 'mailbox_cluster': (0.5, 0.23, 0.8), 'recycling': (0.65, 0.35, 0.5),
         'sandwich_board': None, 'planter': (0.6, 0.3, 0.25), 'sawhorse': (0.8, 0.2, 0.5), 'lottery_sign': None,
         'traffic_cone2': None, 'roof_coffee': None, 'evidence_markers': None}
# (model, x, z, rotY)  east side faces west (-pi/2), west side faces east (+pi/2)
E, W = -math.pi / 2, math.pi / 2
SPOTS = [
    ('traffic_light', 7.2, -6.4, E), ('traffic_light', -7.2, 6.4, W),
    ('stop_sign', 7.2, 53.5, E), ('stop_sign', -7.2, 67.5, W), ('stop_sign', 7.2, -86.5, E), ('stop_sign', -7.2, -73.5, W),
    ('bus_stop', 8.1, 18, E), ('bench', -8.4, 22, W), ('news_box', 8.4, 12.5, E), ('news_box', -8.4, -15, W),
    ('parking_meter', 6.6, -20, E), ('parking_meter', 6.6, -24, E), ('parking_meter', 6.6, -40, E), ('parking_meter', -6.6, 40, W), ('parking_meter', -6.6, 44, W),
    ('payphone', -8.6, -22, W), ('vending', 8.6, -46, E), ('atm', 8.6, -36, E), ('bench', -8.4, -42, W),
    ('barrel', 6.8, 72, E), ('barrel', 6.8, 74, E), ('barrel', 6.8, 76, E),
    ('porta_potty', 9.2, 80, E), ('sawhorse', 6.8, 78.5, E), ('traffic_cone2', 6.6, 70, E), ('traffic_cone2', 6.6, 69, E),
    ('hydrant', 7.0, 26, E), ('hydrant', -7.0, -34, W), ('hydrant', -7.0, 80, W), ('crosswalk_sign', -7.2, -7.5, W),
    ('kids_sign', 7.2, 46, E), ('manhole', 2.5, 30, 0), ('manhole', -2.5, -60, 0), ('storm_drain', 6.2, 10, E), ('storm_drain', -6.2, -26, W),
    ('bike_rack', 8.4, 30, E), ('utility_box', -8.6, 30, W), ('mailbox_cluster', -8.6, 52, W), ('recycling', 8.6, 52, E),
    ('sandwich_board', 8.2, -30, E), ('planter', -8.6, -48, W), ('planter', 8.6, -52, E), ('lottery_sign', 8.6, -42, E), ('pallets', 9.0, 84, E), ('shopping_cart', -7.4, -30.5, 0.6), ('picnic_table', -10.5, 46, 0),
]
def clash(x, z, r):
    for c in L['colliders']:
        if abs(c['center']['x'] - x) < c['half']['x'] + r and abs(c['center']['z'] - z) < c['half']['z'] + r:
            return c
    for d in L.get('doors', []):
        if math.hypot(d['pos']['x'] - x, d['pos']['z'] - z) < 2.5: return d
    return None
for m, x, z, ry in SPOTS:
    s = SOLID[m]
    hit = clash(x, z, 0.4)
    if hit: print('SKIP', m, x, z, 'clashes', hit.get('tag', hit)); continue
    L['props'].append({'kind': 'prop', 'pos': {'x': x, 'y': 0, 'z': z}, 'rotY': round(ry, 4), 'params': {'model': m}})
    if s:
        hx, hz, h = s
        if abs(math.sin(ry)) > 0.7: hx, hz = hz, hx
        L['colliders'].append({'center': {'x': x, 'y': h, 'z': z}, 'half': {'x': hx, 'y': h, 'z': hz}, 'tag': 'streetprop'})
        L['solids'].append({'minX': round(x - hx, 3), 'maxX': round(x + hx, 3), 'minZ': round(z - hz, 3), 'maxZ': round(z + hz, 3)})
json.dump(L, open(P, 'w'), indent=1)
open(P, 'a').write('\n')
print('placed', sum(p['kind'] == 'prop' for p in L['props']))
