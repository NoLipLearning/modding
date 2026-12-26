// PREVIEW ONLY: Eric's picks for medics, fire crew and the K9.
import { medicPose, ON_COT } from '../../../../sim/src/emsPose';
import { crewPose } from '../../../../sim/src/fireCrewPose';
import { buildGurney } from '../../render/ambulance';
import { createDogView, loadDog } from '../../render/dogView';
import { buildFireEngine } from '../../render/fireEngine';
import { CREW_LOOKS } from '../../render/fireCrewKit';
import { fire } from '../../render/fireKit';
import { createDrops } from '../../render/water/waterDrops';
import {
  Actor,
  CAST,
  COP,
  NEW,
  P,
  POSES,
  THREE,
  applyImpulse,
  carIn,
  cartwheel,
  expr,
  heightAt,
  look,
  openSet,
  pose,
  run,
  tag,
  type Set,
} from './kit';
import { tryUp } from './falls';
import { give } from './fights';
import type { HumanColors } from '../../render/humanView';

const MEDIC: HumanColors[] = [
  { skin: 0xc59374, top: 0x26375a, bottom: 0x1b1f27, hair: 0x2a2018, gloves: true },
  { skin: 0x7a5038, top: 0x26375a, bottom: 0x1b1f27, hair: 0x0f0c0a, gloves: true },
];
const medic = (s: Set, i: number, x: number, z: number, yaw = 0) => {
  const a = new Actor(s, MEDIC[i]!, { x, y: 0, z }, yaw);
  a.v.carry.wear(['emsBack']);
  return a;
};
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => clamp(x) * clamp(x) * (3 - 2 * clamp(x));
const talk = (t: number) => Math.max(0, Math.sin(t * 17) * 0.5 + Math.sin(t * 11.3) * 0.4 + 0.25);

/** The stretcher with somebody on it: `tilt` stands it on its foot end. */
function cot(s: Set, who: HumanColors) {
  const g = buildGurney(s.scene);
  g.group.rotation.order = 'YXZ';
  const a = new Actor(s, who, { x: 0, y: 0, z: 0 }, 0);
  g.group.add(a.v.root);
  return {
    a,
    put(t: number, x: number, z: number, yaw: number, tilt = 0, shake = 0) {
      g.set(0.62, true, false);
      const y = heightAt(s.level, x, z);
      // It turns about its foot wheels, and stays over the same spot.
      const k = Math.cos(tilt);
      g.group.position.set(x - Math.sin(yaw) * 0.7 * (1 - k) * 0, y + Math.sin(tilt) * 0.72, z);
      g.group.rotation.set(-tilt, yaw, shake);
      a.v.root.position.set(0, 0.6, -0.2);
      a.v.root.rotation.set(0, Math.PI, 0);
      a.v.applyLivePose(ON_COT, { t, x: 0, z: 0, yaw: 0, lookAt: null });
      a.v.update(t);
      a.v.setFace(undefined, a.mouth, 0, undefined);
    },
  };
}

export const crews = {
  /** The stretcher in the narrow hallway of 3B: through the wall, or stood on end to get round. */
  hallway() {
    const s = openSet('domestic-3b');
    const c = cot(s, CAST[4]!);
    c.a.draw = () => {};
    const [m0, m1] = [medic(s, 0, 0, 0), medic(s, 1, 0, 0)];
    const at = (t: number) => {
      const X = 1.95;
      if (!NEW) {
        // As it is: it turns while its tail is still in the doorway.
        const k = clamp((t - 0.3) / 2.2);
        const turn = ease((t - 1.3) / 1.1);
        const go = Math.max(0, t - 2.4);
        return {
          x: X - go * 1.1 - turn * 0.25,
          z: 1.7 - k * 2.75,
          yaw: Math.PI + (turn * Math.PI) / 2,
          tilt: 0,
        };
      }
      const up = ease((t - 0.9) / 0.8) * (1 - ease((t - 4.1) / 0.8));
      const k = ease((t - 0.2) / 2.6);
      const turn = ease((t - 2.9) / 1);
      const go = Math.max(0, t - 3.9);
      return { x: X - go * 1.0, z: 1.7 - k * 2.78, yaw: Math.PI + (turn * Math.PI) / 2, tilt: up * 1.22 };
    };
    tag((t) => ({
      left: NEW ? 'NEW: stand him up, go round' : 'NOW: through the wall',
      ...(NEW && t > 3.3 && t < 5 ? { who: 'Patient', say: 'Morning.' } : {}),
    }));
    const hold = pose({ shLx: -1.0, shLz: 0.1, elL: -0.55, shRx: -1.0, shRz: -0.1, elR: -0.55, spineX: 0.1 });
    for (const m of [m0, m1]) m.act = () => {};
    const place = (t: number) => {
      const g = at(t);
      const reach = 0.42 + 0.95 * Math.cos(g.tilt);
      const [sx, cz] = [Math.sin(g.yaw), Math.cos(g.yaw)];
      // One pulls at the head end, walking backwards, the other pushes.
      const put = (m: Actor, k: number) => {
        m.pos = { x: g.x + sx * reach * k, y: 0, z: g.z + cz * reach * k };
        m.yaw = Math.atan2(g.x - m.pos.x, g.z - m.pos.z);
        m.pose = hold.slice();
        m.extra = { armsHeld: true };
      };
      put(m0, 1);
      put(m1, -Math.max(1, 0.95 / reach));
      // While the patient stands he steps to one side, so nobody is inside anybody.
      const step = NEW ? ease((t - 3.1) / 0.6) * (1 - ease((t - 4.5) / 0.6)) : 0;
      m1.pos.z += 0.5 * step;
      m1.yaw = Math.atan2(g.x - m1.pos.x, g.z - m1.pos.z);
      c.a.mouth = NEW && t > 3.3 && t < 4 ? talk(t) : 0;
      c.put(t, g.x, g.z, g.yaw, g.tilt);
    };
    run(s, [m0, m1], (_t, cam) => look(cam, [5.3, 1.95, -1.85], [1.5, 0.7, -0.75], 58), {
      tick: place,
      draw: place,
    });
  },
  /** Running round the engine: the hand goes into the paint, or stays out of it. */
  hands() {
    const s = openSet();
    const e = buildFireEngine(s.scene);
    e.group.position.set(-0.6, 0, 6);
    const off = NEW ? 0.62 : 0.2;
    const a = new Actor(s, CREW_LOOKS[1]!, { x: 0, y: 0, z: 0 }, 0);
    a.act = (t) => {
      a.pos = { x: -0.6 + 1.15 + off, y: 0, z: 2.4 + ((t * 3.1) % 6.4) };
      a.pose = POSES.run.slice();
    };
    tag(() => ({ left: NEW ? 'NEW: runs with room for his arms' : 'NOW: arm inside the engine' }));
    run(s, [a], (_t, cam) => look(cam, [2.9, 1.7, 12.6], [0.7, 0.85, 6.6], 38));
  },
  /** The dog waits for the officer to look the other way. */
  async donut() {
    await loadDog();
    const s = openSet();
    const Z = 8;
    const cop = new Actor(s, COP, { x: -0.45, y: 0, z: Z }, 0.55);
    const pal = new Actor(s, CAST[4]!, { x: 1.35, y: 0, z: Z + 0.35 }, -1.5);
    const ring = () => {
      const g = new THREE.Group();
      const dough = new THREE.Mesh(
        new THREE.TorusGeometry(0.052, 0.028, 12, 22),
        new THREE.MeshLambertMaterial({ color: 0xc98a4a }),
      );
      const ice = new THREE.Mesh(
        new THREE.TorusGeometry(0.052, 0.0285, 12, 22).scale(1, 1, 0.8),
        new THREE.MeshLambertMaterial({ color: 0xf07fb4 }),
      );
      ice.position.z = 0.009;
      g.add(dough, ice);
      g.traverse((o) => (o.castShadow = true));
      return g;
    };
    const held = ring();
    s.scene.add(held);
    held.scale.setScalar(1.7);
    const dog = createDogView(s.scene);
    const T = 3.1;
    const HOLD = pose({ shRx: -0.75, shRz: -0.42, elR: -0.75, shLx: -0.2, elL: -0.4 });
    cop.act = (t) => {
      cop.ease(
        t < T + 1.2 ? HOLD : t < T + 2.4 ? pose({ shRx: -1.0, shRz: -0.2, elR: -1.15, headX: 0.3 }) : HOLD,
        6,
      );
      cop.look =
        t < T + 0.8
          ? { x: 1.35, z: Z + 0.35 }
          : t < T + 2.1
            ? { x: -0.75, z: Z + 0.6, y: 0.9 }
            : { x: -1.5, z: Z + 1.7, y: 0.3 };
      cop.mouth = t > 0.4 && t < 2.6 ? talk(t) : 0;
      if (t > T + 1.1) cop.face ??= expr('confused', t);
    };
    pal.look = { x: -0.45, z: Z };
    pal.act = (t) => {
      if (t > T - 0.4) pal.look = { x: -0.9, z: Z + 0.8, y: 0.6 };
      if (t > T + 0.3) pal.face ??= expr('amused', t);
    };
    tag((t) => ({
      left: 'NEW: the dog has a habit',
      ...(t > 0.4 && t < 2.6
        ? { who: 'Officer', say: "He's the most disciplined animal on the force." }
        : t > T + 1.5 && t < T + 3
          ? { who: 'Officer', say: 'I had a donut.' }
          : {}),
    }));
    const mouth = new THREE.Vector3();
    run(s, [cop, pal], (_t, cam) => look(cam, [0.35, 1.25, Z + 4], [-0.1, 0.72, Z + 0.4], 42), {
      draw: (t) => {
        const near = { x: -0.92, z: Z + 0.72 };
        const go = ease((t - T - 0.25) / 1.3);
        const step = ease((t - T + 0.45) / 0.5);
        const at = {
          x: -1.35 + 0.42 * step - go * 0.75,
          z: Z + 1.15 - 0.42 * step + go * 0.55,
          yaw: go > 0.02 ? 2.35 - 2.2 * ease(go * 3) : 2.35,
        };
        void near;
        dog.update(
          t,
          t < T - 0.45 ? 'sit' : go > 0.98 ? (t > T + 2.4 ? 'sit' : 'play') : 'stand',
          { ...at, up: 0 },
          { x: cop.pos.x, z: cop.pos.z },
        );
        s.scene.updateMatrixWorld(true);
        const hand = (cop.v.pivots as Record<string, THREE.Object3D>).handR ?? cop.v.pivots.elbowR!;
        if (t < T) {
          hand.getWorldPosition(held.position);
          held.position.y += 0.06;
          held.position.z += 0.05;
          held.rotation.set(0, 0.5, 0);
        } else if (dog.mouth(mouth)) {
          held.position.copy(mouth);
          held.rotation.set(0.4, dog.root.rotation.y, 0);
        }
      },
    });
  },
  /** The medic has views on your parking. */
  parking() {
    const s = openSet();
    const Z = 12;
    const car = carIn(s, { color: 0x1b2234, police: true, type: 'patrolSuv' });
    car(6.6, Z - 0.2, 2.35, 0);
    car.v.group.rotation.z = 0.05;
    const m = medic(s, 1, 3.7, Z + 1.5, 0.8);
    const cop = new Actor(s, COP, { x: 2.75, y: 0, z: Z + 1.15 }, 1.0);
    m.v.carry.hold('clipboard');
    m.look = { x: 6.6, z: Z, y: 0.4 };
    cop.look = { x: 6.6, z: Z, y: 0.5 };
    m.face = expr('judgmental', 0);
    m.act = (t) => {
      m.ease(medicPose('notes', t), 7);
      m.mouth = (t > 0.6 && t < 2.6) || (t > 3.2 && t < 5) ? talk(t) : 0;
      if (t > 3.1) m.look = { x: cop.pos.x, z: cop.pos.z };
    };
    cop.act = (t) => {
      if (t > 3.2) {
        cop.look = { x: m.pos.x, z: m.pos.z };
        cop.face ??= expr('sheepish', t);
      }
    };
    tag((t) => ({
      left: 'NEW: the medic has a habit',
      ...(t > 0.6 && t < 2.8
        ? { who: 'Medic', say: 'Two wheels on the road this time.' }
        : t > 3.2 && t < 5.2
          ? { who: 'Medic', say: "I'm writing down four." }
          : {}),
    }));
    run(s, [m, cop], (_t, cam) => look(cam, [1.5, 1.7, Z + 5.4], [4.7, 0.75, Z + 0.3], 46));
  },
  /** The player takes the hose, and the hose takes the player. */
  hose() {
    const s = openSet();
    const Z = 9;
    const F = { x: 3.6, z: Z - 1.4 };
    const cop = new Actor(s, COP, { x: -1.6, y: 0, z: Z }, 1.9);
    const ff = new Actor(s, CREW_LOOKS[0]!, { x: -2.9, y: 0, z: Z + 0.35 }, 1.9);
    cop.v.carry.hold('fireNozzle');
    ff.look = { x: cop.pos.x, z: cop.pos.z };
    const drops = createDrops(1600);
    s.scene.add(drops.mesh);
    const blaze = fire(
      'binFire',
      [
        [0, 0, 0.9],
        [0.2, 0.12, 0.6],
        [-0.2, -0.05, 0.7],
        [0.05, -0.2, 0.6],
      ].map(([x, z, h]) => ({ x: x!, y: 0.75, z: z!, h: h! })),
      3.4,
      7,
    );
    blaze.group.position.set(F.x, 0, F.z);
    s.scene.add(blaze.group);
    const bin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.28, 0.85, 18),
      new THREE.MeshLambertMaterial({ color: 0x3f5a46 }),
    );
    bin.position.set(F.x, 0.42, F.z);
    bin.castShadow = true;
    s.scene.add(bin);
    // The hose itself, along the road and up to his hands.
    const pipe = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshLambertMaterial({ color: 0xe8d9a8 }),
    );
    pipe.castShadow = true;
    s.scene.add(pipe);
    let last = 0;
    let seed = 5;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const T = 3.4;
    cop.act = (t) => {
      if (cop.rd) return tryUp(cop, t, [5.6], 6.6, 1);
      const w = clamp((t - 1) / 1.6);
      cop.pose = crewPose('hose', t, 0).map((v, i) => v + Math.sin(t * 13 + i * 1.7) * 0.05 * w);
      cop.yaw = 1.85 + Math.sin(t * 4.3) * 0.32 * w;
      cop.pos.x = -1.6 - 0.5 * w * w;
      cop.face = expr(t < 1.4 ? 'proud' : 'panicked', 0);
      if (t > T) {
        const rd = cop.limp([-3.1, 2.6, 0.5], P.pelvis, 1);
        cartwheel(rd, -1, 0.1, 5, 1);
        cop.shape = 'pain';
        cop.v.carry.hold(undefined);
      }
    };
    ff.act = (t) => {
      ff.ease(t < 3.2 ? pose({ shRx: -1.0, shRz: -0.3, elR: -1.2, shLx: 0.1 }) : POSES.agitated, 5);
      ff.mouth = (t > 0.4 && t < 1.9) || (t > 4.4 && t < 6) ? talk(t) : 0;
      if (t > 3.4) ff.look = { x: cop.pos.x, z: cop.pos.z, y: 0.6 };
    };
    tag((t) => ({
      left: 'NEW: you hold the hose',
      ...(t > 0.4 && t < 2
        ? { who: 'Chief', say: 'Lean into it. No, into it.' }
        : t > 4.4 && t < 6.2
          ? { who: 'Chief', say: 'Everybody does that once.' }
          : {}),
    }));
    run(s, [cop, ff], (_t, cam) => look(cam, [0.4, 2.0, Z + 6.6], [0.4, 0.85, Z - 0.2], 46), {
      draw: (t) => {
        const dt = Math.max(0, Math.min(0.1, t - last));
        last = t;
        const on = t > 0.5 && t < 6;
        const free = t > T;
        const yaw = free ? 1.6 + Math.sin(t * 9) * 1.5 : cop.yaw;
        const nose = free
          ? { x: -2.0 + Math.sin(t * 7) * 0.3, y: 0.5 + Math.abs(Math.sin(t * 8)) * 0.5, z: Z + 0.2 }
          : { x: cop.pos.x + Math.sin(yaw) * 0.55, y: 0.92, z: cop.pos.z + Math.cos(yaw) * 0.55 };
        if (on)
          for (let i = 0; i < 9; i++) {
            const b = (i / 9) * dt;
            const v = 10;
            const up = free ? 4 : 2.3;
            drops.throw(
              nose.x + Math.sin(yaw) * v * b,
              nose.y,
              nose.z + Math.cos(yaw) * v * b,
              Math.sin(yaw) * v + rnd() * 0.25,
              up + rnd() * 0.25,
              Math.cos(yaw) * v + rnd() * 0.25,
              0.055,
            );
          }
        drops.update(dt, s.camera.position);
        blaze.draw(t, 1, 1);
        const c = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-6.5, 0.05, Z + 1.6),
          new THREE.Vector3(-4.6, 0.05, Z + 1.1),
          new THREE.Vector3(-3.2, 0.05, Z - 0.6),
          new THREE.Vector3(
            nose.x - Math.sin(yaw) * 0.9,
            Math.max(0.05, nose.y - 0.45),
            nose.z - Math.cos(yaw) * 0.9,
          ),
          new THREE.Vector3(nose.x - Math.sin(yaw) * 0.15, nose.y - 0.03, nose.z - Math.cos(yaw) * 0.15),
        ]);
        pipe.geometry.dispose();
        pipe.geometry = new THREE.TubeGeometry(c, 40, 0.045, 8);
      },
    });
  },
  /** The player pushes the stretcher, faster than the medic would like. */
  push() {
    const s = openSet();
    const Z = 8;
    const c = cot(s, CAST[6]!);
    c.a.draw = () => {};
    const cop = new Actor(s, COP, { x: 0, y: 0, z: Z }, Math.PI / 2);
    const m = medic(s, 0, 0, Z + 0.3, Math.PI / 2);
    const x = (t: number) => -4.6 + t * 2.5;
    cop.act = (t) => {
      cop.pos = { x: x(t) - 1.3, y: 0, z: Z + Math.sin(t * 3) * 0.12 };
      cop.yaw = Math.PI / 2;
      cop.pose = medicPose('push', t);
      cop.extra = { armsHeld: true };
      cop.face = expr('manic', 0);
    };
    m.act = (t) => {
      m.pos = { x: x(t) - 2.7 - t * 0.1, y: 0, z: Z + 0.55 };
      m.yaw = Math.PI / 2;
      m.pose = pose({ spineX: 0.25, shRx: -1.4, shRz: -0.1, elR: -0.3, shLx: -0.3, elL: -1.2 });
      m.mouth = talk(t);
      m.face = expr('panicked', 0);
    };
    tag((t) => ({
      left: 'NEW: you push the stretcher',
      ...(t > 0.3 && t < 1.8
        ? { who: 'Medic', say: "It's a sprained wrist!" }
        : t > 2 && t < 3.6
          ? { who: 'Patient', say: 'Go faster!' }
          : {}),
    }));
    run(s, [cop, m], (t, cam) => look(cam, [x(t) - 0.2, 1.55, Z + 4.7], [x(t) - 0.9, 0.75, Z], 46), {
      draw: (t) => {
        c.a.mouth = t > 2 && t < 3 ? talk(t) : 0;
        c.put(
          t,
          x(t),
          Z + Math.sin(t * 3 + 0.4) * 0.14,
          Math.PI / 2 + Math.sin(t * 3) * 0.09,
          0,
          Math.sin(t * 7) * 0.05,
        );
      },
    });
  },
  /** Three, two, one, and everybody gets their hands off. */
  countdown() {
    const s = openSet();
    const Z = 8;
    const p = new Actor(s, CAST[0]!, { x: 0, y: 0, z: Z }, Math.PI / 2);
    p.limp([0, 0, 0]);
    p.shape = 'out';
    const lie = { x: -0.35, z: Z };
    const m = medic(s, 0, lie.x + 0.15, Z - 0.62, 0);
    const cop = new Actor(s, COP, { x: lie.x + 1.35, y: 0, z: Z - 0.35 }, -1.6);
    const by = new Actor(s, CAST[4]!, { x: lie.x - 1.7, y: 0, z: Z - 0.5 }, 1.4);
    const T = 3.6;
    // Laid out on his back before the clip starts.
    const lay = p.rd!;
    for (let i = 0; i < 16; i++) {
      const r = p.at(i);
      const h = r.y;
      lay.pos[i * 3] = lie.x + 0.75 - h * 1.0;
      lay.pos[i * 3 + 1] = 0.16 + (r.x - p.pos.x) * 0.2;
      lay.pos[i * 3 + 2] = Z + (r.z - Z);
    }
    lay.prev.set(lay.pos);
    m.act = (t) => {
      m.ease(medicPose(t < 0.9 ? 'cpr' : t < T - 0.45 ? 'pads' : t < T + 1.4 ? 'clear' : 'check', t), 12);
      m.mouth = t > 0.8 && t < T ? talk(t) : 0;
      m.look = { x: 0, z: Z, y: 0.2 };
      m.face = expr('panicked', 0);
    };
    cop.look = by.look = { x: 0, z: Z, y: 0.2 };
    cop.act = (t) => {
      cop.ease(t > T - 1 ? POSES.handsUp : POSES.idle, 7);
      cop.pos.x = lie.x + 1.35 + ease((t - 2) / 1.2) * 0.35;
      if (t > T) cop.face ??= expr('terrified', t);
    };
    by.act = (t) => {
      by.pos.x = lie.x - 1.7 - ease((t - 2) / 1.2) * 0.35;
      if (t > T) by.face ??= expr('alarmed', t);
    };
    let done = false;
    p.act = (t) => {
      if (t > T && !done) {
        done = true;
        applyImpulse(p.rd!, P.neck, { x: 0, y: 1, z: 0 }, 5.5);
        applyImpulse(p.rd!, P.pelvis, { x: 0, y: 1, z: 0 }, 4.2);
        applyImpulse(p.rd!, P.footL, { x: 0, y: 1, z: 0.2 }, 6);
        applyImpulse(p.rd!, P.footR, { x: 0, y: 1, z: -0.2 }, 6);
        applyImpulse(p.rd!, P.handL, { x: 0, y: 1, z: 0.4 }, 6);
        applyImpulse(p.rd!, P.handR, { x: 0, y: 1, z: -0.4 }, 6);
        p.shape = undefined;
        p.face = expr('stunned', t);
      }
      p.mouth = t > 5.2 && t < 6.4 ? talk(t) : 0;
    };
    tag((t) => ({
      left: 'NEW: the countdown',
      ...(t > 0.9 && t < 1.7
        ? { who: 'Medic', say: 'Three!' }
        : t >= 1.7 && t < 2.5
          ? { who: 'Medic', say: 'Two! Hands off him!' }
          : t >= 2.5 && t < T
            ? { who: 'Medic', say: 'One! CLEAR!' }
            : t > 5.2 && t < 6.8
              ? { who: 'Patient', say: 'I was asleep.' }
              : {}),
    }));
    run(s, [p, m, cop, by], (_t, cam) => look(cam, [0.1, 1.7, Z + 4.4], [-0.1, 0.6, Z - 0.2], 44));
  },
};
void give;
