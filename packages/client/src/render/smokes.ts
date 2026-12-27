import * as THREE from 'three';
import { toon } from './style';

/** A lit cigarette, a size up so it reads next to these mitts: filter at the origin, the ember out along +z. */
export function cigarette(): THREE.Group {
  const g = new THREE.Group();
  for (const [hex, r, long, at] of [
    [0xd9a05a, 0.0105, 0.035, 0],
    [0xf4f1e8, 0.01, 0.085, 0.06],
    [0xff6a1a, 0.0108, 0.014, 0.109],
  ] as const) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, long, 7), toon(hex));
    m.rotation.x = Math.PI / 2;
    m.position.z = at;
    g.add(m);
  }
  return g;
}
