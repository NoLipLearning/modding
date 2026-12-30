import { dronePass as native } from './netCloth';
import * as THREE from 'three';
import { carPoint, WEAR_BAD, WEAR_SMOKE, type Frame, type Vehicle } from '@ci/sim';
import { PartKit } from './partKit';
import { createPuffs } from './smokePuffs';
import { toonUnique } from './style';

/**
 * Fleet services' drone, the crate of ammo it brings, the sparks while it welds, and the smoke from
 * the hood of a cruiser that needs it. It is all in the frame (`fleet`, and `wear` on each car), so
 * co-op players and the incident video see the same thing. No lights here: one joining the scene would
 * make every material rebuild its shader.
 */
const MAX_DRONES = 2;
const SPARKS = 26;
const WHITE = 0xe9ebee;
const DARK = 0x1c2028;
const ORANGE = 0xf08a1c;
const ARM = 0.52;
/** Drops of a second: how often a worn hood lets out a puff. */
const PUFF_EVERY = 0.16;

function crateModel(): THREE.Group {
  const k = new PartKit();
  k.box(0x2e3a1a, [0.62, 0.34, 0.42], [0, 0.19, 0]);
  for (const x of [-0.24, 0.24]) k.box(0x1a2010, [0.06, 0.37, 0.45], [x, 0.19, 0]);
  k.box(0x3a4822, [0.66, 0.06, 0.46], [0, 0.39, 0]);
  for (const x of [-0.34, 0.34]) k.box(0x1a2010, [0.04, 0.05, 0.2], [x, 0.26, 0]);
  const g = k.bake('ammoCrate');
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#e8c63a';
  x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#1b1d18';
  x.textAlign = 'center';
  x.font = '900 82px "Barlow Condensed",Impact,sans-serif';
  x.fillText('AMMO', 128, 78);
  x.font = '700 21px "Barlow Condensed",Impact,sans-serif';
  x.fillText('PLEASE RETURN CRATE', 128, 110);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = toonUnique({ map, raw: true });
  for (const side of [1, -1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.205), mat);
    m.position.set(0, 0.2, 0.232 * side);
    if (side < 0) m.rotation.y = Math.PI;
    g.add(m);
  }
  return g;
}

type Drone = {
  root: THREE.Group;
  rotors: THREE.Object3D[];
  cargo: THREE.Group;
  arm: THREE.Object3D;
  red: THREE.MeshToonMaterial;
  blue: THREE.MeshToonMaterial;
  last?: { x: number; z: number; t: number };
  tilt: number;
};

function droneModel(crate: THREE.Group): Drone {
  const k = new PartKit();
  // A fat little body with a police stripe, four arms, landing legs and one big round eye.
  k.box(WHITE, [0.46, 0.2, 0.62], [0, 0, 0]);
  k.box(DARK, [0.48, 0.07, 0.64], [0, -0.03, 0]);
  k.box(ORANGE, [0.3, 0.05, 0.4], [0, 0.12, 0]);
  k.tube(DARK, [0.12, 0.12, 0.1], [0, -0.02, 0.34], [Math.PI / 2, 0, 0], 14);
  k.tube(0x8fd4ff, [0.075, 0.075, 0.03], [0, -0.02, 0.4], [Math.PI / 2, 0, 0], 14);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      k.box(DARK, [0.5, 0.06, 0.08], [sx * 0.36, 0.05, sz * 0.36], [0, -sx * sz * (Math.PI / 4), 0]);
      k.tube(ORANGE, [0.07, 0.085, 0.14], [sx * ARM, 0.1, sz * ARM]);
    }
  for (const sx of [-1, 1]) {
    k.box(DARK, [0.03, 0.2, 0.03], [sx * 0.2, -0.18, 0.18]);
    k.box(DARK, [0.03, 0.2, 0.03], [sx * 0.2, -0.18, -0.18]);
    k.box(DARK, [0.04, 0.03, 0.56], [sx * 0.2, -0.28, 0]);
  }
  const root = k.bake('fleetDrone');
  const rotors: THREE.Object3D[] = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const r = new PartKit()
        .box(DARK, [0.56, 0.015, 0.07], [0, 0, 0])
        .box(DARK, [0.07, 0.015, 0.56], [0, 0, 0])
        .bake('rotor');
      r.position.set(sx * ARM, 0.19, sz * ARM);
      root.add(r);
      rotors.push(r);
    }
  const lamp = (x: number, hex: number) => {
    const mat = toonUnique({ color: hex, emissive: hex, emissiveIntensity: 1 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.1), mat);
    m.position.set(x, 0.18, 0);
    root.add(m);
    return mat;
  };
  const red = lamp(-0.08, 0xff2014);
  const blue = lamp(0.08, 0x2a50ff);
  const cargo = crate.clone();
  cargo.position.y = -0.72;
  root.add(cargo);
  // The welder: an arm down to the hood with a hot tip.
  const arm = new PartKit()
    .box(ORANGE, [0.07, 0.42, 0.07], [0, -0.3, 0.12], [0.35, 0, 0])
    .box(DARK, [0.05, 0.36, 0.05], [0, -0.64, 0.12], [-0.3, 0, 0])
    .bake('welder');
  root.add(arm);
  root.visible = false;
  return { root, rotors, cargo, arm, red, blue, tilt: 0 };
}

export function createFleetView(scene: THREE.Object3D) {
  const crate = crateModel();
  const drones = Array.from({ length: MAX_DRONES }, () => droneModel(crate));
  crate.visible = false;
  const smoke = createPuffs(90);
  const sparkMat = toonUnique({ color: 0xffd27a, emissive: 0xffb43a, emissiveIntensity: 3 });
  const sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 0.09), sparkMat, SPARKS);
  sparks.frustumCulled = false;
  sparks.visible = false;
  scene.add(crate, smoke.mesh, sparks, ...drones.map((d) => d.root));
  let last = -1;
  let puffAt = 0;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const s = new THREE.Vector3();
  const FWD = new THREE.Vector3(0, 0, 1);
  /** A steady number for spark `i` on its `n`th go, so a replay looks the same. */
  const r01 = (i: number, n: number) => {
    const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };

  function weld(at: { x: number; y: number; z: number }, t: number): void {
    for (let i = 0; i < SPARKS; i++) {
      const life = 0.35 + (i % 5) * 0.06;
      const n = Math.floor(t / life + i * 0.37);
      const age = ((t / life + i * 0.37) % 1) * life;
      const a = r01(i, n) * Math.PI * 2;
      const out = 0.7 + r01(i + 40, n) * 1.9;
      const up = 1.4 + r01(i + 80, n) * 1.8;
      dir.set(Math.sin(a) * out, up - 9 * age, Math.cos(a) * out);
      p.set(at.x + dir.x * age, at.y + up * age - 4.5 * age * age, at.z + dir.z * age);
      q.setFromUnitVectors(FWD, dir.normalize());
      // The torch cuts in and out.
      const on = Math.sin(t * 5.3) > -0.75 ? 1 - age / life : 0;
      m4.compose(p, q, s.set(on, on, on * 1.6));
      sparks.setMatrixAt(i, m4);
    }
    sparks.instanceMatrix.needsUpdate = true;
  }

  return {
    /** Draws the frame. `eye`: where it is seen from, so smoke does not swallow the camera. */
    apply(f: Pick<Frame, 'fleet' | 'cars' | 't'>, eye?: { x: number; y: number; z: number }): void {
      let dt = f.t - last;
      // Another world, or a replay that jumped.
      if (dt < 0 || dt > 1) {
        smoke.clear();
        puffAt = f.t;
        dt = 0;
        for (const d of drones) delete d.last;
      }
      last = f.t;
      const list = f.fleet?.drones ?? [];
      sparks.visible = false;
      drones.forEach((d, i) => {
        const n = list[i];
        d.root.visible = !!n;
        if (!n) {
          delete d.last;
          return;
        }
        // It noses down into its own speed, and never quite holds still.
        const was = d.last;
        if (native) {
          const b = native.data;
          b[0] = f.t;
          b[1] = i;
          b[2] = n.pos.x;
          b[3] = n.pos.z;
          b[4] = was?.x ?? 0;
          b[5] = was?.z ?? 0;
          b[6] = was?.t ?? f.t;
          b[7] = d.tilt;
          b[8] = n.fixing ?? 0;
          b[9] = n.yaw;
          native.run(1, 10, 6);
          d.tilt = b[0];
          d.root.position.set(n.pos.x + b[4], n.pos.y + b[1], n.pos.z + b[5]);
          d.root.rotation.set(b[0], n.yaw, b[2], 'YXZ');
          d.rotors.forEach((r, k) => (r.rotation.y = b[3]! * (k % 2 ? 1 : -1) + k));
        } else {
          const speed = was && f.t > was.t ? Math.hypot(n.pos.x - was.x, n.pos.z - was.z) / (f.t - was.t) : 0;

          d.tilt += (Math.min(0.42, speed * 0.022) - d.tilt) * Math.min(1, dt * 6);
          d.root.position.set(n.pos.x, n.pos.y + Math.sin(f.t * 3.1 + i) * 0.03, n.pos.z);
          d.root.rotation.set(d.tilt, n.yaw, Math.sin(f.t * 2.3 + i) * 0.04, 'YXZ');
          d.rotors.forEach((r, k) => (r.rotation.y = f.t * (k % 2 ? 41 : -41) + k));
        }
        if (!was || f.t > was.t) d.last = { x: n.pos.x, z: n.pos.z, t: f.t };
        d.cargo.visible = !!n.crate;
        d.arm.visible = n.kind === 'repair';
        const flash = (f.t * 2.4) % 1 < 0.5;
        d.red.emissiveIntensity = flash ? 5 : 0.2;
        d.blue.emissiveIntensity = flash ? 0.2 : 6;
        if (n.fixing !== undefined) {
          sparks.visible = true;
          // It works its way across the hood.
          if (!native) {
            const x = Math.sin(n.fixing * 1.3) * 0.35;
            d.root.position.x += Math.cos(n.yaw) * x;
            d.root.position.z -= Math.sin(n.yaw) * x;
          }
          weld({ x: d.root.position.x, y: n.pos.y - 0.72, z: d.root.position.z }, f.t);
        }
      });
      const c = f.fleet?.crate;
      crate.visible = !!c;
      if (c) {
        // Dropped the last bit: it lands with a squash.
        const k = Math.min(1, c.age / 0.28);
        crate.position.set(c.pos.x, c.pos.y, c.pos.z);
        crate.rotation.y = c.yaw;
        if (native) {
          const b = native.data;
          b[0] = c.age;
          native.run(2, 1, 1);
          crate.scale.set(1, b[0], 1);
        } else crate.scale.set(1, k < 1 ? 1 - Math.sin(k * Math.PI) * 0.18 : 1, 1);
      }
      if (f.t - puffAt >= PUFF_EVERY) {
        puffAt = f.t;
        f.cars?.forEach((car, i) => {
          const w = car.wear ?? 0;
          if (w < WEAR_SMOKE) return;
          const bad = w >= WEAR_BAD;
          const n = Math.floor(f.t / PUFF_EVERY) + i;
          // Being fixed: it dies down, and the drone at work can be seen.
          const fixing = list.some(
            (d) => d.fixing !== undefined && Math.hypot(d.pos.x - car.pos.x, d.pos.z - car.pos.z) < 3,
          );
          if ((!bad || fixing) && n % (fixing ? 5 : 3)) return;
          const at = carPoint(car as unknown as Vehicle, { x: (r01(i, n) - 0.5) * 0.9, z: 1.95 });
          smoke.add(at.x, 0.95, at.z, {
            up: 0.9 + r01(i + 9, n) * 0.5,
            vx: Math.sin(car.yaw) * car.speed * 0.45,
            vz: Math.cos(car.yaw) * car.speed * 0.45,
            r: bad ? 0.13 : 0.08,
            grow: bad ? 0.42 : 0.3,
            life: bad ? 2.4 : 1.8,
            color: bad ? 0x3a3836 : 0xb4b6b8,
          });
        });
      }
      smoke.update(dt, eye);
    },
    /** For tests: what is on show. */
    count: () => ({ drones: drones.filter((d) => d.root.visible).length, smoke: smoke.count() }),
  };
}
