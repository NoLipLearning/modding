import * as THREE from 'three';
import { jetAt, type Frame } from '@ci/sim';
import { elsewhere } from './elsewhere';
import { firePass, fireHost } from './firePass';
import { HOT, lump } from './flames';
import { buildHold } from './carryKit';
import { toon } from './style';
import { groundY } from './terrain';

/**
 * Burning tyres, embers and hats, foam, the picnic blanket and the gun on the roof (`fireWays.ts` in the
 * rules says where). Burning ground is drawn with the lines of fire (`fireTrail.ts`).
 */
const FOAM = 700;
const EMBER = 160;
const N = 14;
const rnd = (i: number, k: number) => {
  const v = Math.sin(i * 91.7 + k * 233.1) * 43758.5453;
  return v - Math.floor(v);
};

export function createWaysView(scene: THREE.Object3D) {
  const foam = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 2),
    toon(0xf6f8fb, { smooth: true, emissive: 0x3c4046 }),
    FOAM,
  );
  const flame = new THREE.InstancedMesh(
    lump(),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    EMBER,
  );
  flame.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(EMBER * 3).fill(1), 3);
  const cs = elsewhere.licks?.();
  if (cs) scene.add(cs.mesh);
  const foamAt = new Float64Array(4096);
  const tyres = Array.from({ length: 8 }, () => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(
      new THREE.TorusGeometry(0.27, 0.115, 10, 20).rotateY(Math.PI / 2),
      toon(0x1d1c1e),
    );
    m.castShadow = true;
    g.add(m);
    scene.add(g);
    return g;
  });
  for (const m of [foam, flame]) {
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
  }
  foam.castShadow = foam.receiveShadow = true;
  // The blanket: a cloth of N by N squares, silver on top.
  const cloth = new THREE.PlaneGeometry(1, 1, N, N);
  const c2 = document.createElement('canvas');
  c2.width = c2.height = 256;
  const g2 = c2.getContext('2d')!;
  g2.fillStyle = '#f4ece0';
  g2.fillRect(0, 0, 256, 256);
  g2.fillStyle = 'rgba(205,40,35,0.55)';
  for (let k = 0; k < 256; k += 64) {
    g2.fillRect(k, 0, 32, 256);
    g2.fillRect(0, k, 256, 32);
  }
  const check = new THREE.CanvasTexture(c2);
  check.colorSpace = THREE.SRGBColorSpace;
  const sheet = new THREE.Mesh(cloth, toon(0xffffff, { side: THREE.DoubleSide, map: check }));
  sheet.castShadow = true;
  sheet.frustumCulled = false;
  sheet.visible = false;
  const gun = buildHold('fireNozzle')!;
  gun.scale.setScalar(3);
  gun.rotation.order = 'YXZ';
  gun.visible = false;
  scene.add(sheet, gun);
  const all = [foam, flame, sheet, gun, ...tyres];
  const mat = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const e = new THREE.Euler();
  const tint = new THREE.Color();

  /** The heaps and what is on its way to them, in C# in the Unity version (FireHost.cs), straight into the matrices. */
  const foamed = (w: NonNullable<Frame['fireWays']>, f: Frame, t: number): number => {
    let n = 2;
    const put = (...v: number[]) => {
      if (n + v.length <= foamAt.length) for (const x of v) foamAt[n++] = x;
    };
    for (let i = 0; i < w.foam.length; i += 3) put(w.foam[i]!, w.foam[i + 1]!, w.foam[i + 2]!, groundY(w.foam[i]!, w.foam[i + 1]!)); // prettier-ignore
    foamAt[0] = t;
    foamAt[1] = (n - 2) / 4;
    if (w.foamy)
      for (const j of f.fireCrew?.jets ?? [])
        if (j.man < 6) put(j.x, j.y, j.z, j.vx, j.vy, j.vz, j.t, groundY(j.x, j.z));
    return fireHost!.Foam(foamAt, n, foam.instanceMatrix.array as Float32Array);
  };

  return {
    /** `eye`: whose own hat is not drawn, a hand's breadth over the lens. */
    draw(f: Frame, eye: { x: number; z: number }) {
      const w = f.fireWays;
      cs?.start(f.t);
      if (!w) {
        for (const o of all) o.visible = false;
        return;
      }
      foam.visible = flame.visible = true;
      const t = f.t;
      let n = 0;
      const ball = (x: number, y: number, z: number, r: number, flat = 1) => {
        if (n < FOAM)
          foam.setMatrixAt(n++, mat.compose(at.set(x, y, z), q.identity(), s.set(r, r * flat, r)));
      };
      if (fireHost) n = foamed(w, f, t);
      else
        for (let i = 0; i < w.foam.length; i += 3) {
          const [x, z, r] = [w.foam[i]!, w.foam[i + 1]!, w.foam[i + 2]!];
          const y = groundY(x, z);
          const wob = 1 + 0.03 * Math.sin(t * 2 + i);
          ball(x, y + r * 0.12, z, r * 0.75 * wob, 0.8);
          for (let k = 0; k < 4; k++) {
            const a = k * 1.57 + rnd(i, 9) * 6;
            ball(
              x + Math.cos(a) * r * 0.42,
              y + r * (0.15 + 0.3 * rnd(i, k)),
              z + Math.sin(a) * r * 0.42,
              r * (0.34 + 0.2 * rnd(i, k + 5)) * wob,
            );
          }
        }
      if (w.foamy && !fireHost)
        for (const j of f.fireCrew?.jets ?? [])
          if (j.man < 6)
            for (let k = 0; k < 26; k++) {
              const u = (((k + t * 26) / 26) % 1) * j.t;
              const p = jetAt(j, u);
              const r = 0.07 + (u / j.t) * 0.2 * (0.6 + 0.6 * rnd(k, 1));
              p.y += groundY(j.x, j.z);
              ball(p.x + (rnd(k, 2) - 0.5) * r, p.y + (rnd(k, 3) - 0.5) * r, p.z + (rnd(k, 4) - 0.5) * r, r);
            }
      foam.count = n;
      foam.instanceMatrix.needsUpdate = true;

      n = 0;
      const lick = (x: number, y: number, z: number, big: number, i: number, tall = 1) => {
        if (cs) return cs.lick(x, y, z, big, i, tall);
        for (let k = 0; k < 5 && n < EMBER; k++) {
          const u = (t * 1.9 + rnd(i * 5 + k, 1)) % 1;
          const r = big * (0.55 + 0.4 * rnd(i * 5 + k, 2)) * (1 - u) ** 0.7;
          at.set(
            x + (rnd(i * 5 + k, 3) - 0.5) * big * 0.5,
            y + u * big * tall,
            z + (rnd(i * 5 + k, 4) - 0.5) * big * 0.5,
          );
          mat.compose(at, q.setFromEuler(e.set(0, k, 0)), s.set(r, r * (1 + u), r));
          flame.setMatrixAt(n, mat);
          const c = Math.min(HOT.length - 1.001, 0.8 + u * 4);
          flame.setColorAt(n++, tint.copy(HOT[Math.floor(c)]!));
        }
      };
      w.embers.forEach((x) => lick(x.x, x.y + groundY(x.x, x.z), x.z, 0.5, x.n % 97));
      w.hats.forEach((h, i) => {
        if (Math.hypot(h.x - eye.x, h.z - eye.z) > 0.5)
          lick(h.x, 1.45 + groundY(h.x, h.z), h.z, 0.85, 100 + i);
      });
      const roll = firePass?.data;
      if (roll && w.tyres.length) {
        roll[0] = w.tyres.length;
        roll[1] = t;
        w.tyres.forEach((o, i) => ((roll[2 + i * 2] = o.roll), (roll[3 + i * 2] = o.speed)));
        firePass!.run(5, 2 + w.tyres.length * 2, 2 + w.tyres.length * 2);
      }
      tyres.forEach((g, i) => {
        const o = w.tyres[i];
        g.visible = !!o;
        if (!o) return;
        const y = groundY(o.x, o.z);
        g.position.set(
          o.x,
          y +
            (roll
              ? roll[2 + i * 2]!
              : 0.385 + Math.abs(Math.sin(o.roll * 0.7)) * 0.1 * Math.min(1, o.speed / 3)),
          o.z,
        );
        g.rotation.order = 'YXZ';
        g.rotation.set(
          0,
          o.yaw,
          roll ? roll[3 + i * 2]! : Math.sin(t * 5) * 0.12 + Math.max(0, 1 - o.speed) * 1.3,
        );
        g.children[0]!.rotation.x = o.roll;
        lick(o.x, y + 0.5, o.z, 0.75, 40 + i, 1.3);
        lick(o.x - Math.sin(o.yaw) * 0.35, y + 0.35, o.z - Math.cos(o.yaw) * 0.35, 0.6, 50 + i);
      });
      flame.count = n;
      flame.instanceMatrix.needsUpdate = flame.instanceColor!.needsUpdate = true;

      const b = w.sheet;
      sheet.visible = !!b;
      if (b) {
        const p = cloth.attributes.position!;
        const under = f.fires?.find((x) => x.out === undefined && Math.hypot(x.x - b.x, x.z - b.z) < 1.2);
        if (firePass) {
          const a = firePass.data;
          a.set([t, b.x, b.y, b.z, b.yaw, b.open, b.down, b.phase === 'up' ? 1 : 0, under ? 1 : 0]);
          firePass.run(3, 9, p.count * 3);
          for (let i = 0; i < a.length && i < p.count * 3; i += 3) a[i + 1]! += groundY(a[i]!, a[i + 2]!);
          p.array.set(a.subarray(0, p.count * 3));
          firePass.run(4, p.count * 3, p.count * 3);
          cloth.attributes.normal!.array.set(a.subarray(0, p.count * 3));
          p.needsUpdate = cloth.attributes.normal!.needsUpdate = true;
        } else {
          const [sn, cs] = [Math.sin(b.yaw), Math.cos(b.yaw)];
          const wide = 2.1 * (0.32 + 0.68 * b.open);
          for (let i = 0; i < p.count; i++) {
            const u = ((i % (N + 1)) / N) * 2 - 1;
            const v = (Math.floor(i / (N + 1)) / N) * 2 - 1;
            const mid = (1 - u * u) * (1 - v * v);
            const held =
              b.y -
              0.5 * mid +
              Math.sin(t * 7 + u * 4 + v * 3) * 0.06 * (1 - b.down) +
              (b.phase === 'up' ? mid * 0.9 : 0);
            const lump = under ? 0.55 : 0.12;
            const lain =
              0.04 +
              mid * mid * lump * (1 + 0.35 * Math.sin(t * 13 + u * 5) * Math.cos(t * 9 + v * 6)) +
              0.03 * Math.sin(u * 13 + v * 7);
            const y = held + (Math.max(0.03, lain) - held) * b.down;
            const [x, z] = [u * wide * (1 - 0.05 * mid), v * wide];
            const [px, pz] = [b.x + x * cs + z * sn, b.z - x * sn + z * cs];
            p.setXYZ(i, px, y + groundY(px, pz), pz);
          }
          p.needsUpdate = true;
          cloth.computeVertexNormals();
        }
      }
      const j = f.fireCrew?.jets.find((x) => x.man === 21);
      gun.visible = !!j;
      if (j) {
        gun.position.set(j.x, j.y + groundY(j.x, j.z), j.z);
        gun.rotation.set(-Math.atan2(j.vy, Math.hypot(j.vx, j.vz)), Math.atan2(j.vx, j.vz), 0);
        gun.translateZ(-0.7);
      }
    },
  };
}
