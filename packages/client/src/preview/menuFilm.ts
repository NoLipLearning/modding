// PREVIEW ONLY: the staged scenes that play behind the main menu, filmed by tools/film-menu.mjs into
// public/menu/*.webm. /menu-film.html?scene=raccoons|dance|funeral|chase, then `frameAt(t)` with rising
// times. None of this is a call: it is a tease, so it gives away none of the calls' own jokes.
import * as THREE from 'three';
import { decorateLevel, loadLevel } from '@ci/shared';
import { CRITTER_POSE, POSES, POSE_KEYS, pose, posed, type Expression, type StageBody } from '@ci/sim';
import { QUALITY } from '../quality';
import { buildCar } from '../render/car';
import { performanceAt } from '../render/expression';
import { createHumanView, type HumanColors, type HumanView } from '../render/humanView';
import { buildLevelView, type LevelView } from '../render/levelView';
import { createRaccoonView, SHOW_POSE } from '../render/raccoonView';
import { createRenderer } from '../render/renderer';
import { buildSet } from '../render/setKit';
import { setRenderTime } from '../render/timeOfDay';

type XZ = readonly [number, number];
type XYZ = readonly [number, number, number];
type Scene = {
  secs: number;
  tick(t: number): void;
  /** Where the camera is, what it looks at, and how wide. */
  cam(t: number): { p: XYZ; l: XYZ; f: number };
};
const LEVELS = import.meta.glob<{ default: unknown }>('../../../../content/levels/*.json');

const q = new URLSearchParams(location.search);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.ultra);
const scene = new THREE.Scene();
let level: LevelView;
async function goTo(name: string, time: 'day' | 'dusk' | 'night' | null): Promise<void> {
  setRenderTime(time);
  const file = (await LEVELS[`../../../../content/levels/${name}.json`]!()).default;
  level = buildLevelView(decorateLevel(loadLevel(file)), 8, scene);
}

const ease = (t: number, from: number, to: number): number => {
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
/** 0, up to 1 between `a` and `b`, back down between `c` and `d`. */
const hold = (t: number, a: number, b: number, c: number, d: number): number => ease(t, a, b) - ease(t, c, d);
const mix = (a: readonly number[], b: readonly number[], k: number): number[] =>
  a.map((v, i) => v + (b[i]! - v) * k);
const K = Object.fromEntries(POSE_KEYS.map((k, i) => [k, i])) as Record<(typeof POSE_KEYS)[number], number>;
const face = (name: Expression, from = -9) => ({ name, from, until: 99, release: 199, held: true as const });

type Actor = { v: HumanView; put(x: number, z: number, yaw: number, y?: number): void; act(p: number[], t: number, f: Expression, since?: number): void; /** At the wheel of a car, fitted under its roof the way the game does it. */ drive(t: number, f: Expression): void }; // prettier-ignore
function person(look: HumanColors, at: XZ, yaw: number): Actor {
  const v = createHumanView(look, scene);
  v.gun.visible = v.phone.visible = v.knife.visible = false;
  const put: Actor['put'] = (x, z, a, y = 0) => {
    v.root.position.set(x, y, z);
    v.root.rotation.y = a;
  };
  put(at[0], at[1], yaw);
  return {
    v,
    put,
    act(p, t, f, since) {
      const { x, z } = v.root.position;
      v.applyLivePose(p, { t: 100 + t, x, z, yaw: v.root.rotation.y, lookAt: null });
      v.setFace(undefined, 0, 0, performanceAt(face(f, since), t));
      v.update(100 + t);
    },
    drive(t, f) {
      v.applyPose(POSES.sit);
      v.fitRoof(100 + t, true);
      v.setFace(undefined, 0, 0, performanceAt(face(f), t));
      v.update(100 + t);
    },
  };
}
const move = (name: NonNullable<StageBody['move']>['name'], t: number, from = 0): number[] =>
  posed({ move: { name, from, yaw: 0 } }, t);
function piece(kind: string, x: number, z: number, yaw = 0, y = 0): THREE.Group {
  const g = buildSet(kind)!.group;
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  scene.add(g);
  return g;
}

const COP: HumanColors = {
  skin: 0xc59374, top: 0x1b2234, bottom: 0x1b2234, hair: 0x2a2018, vest: true, gloves: true,
}; // prettier-ignore
const COP2: HumanColors = { ...COP, skin: 0x8a5a3c, hair: 0x14110f, build: 'heavy' };
const LADY: HumanColors = {
  skin: 0xe7bfa4, top: 0xa9808c, bottom: 0xd8cfc0, hair: 0xd9d4cc, sex: 'f', outfit: 'robe',
  build: 'heavy', hairdo: 'curly', glasses: true, old: true,
}; // prettier-ignore
const MAN: HumanColors = { skin: 0xd1a07e, top: 0x3a4a3e, bottom: 0x2a2c3f, hair: 0x6a4a42, build: 'heavy', outfit: 'workwear', hairdo: 'short' }; // prettier-ignore
const BIG: HumanColors = { skin: 0xc59374, top: 0xb03a2e, bottom: 0x39424e, hair: 0x3b2618, build: 'heavy', outfit: 'tank', hairdo: 'bald' }; // prettier-ignore
const APRON: HumanColors = { skin: 0x8a5a3c, top: 0x3e6a78, bottom: 0x3a3a44, hair: 0x14110f, build: 'stocky', outfit: 'apron', hairdo: 'bald' }; // prettier-ignore
const WOMAN: HumanColors = { skin: 0xd1a07e, top: 0x7a4a6a, bottom: 0x2b3552, hair: 0x5a3a22, sex: 'f', build: 'average', outfit: 'cardigan', hairdo: 'long' }; // prettier-ignore
const GRANDMA: HumanColors = { skin: 0xe3b596, top: 0x74786c, bottom: 0x57483e, hair: 0xe4e0d8, sex: 'f', build: 'heavy', outfit: 'cardigan', hairdo: 'set', old: true }; // prettier-ignore

const P = CRITTER_POSE;
const flock = () => {
  const view = createRaccoonView(scene);
  return (list: { x: number; z: number; yaw: number; pose: number; size?: number }[], t: number) =>
    view.apply(
      { up: list.flatMap((c, i) => [i, c.x, 0, c.z, c.yaw, c.pose, c.size ?? 1]), dead: [] },
      10 + t,
    );
};

/** She conducts, they worship. */
async function raccoons(): Promise<Scene> {
  await goTo('half-acre', 'day');
  const [cx, cz] = [0.9, 7.6];
  piece('crate', cx, cz);
  const her = person(LADY, [cx, cz], 0);
  her.put(cx, cz, 0, 0.31);
  const draw = flock();
  const rows = [
    { r: 1.35, n: 9, from: 0, span: Math.PI * 2, laps: 1 },
    { r: 2.1, n: 13, from: 0.2, span: Math.PI * 2, laps: -1 },
    { r: 2.95, n: 14, from: -1.9, span: 3.8, laps: 0 },
    { r: 3.8, n: 13, from: -1.5, span: 3, laps: 0 },
  ];
  const crowd = rows.flatMap((row, k) =>
    Array.from({ length: row.n }, (_, i) => ({
      ...row,
      k,
      a: row.from + ((i + (row.laps ? 0 : 0.5)) / row.n) * row.span,
      r: row.r + 0.09 * Math.sin(i * 7.3 + k),
      size: 0.95 + 0.07 * ((i * 5 + k) % 4),
      late: k * 0.13 + 0.05 * ((i * 3) % 4),
    })),
  );
  const down = pose({ shLz: 0.25, shRz: -0.25 });
  const RUN = [4.3, 8.1] as const;
  return {
    secs: 12,
    tick(t) {
      const wide = pose({ shLx: -0.3, shLz: 2.5, elL: -0.35, shRx: -0.3, shRz: -2.5, elR: -0.35, spineX: -0.1, headX: -0.22 }); // prettier-ignore
      wide[K.shLz]! += 0.22 * Math.sin(t * 3.1);
      wide[K.shRz]! += 0.22 * Math.sin(t * 3.1);
      const w = t * 5.2;
      // Stirring them round with one finger.
      const stir = pose({ shLz: 0.9, elL: -1.5, shRx: -2.5 + 0.3 * Math.sin(w), shRz: -0.35 + 0.3 * Math.cos(w), elR: -0.35, headX: 0.12 }); // prettier-ignore
      const press = pose({ shLx: -1.15, shLz: 0.35, elL: -0.1, shRx: -1.15, shRz: -0.35, elR: -0.1, headX: 0.2, spineX: 0.12 }); // prettier-ignore
      let p = mix(down, wide, hold(t, 0.5, 1.1, 4, 4.5));
      p = mix(p, stir, hold(t, 4, 4.5, 8, 8.4));
      p = mix(p, press, hold(t, 8.3, 8.8, 11, 12));
      her.act(p, t, t > 8.4 ? 'smug' : t > 4 ? 'scheming' : 'proud');
      draw(
        crowd.map((c) => {
          const going = c.laps && t > RUN[0] + c.late * 0.5 && t < RUN[1];
          const a = c.a + c.laps * Math.PI * 2 * ease(t, RUN[0], RUN[1]);
          const x = cx + c.r * Math.sin(a);
          const z = cz + c.r * Math.cos(a);
          const at = Math.atan2(cx - x, cz - z);
          const pose = going
            ? P.run
            : t < 0.8 + c.late || t > 8.6 + c.late
              ? SHOW_POSE.bow
              : SHOW_POSE.praise;
          return { x, z, yaw: going ? a + (Math.PI / 2) * c.laps : at, pose, size: c.size };
        }),
        t,
      );
    },
    cam: (t) => ({ p: [cx - 1.5 + t * 0.035, 1.25, cz + 5.1 - t * 0.05], l: [cx - 0.75, 0.86, cz], f: 46 }),
  };
}

/** The bar fight, two songs later. */
async function dance(): Promise<Scene> {
  await goTo('neighborhood', 'night');
  const [cx, cz] = [-23.3, -30.5];
  const glow = (color: number, x: number, z: number, k: number) => {
    const l = new THREE.PointLight(color, k, 9, 1.6);
    l.position.set(x, 2.3, z);
    scene.add(l);
    return l;
  };
  const pink = glow(0xff6a9a, cx - 1.6, cz + 1, 16);
  const amber = glow(0xffb45a, cx + 1.6, cz - 1, 16);
  piece('stoolDown', cx + 1.3, cz + 0.9, 0.7);
  piece('brokenBottle', cx - 0.8, cz + 1, 1.2);
  const pairs = [
    { a: person(BIG, [cx, cz], 0), b: person(MAN, [cx, cz], 0), x: cx, z: cz, spin: 0.3, turn: 1.0, fa: 'tearful', fb: 'relieved' }, // prettier-ignore
    { a: person(COP, [cx, cz], 0), b: person(APRON, [cx, cz], 0), x: cx - 1.55, z: cz - 1.1, spin: -0.4, turn: 2.2, fa: 'relieved', fb: 'proud' }, // prettier-ignore
    { a: person(COP2, [cx, cz], 0), b: person(WOMAN, [cx, cz], 0), x: cx + 1.35, z: cz - 1.5, spin: 0.42, turn: 1.2, fa: 'tearful', fb: 'flirty' }, // prettier-ignore
  ] as const;
  // Arm's length, like a school dance: closer, and these heads end up inside each other.
  const APART = 0.42;
  // He never put it down.
  pairs[0].b.v.carry.hold('tableLeg');
  return {
    secs: 10,
    tick(t) {
      pink.intensity = 14 + 5 * Math.sin(t * 1.9);
      amber.intensity = 14 - 5 * Math.sin(t * 1.9);
      pairs.forEach((c, i) => {
        const yaw = c.turn + c.spin * t;
        const s = Math.sin(t * 2.2 + i);
        const armed = i === 0;
        const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
        const x = c.x + 0.06 * s * dz;
        const z = c.z - 0.06 * s * dx;
        const step = (o: number[], k: number): number[] => {
          o[K.kneeL]! += 0.22 * Math.max(0, s * k);
          o[K.kneeR]! += 0.22 * Math.max(0, -s * k);
          o[K.hipLx]! -= 0.12 * Math.max(0, s * k);
          o[K.hipRx]! -= 0.12 * Math.max(0, -s * k);
          o[K.spineY]! += 0.06 * s * k;
          return o;
        };
        c.a.put(x - dx * APART, z - dz * APART, yaw);
        c.b.put(x + dx * APART, z + dz * APART, yaw + Math.PI);
        c.a.act(step(pose({ shLx: -1.42, shLz: 0.06, elL: -0.12, shRx: -1.42, shRz: -0.06, elR: -0.12, headX: 0.04, headY: 0.12 * s }), 1), t, c.fa); // prettier-ignore
        c.b.act(step(pose({ shLx: -1.0, shLz: 0.12, elL: -0.15, shRx: armed ? 0.1 : -1.0, shRz: armed ? -0.55 : -0.12, elR: -0.15, headX: 0.04, headY: -0.12 * s }), -1), t, c.fb); // prettier-ignore
      });
    },
    cam: (t) => ({ p: [cx - 0.8 + t * 0.03, 1.35, cz + 3.1], l: [cx - 0.95, 0.9, cz - 0.4], f: 52 }),
  };
}

/** They are burying the steak. Somebody else wants it. */
async function funeral(): Promise<Scene> {
  await goTo('neighborhood', 'dusk');
  const [cx, cz] = [-64.4, -64.6];
  // Laid out facing +z, then turned so the trailers and the smoker stand behind them.
  const TURN = Math.PI / 2;
  const at = (x: number, z: number): XZ => [cx + x * Math.cos(TURN) + z * Math.sin(TURN), cz - x * Math.sin(TURN) + z * Math.cos(TURN)]; // prettier-ignore
  piece('crate', cx, cz, TURN);
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.015, 0.46), new THREE.MeshLambertMaterial({ color: 0xf1ece0 })); // prettier-ignore
  cloth.position.set(cx, 0.32, cz);
  cloth.rotation.y = TURN;
  const steak = new THREE.Mesh(new THREE.SphereGeometry(0.16, 9, 6), new THREE.MeshLambertMaterial({ color: 0x1d1512, flatShading: true })); // prettier-ignore
  steak.scale.set(1.35, 0.3, 0.95);
  steak.castShadow = cloth.castShadow = true;
  scene.add(cloth, steak);
  piece('wineBottle', ...at(-0.42, 0.12));
  piece('wineBottle', ...at(0.42, 0.12));
  const mourn = (look: HumanColors, a: number, r: number) =>
    person(look, at(r * Math.sin(a), r * Math.cos(a)), a + Math.PI + TURN);
  const chef = mourn(MAN, -2.35, 1.0);
  const cook = mourn(BIG, 2.3, 1.2);
  const widow = mourn(WOMAN, 1.75, 1.45);
  const court = mourn(APRON, -1.7, 1.5);
  const cop = mourn(COP, 3.0, 1.75);
  chef.v.carry.hold('tongs');
  const draw = flock();
  const GRAB = 6.1;
  return {
    secs: 11.5,
    tick(t) {
      const up = t > 7.3;
      const bowed = (o: Partial<StageBody>, k = 0.5): number[] => {
        const p = posed(o, t);
        p[K.headX]! += up ? -0.1 : k;
        p[K.spineX]! += up ? 0 : 0.14;
        return p;
      };
      const gasp = (from: number) => posed({ arms: 'onHead' }, t - from);
      chef.act(up ? move('tantrum', t, 7.35) : move('sob', t), t, up ? 'alarmed' : 'devastated');
      cook.act(up ? gasp(7.5) : bowed({ arms: 'clasped' }), t, up ? 'stunned' : 'tearful');
      widow.act(up ? gasp(7.6) : bowed({ arms: 'coverFace' }, 0.1), t, up ? 'panicked' : 'devastated');
      court.act(bowed({ arms: 'clasped' }), t, up ? 'stunned' : 'tearful');
      // He is still saluting when there is nothing left to salute.
      cop.act(
        mix(pose({}), pose({ shRx: -1.2, shRz: -1.0, elR: -2.15, headX: 0.05 }), ease(t, 1.4, 2)),
        t,
        'chokingUp',
      );
      const walk = ease(t, 3.4, 5.6);
      const run = Math.max(0, t - GRAB - 0.6);
      const far = run * 1.6 + run * run * 0.55;
      const [x, z] = t < GRAB + 0.6 ? at(2.6 - 2.15 * walk, 1.9 - 1.55 * walk) : at(0.45 - far * 0.78, 0.35 + far * 0.3); // prettier-ignore
      const yaw = TURN + (t < GRAB + 0.6 ? Math.atan2(-2.15, -1.55) : Math.atan2(-0.78, 0.3));
      const has = t > GRAB + 0.35;
      draw(
        [{ x, z, yaw, size: 1.35, pose: run > 0 ? P.run : t > 5.7 ? P.beg : walk > 0 ? P.walk : P.sit }],
        t,
      );
      if (has)
        steak.position.set(
          x + Math.sin(yaw) * (run > 0 ? 0.5 : 0.3),
          run > 0 ? 0.27 : 0.44,
          z + Math.cos(yaw) * (run > 0 ? 0.5 : 0.3),
        );
      else steak.position.set(cx, 0.36, cz);
      steak.rotation.y = has ? yaw : TURN + 0.3;
    },
    cam: (t) => {
      const [x, z] = at(-0.9 + t * 0.03, 3.4);
      const [lx, lz] = at(-0.85, 0);
      return { p: [x, 1.2, z], l: [lx, 0.72, lz], f: 50 };
    },
  };
}

/** A pursuit, in the technical sense. */
async function chase(): Promise<Scene> {
  await goTo('church-road', 'day');
  const PACE = 0.95;
  const z0 = 26;
  const x0 = -3.4;
  const truck = new THREE.Group();
  const suv = new THREE.Group();
  scene.add(truck, suv);
  const hers = buildCar({ x: 0, y: 0, z: 0 }, { color: 0x6f7478, type: 'pickup', plate: 'KPL-4410' }, truck);
  const patrol = buildCar({ x: 0, y: 0, z: 0 }, { color: 0x101216, police: true, headOn: true, type: 'patrolSuv', plate: 'HC-0012' }, suv); // prettier-ignore
  const her = person(GRANDMA, [0, 0], 0);
  const cop = person(COP, [0, 0], 0);
  const cop2 = person(COP2, [0, 0], 0);
  const passer = person(APRON, [0, 0], 0);
  const wheelman = person({ ...COP, hair: 0x8a4a22, skin: 0xe0b08c }, [0, 0], 0);
  cop.v.carry.hold('papers');
  cop2.v.carry.hold('cup');
  passer.v.carry.hold('milk');
  return {
    secs: 11,
    tick(t) {
      const z = z0 + PACE * t;
      for (const c of [hers, patrol]) c.roll?.(z - (truck.position.z || z));
      truck.position.set(x0, 0, z);
      suv.position.set(x0, 0, z - 7.2);
      her.put(x0 + 0.42, z + 0.15, 0);
      her.drive(t, 'smug');
      wheelman.put(x0 + 0.42, z - 7.2 - 0.15, 0);
      wheelman.drive(t, 'bored');
      cop.put(x0 + 1.72, z + 0.1 + 0.12 * Math.sin(t), -0.25);
      const show = pose({ shRx: -1.35, shRz: 0.25, elR: -0.35 + 0.18 * Math.sin(t * 7), headY: -0.5 });
      cop.act(show, t, 'pleading');
      cop2.put(x0 + 1.75, z - 3.6, 0);
      cop2.act(posed({ arms: 'drink', hold: 'cup' }, t), t, 'bored');
      // Out for a walk, and gaining.
      passer.put(x0 + 2.65, z0 - 5.4 + (PACE + 0.85) * t, 0);
      passer.act(pose({ headY: hold(t, 4.6, 5.2, 7.5, 8) * -0.9 }), t, 'sideeye');
      const on = Math.floor(t * 6) % 2;
      if (patrol.lightMats) {
        patrol.lightMats.red.emissiveIntensity = on ? 5 : 0.2;
        patrol.lightMats.blue.emissiveIntensity = on ? 0.2 : 5;
      }
    },
    cam: (t) => {
      const z = z0 + PACE * t;
      return { p: [x0 + 2.3, 1.45, z + 6.4], l: [x0 - 1.0, 0.95, z - 0.6], f: 46 };
    },
  };
}

const SCENES = { raccoons, dance, funeral, chase };
const made = await SCENES[(q.get('scene') ?? 'raccoons') as keyof typeof SCENES]();
const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 400);
scene.add(cam);
let last = -1;
Object.assign(window, {
  secs: made.secs,
  /** `quick`: move everybody but do not draw, to get to a moment sooner. */
  frameAt(t: number, quick = false) {
    level.strobe(t);
    made.tick(t);
    if (quick) return;
    const c = made.cam(t);
    cam.position.set(...c.p);
    cam.fov = c.f;
    cam.updateProjectionMatrix();
    cam.lookAt(...c.l);
    cam.updateMatrixWorld();
    const dt = last < 0 ? 0.2 : t - last;
    last = t;
    out.render(scene, cam, { damage: 0, angVel: 0, rollShutter: 0, fx: 0.3, flash: 0, recon: false, fade: 0 }, dt); // prettier-ignore
  },
});
document.title = 'ready';
