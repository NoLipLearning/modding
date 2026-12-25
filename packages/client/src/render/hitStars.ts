import * as THREE from 'three';

/** How long a star is up (seconds), how many can be up at once, and its size when it bursts (metres). */
const LASTS = 0.16;
const POOL = 4;
const SIZE = 0.085;

/** A comic burst: ten points, every other one short. */
function burst(): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 20; i++) {
    const r = i % 2 ? 0.38 : 0.8 + (i % 3) * 0.12;
    const a = (i / 20) * Math.PI * 2;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s);
}

/** The star that shows where a fist landed: up for a sixth of a second, facing whoever is looking. */
export function createHitStars(scene: THREE.Object3D): {
  add(t: number, at: THREE.Vector3): void;
  /** `t`: call seconds, so it plays the same in the video, forwards or after a jump. */
  update(t: number, eye: THREE.Camera): void;
  /** How many are showing (for tests). */
  up(): number;
} {
  const geo = burst();
  const stars = Array.from({ length: POOL }, () => {
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color: 0xfff3c0,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    m.visible = false;
    m.name = 'hitStar';
    scene.add(m);
    return { m, t: -Infinity };
  });
  let next = 0;
  return {
    add(t, at) {
      const s = stars[next++ % POOL]!;
      s.t = t;
      s.m.position.copy(at);
      s.m.rotation.z = 0;
    },
    update(t, eye) {
      for (const s of stars) {
        const k = (t - s.t) / LASTS;
        s.m.visible = k >= 0 && k < 1;
        if (!s.m.visible) continue;
        s.m.quaternion.copy(eye.quaternion);
        s.m.scale.setScalar(SIZE * (0.45 + 0.55 * Math.sqrt(k)));
        s.m.material.opacity = 1 - k * k;
      }
    },
    up: () => stars.filter((s) => s.m.visible).length,
  };
}
