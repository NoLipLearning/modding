import * as THREE from 'three';
import type { Batch, Frame } from './batch';
import { signTexture } from './signKit';
import { toon } from './style';
import type { Extras } from './trailerKit';

/** Unlit: under the canopy lamps the toon look turns black rubber white. */
let hoseMat: THREE.MeshBasicMaterial | null = null;

/**
 * What makes a green box a fuel pump: an island, a screen, a nozzle on its hose, and a number on
 * each side, because callers and customers name pumps by number ("pump three"). The box itself is
 * the level's `block` prop (1 x 1.6 x 0.7), which is also what stops people and bullets.
 * `text` is the numbers of its two sides: the one facing world +z first.
 */
export function fuelPump(b: Batch, at: { x: number; z: number }, text: string, ex: Extras): void {
  const [front = '', back = ''] = text.split(' ');
  const flat: Frame = { x: at.x, y: 0, z: at.z, ry: 0 };
  const steel = toon(0x9aa0aa);
  const black = toon(0x1a1b22);
  hoseMat ??= new THREE.MeshBasicMaterial({ color: 0x14151a });
  b.box(toon(0x8d8a84), 1.9, 0.1, 1.1, 0, 0.05, 0, flat);
  b.box(toon(0xe8c21a), 1.94, 0.05, 1.14, 0, 0.03, 0, flat);
  // The topper that carries the numbers, on two posts.
  for (const x of [-0.36, 0.36]) b.box(steel, 0.05, 0.3, 0.05, x, 1.74, 0, flat);
  b.box(black, 0.96, 0.42, 0.16, 0, 2.08, 0, flat);
  for (const [n, ry] of [
    [front, -Math.PI / 2],
    [back, Math.PI / 2],
  ] as const) {
    // Local +x points out of this side.
    const f: Frame = { x: at.x, y: 0, z: at.z, ry };
    b.box(toon(0xe6e8ec), 0.03, 0.62, 0.84, 0.36, 1.18, 0, f);
    b.box(black, 0.03, 0.2, 0.42, 0.375, 1.34, -0.14, f);
    for (let i = 0; i < 3; i++)
      b.box(toon([0x2f9a4a, 0x2a62b8, 0xc4202a][i]!), 0.03, 0.09, 0.1, 0.38, 1.02, -0.3 + i * 0.16, f);
    // The nozzle in its cradle, and the hose looping down and back up.
    b.box(hoseMat, 0.09, 0.26, 0.12, 0.39, 1.06, 0.3, f);
    b.box(steel, 0.05, 0.05, 0.16, 0.44, 1.2, 0.27, f);
    const hose = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.42, 0.96, 0.3),
      new THREE.Vector3(0.5, 0.5, 0.34),
      new THREE.Vector3(0.47, 0.3, 0.46),
      new THREE.Vector3(0.4, 0.62, 0.52),
      new THREE.Vector3(0.3, 1.5, 0.5),
    ]);
    b.add(hoseMat, new THREE.TubeGeometry(hose, 14, 0.022, 6), 0, 0, 0, { frame: f });
    const label = (map: THREE.Texture, w: number, h: number, out: number, y: number, across: number) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
      );
      const s = Math.sin(ry);
      m.position.set(at.x + across * s, y, at.z - out * s);
      m.rotation.y = ry + Math.PI / 2;
      ex.add(m);
    };
    label(signTexture(n, 0xffe070, 2.2), 0.92, 0.42, 0.085, 2.08, 0);
    label(signTexture('$3.89', 0xffb040, 2.1), 0.4, 0.19, 0.392, 1.34, -0.14);
  }
}
