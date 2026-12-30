import { viewPass } from './viewPass';
const ground = viewPass('ground', 4801);
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ownLit } from './bodyLight';
import { rng } from './sculpt/sdf';
import { toonUnique } from './style';

/**
 * What is left where a limb was: a ragged knob of meat with the bone sticking out of it. The same on
 * the person and on the end of the limb lying in the road. One unit across, pointing down (-y).
 */
let shape: THREE.BufferGeometry | null = null;
let mat: THREE.Material | null = null;

function build(): THREE.BufferGeometry {
  const r = rng(77);
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, hex: number) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    const c = new THREE.Color(hex);
    const count = n.getAttribute('position').count;
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(col, i * 3);
    n.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(n);
  };
  const meat = [0x8c0f12, 0xb01a1c, 0x6e0a0d, 0xc22a26];
  add(new THREE.DodecahedronGeometry(0.46, 1).scale(1, 0.5, 1), meat[0]!);
  for (let i = 0; i < 9; i++) {
    if (ground) {
      ground.data.set([i, r(), r(), r(), r(), r()]);
      const d = ground.run(6, 6, 6);
      add(
        new THREE.DodecahedronGeometry(d[0]!)
          .scale(1, d[1]!, 1)
          .rotateY(d[2]!)
          .translate(d[3]!, d[4]!, d[5]!),
        meat[i % 4]!,
      );
      continue;
    }
    const a = (i / 9) * Math.PI * 2 + r() * 0.4;
    const s = 0.12 + r() * 0.1;
    add(
      new THREE.DodecahedronGeometry(s)
        .scale(1, 1.1 + r() * 1.1, 1)
        .rotateY(r() * 6)
        .translate(Math.cos(a) * 0.36, -0.06 - r() * 0.14, Math.sin(a) * 0.36),
      meat[i % 4]!,
    );
  }
  // The bone: snapped off, a little crooked, dark in the middle.
  add(new THREE.CylinderGeometry(0.13, 0.15, 0.62, 7).rotateZ(0.12).translate(0.02, -0.3, 0), 0xe9e2d2);
  add(new THREE.ConeGeometry(0.075, 0.2, 5).rotateX(Math.PI).translate(0.12, -0.68, 0.03), 0xe9e2d2);
  add(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 6).rotateZ(0.12).translate(0.055, -0.615, 0), 0x5a0a0c);
  return mergeGeometries(parts, false)!;
}

/** Shared shape and material: take it off with `removeFromParent`, never dispose of it. */
export function stumpMesh(width: number): THREE.Mesh {
  shape ??= build();
  mat ??= ownLit(toonUnique({ vertexColors: true, raw: true }));
  const m = new THREE.Mesh(shape, mat);
  m.scale.setScalar(width);
  m.castShadow = true;
  m.name = 'stump';
  return m;
}
