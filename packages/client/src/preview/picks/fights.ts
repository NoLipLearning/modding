// PREVIEW ONLY: Eric's picks for fighting: silly weapons, a hit you can feel, a proper bar fight.
import {
  Actor,
  COP,
  NEW,
  P,
  POSES,
  THREE,
  applyImpulse,
  cartwheel,
  expr,
  look,
  openSet,
  pose,
  CAST,
  run,
  tag,
  type Set,
} from './kit';
import { brace, tryUp } from './falls';
import type { HumanColors } from '../../render/humanView';

const lam = (color: number) => new THREE.MeshLambertMaterial({ color });
const mesh = (g: THREE.BufferGeometry, c: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(g, lam(c));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  return m;
};
/** Held by the end at the origin, the rest of it going up. */
export const SILLY = {
  fish() {
    const g = new THREE.Group();
    const body = mesh(new THREE.SphereGeometry(0.1, 16, 12), 0x7f9fb0, 0, 0.34, 0);
    body.scale.set(0.55, 2.5, 1);
    const belly = mesh(new THREE.SphereGeometry(0.09, 14, 10), 0xe8e4d4, 0, 0.35, 0.028);
    belly.scale.set(0.54, 2.35, 0.9);
    g.add(body, belly);
    g.add(mesh(new THREE.ConeGeometry(0.085, 0.13, 3), 0x5b7d90, 0, 0.0, 0, 0, Math.PI / 2, 0));
    g.add(mesh(new THREE.ConeGeometry(0.05, 0.12, 3), 0x5b7d90, 0, 0.36, -0.11, -0.9, 0, 0));
    for (const x of [-1, 1]) {
      g.add(mesh(new THREE.SphereGeometry(0.022, 10, 8), 0xffffff, x * 0.042, 0.5, 0.0));
      g.add(mesh(new THREE.SphereGeometry(0.012, 8, 6), 0x111111, x * 0.058, 0.505, 0.004));
    }
    g.add(mesh(new THREE.TorusGeometry(0.022, 0.008, 6, 12), 0xc47a70, 0, 0.585, 0.01, Math.PI / 2, 0, 0));
    return g;
  },
  chair() {
    const g = new THREE.Group();
    const metal = 0x9aa3ad;
    const leg = (x: number, z: number) =>
      g.add(mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.78, 8), metal, x, 0.34, z));
    leg(-0.17, 0);
    leg(0.17, 0);
    leg(-0.17, 0.045);
    leg(0.17, 0.045);
    g.add(mesh(new THREE.BoxGeometry(0.36, 0.3, 0.03), 0xb5452f, 0, 0.34, 0.03));
    g.add(mesh(new THREE.BoxGeometry(0.36, 0.17, 0.03), 0xb5452f, 0, 0.64, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.36, 8), metal, 0, 0.0, 0.02, 0, 0, Math.PI / 2));
    return g;
  },
  cone() {
    const g = new THREE.Group();
    g.add(mesh(new THREE.ConeGeometry(0.13, 0.5, 18, 1, true), 0xf0641e, 0, 0.25, 0, Math.PI, 0, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.105, 0.078, 0.1, 18, 1, true), 0xf4f2ea, 0, 0.36, 0));
    g.add(mesh(new THREE.BoxGeometry(0.32, 0.035, 0.32), 0xf0641e, 0, 0.51, 0));
    return g;
  },
};
/** Puts one of them into a right fist: it hangs where the table leg would. */
export function give(a: Actor, make: () => THREE.Group) {
  a.v.carry.hold('tableLeg');
  a.v.carry.update?.(0, undefined as never);
  let done = false;
  const draw = a.draw.bind(a);
  a.draw = (t) => {
    draw(t);
    if (done) return;
    const o = a.v.root.getObjectByName('hold:tableLeg');
    if (!o) return;
    done = true;
    o.children.forEach((c) => (c.visible = false));
    if (o instanceof THREE.Mesh) o.geometry = new THREE.BufferGeometry();
    o.add(make());
  };
}
const spikes = () => {
  const sh = new THREE.Shape();
  for (let i = 0; i < 20; i++) {
    const r = i % 2 ? 0.07 : 0.2 + (i % 3) * 0.05;
    const a = (i / 20) * Math.PI * 2;
    sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(sh);
};
const RAISE = pose({
  hipsY: 0.94,
  spineX: -0.2,
  spineY: -0.3,
  shRx: -2.7,
  shRz: -0.25,
  elR: -0.5,
  shLx: -0.8,
  shLz: 0.3,
  elL: -0.8,
  kneeR: 0.3,
});
const CHOP = pose({
  hipsY: 0.9,
  spineX: 0.6,
  spineY: 0.35,
  shRx: -1.75,
  shRz: 0.15,
  elR: -0.05,
  shLx: 0.4,
  shLz: 0.5,
  elL: -0.6,
  kneeL: 0.4,
  hipLx: -0.5,
});
const SIDE = pose({
  hipsY: 0.92,
  spineY: -1.1,
  shRx: -1.4,
  shRz: -1.4,
  elR: -0.3,
  shLx: -1.1,
  elL: -0.8,
  kneeR: 0.35,
});
const SWIPE = pose({
  hipsY: 0.92,
  spineY: 1.1,
  spineX: 0.15,
  shRx: -1.5,
  shRz: 0.7,
  elR: -0.1,
  shLx: 0.3,
  shLz: 0.6,
  elL: -0.7,
  kneeL: 0.35,
  hipLx: -0.35,
});
const GUARD = pose({
  hipsY: 0.93,
  spineX: 0.12,
  shLx: -0.75,
  shLz: 0.3,
  elL: -1.35,
  shRx: -0.6,
  shRz: -0.3,
  elR: -1.45,
  kneeL: 0.2,
  kneeR: 0.2,
  hipLx: -0.2,
});

export const fights = {
  /** Whatever is lying about: a fish, a folding chair, a traffic cone. */
  silly() {
    const s = openSet();
    const Z = 8;
    const at = [-7, 0, 7];
    const kinds = ['fish', 'chair', 'cone'] as const;
    const names = ['A FISH', 'A FOLDING CHAIR', 'A TRAFFIC CONE'];
    const all: Actor[] = [];
    kinds.forEach((k, i) => {
      const T = i * 3 + 1.15;
      const a = new Actor(s, [0, 6, 3][i]!, { x: at[i]! - 0.5, y: 0, z: Z }, Math.PI / 2);
      const b = new Actor(s, [4, 1, 2][i]!, { x: at[i]! + 0.5, y: 0, z: Z }, -Math.PI / 2);
      give(a, SILLY[k]);
      a.face = expr('furious', 0);
      b.face = expr(['smug', 'defiant', 'judgmental'][i] as 'smug', 0, T);
      const over = i !== 0;
      a.act = (t) => {
        a.ease(
          t < T - 0.65
            ? GUARD
            : t < T - 0.08
              ? over
                ? RAISE
                : SIDE
              : t < T + 0.7
                ? over
                  ? CHOP
                  : SWIPE
                : POSES.idle,
          t > T - 0.1 && t < T + 0.3 ? 26 : 9,
        );
        if (t > T + 0.7 && a.face?.name === 'furious') a.face = expr('proud', t);
      };
      b.act = (t) => {
        if (t >= T && !b.rd && t < T + 0.1) {
          if (i === 0) {
            const rd = b.limp([0.8, 0.9, -1.4], P.head, 4);
            cartwheel(rd, 0.3, -1, 4, 1);
          } else if (i === 1) b.limp([2.3, 0.5, 0.2], P.neck, 3);
          else {
            const rd = b.limp([0.6, 0.2, 0], P.head, 1);
            applyImpulse(rd, P.footL, { x: -1, y: 0.8, z: 0 }, 5);
            applyImpulse(rd, P.footR, { x: -1, y: 0.7, z: 0.2 }, 4.5);
          }
          b.shape = 'pain';
        }
        if (b.rd) brace(b, t - T, { x: 1, z: 0 });
      };
      all.push(a, b);
    });
    tag((t) => ({ left: `NEW: ${names[Math.min(2, Math.floor(t / 3))]}` }));
    run(s, all, (t, cam) => {
      const i = Math.min(2, Math.floor(t / 3));
      look(cam, [at[i]! + 0.35, 1.35, Z + 3.4], [at[i]! + 0.35, 0.85, Z], 44);
    });
  },
  /** The same punch, without and with the whoosh, the freeze and the shake. */
  hit() {
    const s = openSet();
    const Z = 8;
    const a = new Actor(s, 0, { x: -0.58, y: 0, z: Z }, Math.PI / 2);
    const b = new Actor(s, 2, { x: 0.52, y: 0, z: Z }, -Math.PI / 2);
    const T = 1.4;
    give(a, () => new THREE.Group());
    a.face = expr('furious', 0);
    a.act = (t) =>
      a.ease(
        t < T - 0.55 ? GUARD : t < T - 0.07 ? POSES.hookWindR : t < T + 0.55 ? POSES.hookR : GUARD,
        t > T - 0.1 && t < T + 0.3 ? 28 : 9,
      );
    b.act = (t) => {
      if (t < T) b.ease(GUARD, 7);
      else if (!b.rd && t < T + 0.1) {
        b.limp([NEW ? 1.9 : 1.3, 0.7, NEW ? 1.2 : 0.8], P.head, NEW ? 4.2 : 2.6);
        b.shape = 'pain';
      }
      if (NEW && b.rd) brace(b, t - T, { x: 0.8, z: 0.5 });
    };
    // The puff where the fist lands.
    const star = new THREE.Mesh(
      spikes(),
      new THREE.MeshBasicMaterial({
        color: 0xfff3c0,
        transparent: true,
        side: THREE.DoubleSide,
        depthTest: false,
      }),
    );
    star.visible = false;
    s.scene.add(star);
    const HOLD = 0.1;
    let shown = 0;
    tag(() => ({ left: NEW ? 'NEW: whoosh, freeze, shake' : 'NOW' }));
    run(
      s,
      [a, b],
      (_t, cam) => {
        const k = NEW ? Math.max(0, 1 - (shown - T) / 0.38) * (shown >= T ? 1 : 0) : 0;
        const j = k * k * 0.075;
        look(
          cam,
          [0.35 + Math.sin(shown * 91) * j, 1.3 + Math.sin(shown * 73) * j, Z - 2.7 + k * 0.16],
          [0.3 + Math.sin(shown * 67) * j, 0.98, Z],
          44,
        );
        star.lookAt(cam.position);
        star.visible = NEW && shown >= T && shown < T + 0.16;
        star.position.set(0.16, 1.25, Z - 0.35);
        star.scale.setScalar(1 + (shown - T) * 9);
        (star.material as THREE.MeshBasicMaterial).opacity = 1 - (shown - T) / 0.16;
      },
      { clock: (u) => ((shown = u), !NEW || u < T + 0.04 ? u : u < T + 0.04 + HOLD ? T + 0.04 : u - HOLD) },
    );
  },
  /** The Anchor: two men swinging from two metres, or everybody in one heap. */
  bar() {
    const s = openSet('bar-fight');
    const C = { x: -23.6, z: -30.6 };
    const cast: Actor[] = [];
    const man = (n: number, x: number, z: number, to: [number, number], o: Partial<HumanColors> = {}) => {
      const a = new Actor(s, { ...CAST[n]!, ...o }, { x: C.x + x, y: 0, z: C.z + z }, 0);
      a.yaw = Math.atan2(to[0] - x, to[1] - z);
      cast.push(a);
      return a;
    };
    const swing = (a: Actor, from: number, beat: number, side = 1) => {
      const wind = side > 0 ? POSES.hookWindR : POSES.hookWindL;
      const hook = side > 0 ? POSES.hookR : POSES.hookL;
      return (t: number) => {
        const u = (t - from) % beat;
        a.ease(t < from ? GUARD : u < 0.45 ? wind : u < 0.8 ? hook : GUARD, u > 0.42 && u < 0.7 ? 24 : 9);
      };
    };
    if (!NEW) {
      const a = man(0, -1.1, 0, [1, 0]);
      const b = man(2, 1.1, 0, [-1, 0]);
      const by = [man(6, -2.6, -1.9, [0, 0]), man(3, 2.4, -2.2, [0, 0])];
      const [sa, sb] = [swing(a, 0.6, 2.4), swing(b, 1.8, 2.4)];
      a.act = sa;
      b.act = sb;
      a.face = b.face = expr('irritated', 0);
      by.forEach((p) => (p.look = { x: C.x, z: C.z }));
    } else {
      const f = expr('furious', 0);
      // A pair nose to nose, one of them held back by the shirt.
      const a = man(0, -0.36, 0.1, [0.4, 0.1]);
      const b = man(2, 0.36, 0.1, [-0.4, 0.1]);
      const holder = man(6, -0.95, 0.35, [-0.3, 0.1]);
      const chairer = man(3, 1.5, -0.75, [0.3, 0]);
      give(chairer, SILLY.chair);
      const flier = man(1, 0.5, -1.15, [0, 2]);
      const bottle = man(5, -1.35, -1.0, [-0.3, 0]);
      bottle.v.carry.hold('bottle');
      const scared = man(7, 2.7, 0.8, [0, 0]);
      const old = man(4, -2.6, -0.4, [0, 0], { old: true });
      [a, b, chairer, bottle].forEach((p) => (p.face = f));
      holder.face = expr('panicked', 0);
      scared.face = expr('terrified', 0);
      old.face = expr('amused', 0);
      const sa = swing(a, 0.35, 1.5);
      const sb = swing(b, 1.1, 1.5, -1);
      let hitB = 0;
      a.act = (t) => {
        sa(t);
        a.pos.x = C.x - 0.36 + Math.sin(t * 2.2) * 0.07 + Math.min(0.3, Math.max(0, t - 3.4) * 0.4);
      };
      b.act = (t) => {
        if (b.rd) return brace(b, t - hitB, { x: 0.4, z: 1 });
        sb(t);
        b.pos.x = C.x + 0.36 + Math.sin(t * 2.2 + 0.4) * 0.07;
        if (t > 3.15) {
          hitB = t;
          b.limp([0.9, 0.5, 1.7], P.neck, 3);
          b.shape = 'pain';
        }
      };
      holder.act = (t) => {
        holder.ease(
          pose({
            spineX: 0.25,
            shLx: -1.35,
            shLz: -0.05,
            elL: -0.45,
            shRx: -1.35,
            shRz: 0.05,
            elR: -0.45,
            hipLx: -0.3,
            kneeL: 0.3,
          }),
          8,
        );
        holder.pos.x = C.x - 0.95 + Math.sin(t * 2.2 - 0.3) * 0.09;
        if (t > 4 && !holder.rd) {
          holder.limp([-1.6, 0.6, 0.6], P.neck, 1.5);
          holder.shape = 'pain';
        }
      };
      chairer.act = (t) => {
        const go = Math.min(1, Math.max(0, (t - 1.6) / 1.3));
        chairer.pos.x = C.x + 1.5 - go * 0.55;
        chairer.pos.z = C.z - 0.75 + go * 0.35;
        chairer.ease(
          t < 1.4 ? GUARD : t < 3.05 ? RAISE : t < 3.8 ? CHOP : GUARD,
          t > 3.05 && t < 3.4 ? 26 : 8,
        );
      };
      flier.act = (t) => {
        if (t > 0.8 && !flier.rd) {
          const rd = flier.limp([-0.6, 3.1, 2.9], P.pelvis, 1);
          cartwheel(rd, -0.2, 1, 6, 1.6);
          flier.shape = 'pain';
        }
        if (flier.rd && t < 2) brace(flier, t - 0.8, { x: -0.2, z: 1 });
        if (t > 3.6) tryUp(flier, t, [4.6], 5.8, 1);
      };
      bottle.act = (t) => {
        const go = Math.min(1, Math.max(0, (t - 2.2) / 1.2));
        bottle.pos.x = C.x - 1.35 + go * 0.55;
        bottle.pos.z = C.z - 1.0 + go * 0.6;
        bottle.ease(t < 2 ? GUARD : t < 4.05 ? RAISE : t < 4.7 ? CHOP : GUARD, 9);
      };
      scared.act = (t) => {
        scared.ease(POSES.handsUp, 6);
        scared.pos.x = C.x + 2.7 + Math.min(0.5, t * 0.1);
      };
      old.act = () => old.ease(POSES.converse, 4);
      old.v.carry.hold('glass');
      [scared, old].forEach((p) => (p.look = { x: C.x, z: C.z }));
    }
    void COP;
    tag(() => ({ left: NEW ? 'NEW: everybody, close together' : 'NOW: two men, two metres apart' }));
    run(s, cast, (t, cam) => {
      const j = NEW ? 0.012 : 0;
      look(
        cam,
        [C.x + 0.4 + Math.sin(t * 9) * j, 1.55 + Math.sin(t * 13) * j, C.z + 3.05],
        [C.x, 0.85, C.z - 0.2],
        62,
      );
    });
  },
};
export type { Set };
