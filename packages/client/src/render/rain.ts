import * as THREE from 'three';
import { elsewhere } from './elsewhere';

/**
 * Rain Night's falling streaks: a box of short lines that follows the camera and wraps around it,
 * animated on the CPU just before each draw (no new shader program). Pure decoration: it reads no
 * game state, so it changes nothing in the sim or the replay.
 */

const DROPS = 900;
/** The box of rain around the camera (m): half-width, height. */
const HALF = 9;
const HEIGHT = 10;
/** Fall speed (m/s), streak length (m) and a little wind drift (m/s). */
const FALL = 13;
const STREAK = 0.45;
const WIND = 1.6;

export function createRain(scene: THREE.Scene): THREE.Object3D {
  const other = elsewhere.rain?.();
  if (other) {
    other.visible = false;
    scene.add(other);
    return other;
  }
  const base = new Float32Array(DROPS * 3);
  let r = 0x2f6e2b1;
  const rnd = () => (r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296;
  for (let i = 0; i < DROPS; i++) base.set([rnd() * 2 * HALF, rnd() * HEIGHT, rnd() * 2 * HALF], i * 3);
  const pos = new Float32Array(DROPS * 6);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // Drawn wherever the camera is, so never culled by a stale bounding sphere.
  geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const mat = new THREE.LineBasicMaterial({ color: 0x9fb4cc, transparent: true, opacity: 0.35, fog: false });
  const rain = new THREE.LineSegments(geom, mat);
  rain.frustumCulled = false;
  rain.visible = false;
  rain.renderOrder = 2;
  const wrap = (v: number, n: number) => ((v % n) + n) % n;
  rain.onBeforeRender = (_r, _s, camera) => {
    const t = performance.now() / 1000;
    const c = camera.getWorldPosition(new THREE.Vector3());
    const fall = t * FALL;
    const drift = t * WIND;
    for (let i = 0; i < DROPS; i++) {
      // Each drop keeps its spot in a box that tiles the world, so walking through the rain looks right.
      const x = c.x - HALF + wrap(base[i * 3]! - c.x + drift, 2 * HALF);
      const z = c.z - HALF + wrap(base[i * 3 + 2]! - c.z, 2 * HALF);
      const y = c.y - HEIGHT / 2 + wrap(base[i * 3 + 1]! - fall, HEIGHT);
      pos.set([x, y, z, x - STREAK * (WIND / FALL), y + STREAK, z], i * 6);
    }
    geom.attributes.position!.needsUpdate = true;
  };
  scene.add(rain);
  return rain;
}
