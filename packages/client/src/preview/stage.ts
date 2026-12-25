// PREVIEW ONLY: everything a call's `stage` can use, in rows, with its name (docs/staging.md).
// /stage.html?show=people|moves|beats|faces|holds|wears|pieces, and &turn=<radians> to walk round them.
import * as THREE from 'three';
import { ARMS, BEATS, BODIES, FACES, GESTURES, MOVES, type BigGun } from '@ci/shared';
import {
  beatInfo,
  layBeat,
  medicPose,
  posed,
  POSES,
  rollLook,
  type Expression,
  type StageBody,
} from '@ci/sim';
import { HOLD_KINDS, WEAR_KINDS } from '../render/carryKit';
import { performanceAt } from '../render/expression';
import { OFFICER_LOOKS } from '../render/officerLooks';
import { createHumanView, type HumanColors } from '../render/humanView';
import { buildCar } from '../render/car';
import { buildSet, SET_KINDS } from '../render/setKit';

const q = new URLSearchParams(location.search);
/** Dress everyone as one person: &as=driver|helper|bystander1|bystander2 (the $80 ticket stop). */
const AS: Record<string, HumanColors> = {
  tibble: {
    skin: 0xe0b193,
    top: 0x7d5a86,
    bottom: 0x8d9298,
    hair: 0x6b5a48,
    sex: 'm',
    build: 'stocky',
    outfit: 'tee',
    glasses: true,
    hairdo: 'bald',
    old: true,
  },
  driver: {
    skin: 0xe3b596,
    top: 0x74786c,
    bottom: 0x57483e,
    hair: 0xe4e0d8,
    sex: 'f',
    build: 'heavy',
    outfit: 'cardigan',
    hairdo: 'set',
    old: true,
  },
  // Two other grandmas Eric can pick instead.
  grandmaB: {
    skin: 0xc79a80,
    top: 0xb7a98c,
    bottom: 0x4c4f57,
    hair: 0x9a9792,
    sex: 'f',
    build: 'stocky',
    outfit: 'quilted',
    hairdo: 'crop',
    old: true,
  },
  grandmaC: {
    skin: 0xe6b99c,
    top: 0x96787a,
    bottom: 0x3f4148,
    hair: 0xb0a596,
    sex: 'f',
    build: 'heavy',
    outfit: 'sweatshirt',
    hairdo: 'bob',
    old: true,
  },
  helper: {
    skin: 0xc59374,
    top: 0xb89a68,
    bottom: 0x94784c,
    hair: 0x3b2618,
    sex: 'm',
    build: 'stocky',
    outfit: 'workwear',
    hairdo: 'short',
  },
  bystander1: {
    skin: 0x8a5a3c,
    top: 0x3e6a78,
    bottom: 0x3a3a44,
    hair: 0x14110f,
    sex: 'm',
    build: 'heavy',
    outfit: 'apron',
    hairdo: 'bald',
  },
  bystander2: {
    skin: 0xd1a07e,
    top: 0x7a4a6a,
    bottom: 0x2b3552,
    hair: 0x5a3a22,
    sex: 'f',
    build: 'average',
    outfit: 'cardigan',
    hairdo: 'long',
  },
};
const as = AS[q.get('as') ?? ''];
const show = q.get('show') ?? 'people';
const turn = Number(q.get('turn') ?? 0.5);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4c8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7078, 1.6));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
sun.position.set(3, 8, 6);
scene.add(sun);
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(80, 80),
  new THREE.MeshLambertMaterial({ color: 0x8a9098 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

type Shown = {
  name: string;
  pose?: Partial<StageBody>;
  wear?: string;
  piece?: string;
  /** Aiming this long gun. */
  aim?: BigGun;
  face?: Expression;
  look?: HumanColors;
  /** A beat, this many seconds in. */
  beat?: { do: (typeof BEATS)[number]; at: number };
};
const LISTS: Record<string, Shown[]> = {
  people: [
    ...BODIES.map((body) => ({
      name: body,
      pose: { body, ...(['sit', 'slouch', 'sitForward'].includes(body) ? { h: 0.45 } : {}) },
    })),
    { name: 'sit h 0.75', pose: { body: 'sit' as const, h: 0.75, hold: 'glass' } },
    ...ARMS.map((arms) => ({
      name: arms,
      pose: {
        arms,
        ...(arms === 'drink'
          ? { hold: 'glass' }
          : arms === 'signing' || arms === 'call'
            ? { hold: 'ticketBook' }
            : {}),
      },
    })),
    ...GESTURES.map((g) => ({ name: g, pose: { once: { do: g, until: 9 } } })),
  ],
  // Whole-body moves, `&at=` seconds in; &move=kick shows one of them every tenth of a second or so.
  moves: q.get('move')
    ? Array.from({ length: 16 }, (_, i) => i * Number(q.get('every') ?? 0.15)).map((at) => ({
        name: `${q.get('move')} ${at.toFixed(2)}`,
        pose: { move: { name: q.get('move') as (typeof MOVES)[number], from: 0.5 - at, yaw: 0 } },
      }))
    : MOVES.map((name) => ({
        name,
        pose: {
          move: { name, from: 0.5 - Number(q.get('at') ?? 0.5), yaw: 0 },
          ...(['papers', 'readPaper', 'sign'].includes(name)
            ? { hold: name === 'sign' ? 'pen' : 'papers' }
            : {}),
        },
      })),
  // Talking gestures on the word they land on; &beat=clap shows one of them from start to finish.
  beats: q.get('beat')
    ? Array.from({ length: 16 }, (_, i) => i * Number(q.get('every') ?? 0.12)).map((at) => ({
        name: `${q.get('beat')} ${at.toFixed(2)}`,
        pose: {},
        beat: { do: q.get('beat') as (typeof BEATS)[number], at },
      }))
    : BEATS.map((name) => ({ name, pose: {}, beat: { do: name, at: beatInfo(name).hit + 0.05 } })),
  grandmas: (['driver', 'grandmaB', 'grandmaC'] as const).flatMap((k) => [
    { name: k, pose: {}, look: AS[k]! },
  ]),
  cast: Object.entries(AS).map(([name, look]) => ({ name, pose: {}, look })),
  // The same four with nothing asked for: whatever the game rolls.
  rolled: [
    ['driver', 7],
    ['helper', 3],
    ['bystander1', 8],
    ['bystander2', 12],
  ].map(([name, n]) => {
    const { sex, build } = AS[name as string]!;
    return {
      name: name as string,
      pose: {},
      look: { ...(rollLook(n as number, 'civ:sheet') as HumanColors), sex, build },
    };
  }),
  // The stop from start to finish, a moment from each part.
  story: (
    [
      ['sill', 0.5, 'smug'],
      ['sign', 0.5, 'defiant'],
      ['leanOut', 0.8, 'yelling'],
      ['pulledOut', 0.55, 'alarmed'],
      ['elbow', 0.5, 'yelling'],
      ['kick', 0.4, 'defiant'],
      ['zapped', 0.3, 'hurt'],
      ['cuffedSit', 0.5, 'yelling'],
      ['cuffedStand', 0.2, 'defiant'],
      ['backSeat', 0.5, 'yelling'],
    ] as const
  ).map(([name, at, face]) => ({
    name,
    face,
    pose: { move: { name, from: 0.5 - at, yaw: 0 }, ...(name === 'sign' ? { hold: 'pen' } : {}) },
  })),
  // One person as you'd meet them: &as=driver&show=close
  close: (['defiant', 'yelling', 'alarmed', 'smug'] as const).map((face) => ({ name: face, pose: {}, face })),
  faces: FACES.map((face) => ({ name: face, pose: {}, face })),
  holds: HOLD_KINDS.map((hold) => ({ name: hold, pose: { hold } })),
  wears: WEAR_KINDS.map((wear) => ({ name: wear, pose: {}, wear })),
  // The diaper on somebody standing, sitting and running: does it stay on him?
  diaper: (['diaper', 'diaperFull', 'diaperLid'] as const).flatMap((wear) =>
    (['stand', 'sit', 'squat'] as const).map((body) => ({
      name: `${wear} ${body}`,
      pose: body === 'stand' ? {} : { body },
      wear,
    })),
  ),
  // Somebody alight, on their feet and on the ground, and put out again; and the ground itself.
  fire: [
    { name: 'flames', pose: {}, wear: 'flames', piece: 'groundFire' },
    { name: 'flames, down', pose: { body: 'lie' }, wear: 'flames' },
    { name: 'flamesLow', pose: { move: { name: 'rollOver', from: -1, yaw: 0 } }, wear: 'flamesLow' },
    { name: 'smoulder', pose: { move: { name: 'elbow', from: 0, yaw: 0 } }, wear: 'smoulder' },
  ],
  // Every seat in co-op: can you tell your friends apart?
  officers: OFFICER_LOOKS.map((look, i) => ({ name: `Seat ${i + 1}`, pose: {}, look })),
  // Three with ski masks, bags and long guns: held low, then aimed.
  crew: [false, true].flatMap((aim) =>
    (['rifle', 'lmg', 'shotgun'] as const).map((gun, i) => ({
      name: gun,
      pose: { hold: gun },
      ...(aim ? { aim: gun } : {}),
      wear: ['duffel', 'duffelFull', 'duffelRed'][i]!,
      look: {
        skin: [0xe0b896, 0x8a5a3c, 0xc59374][i]!,
        top: [0x2b2e36, 0x33363c, 0x3a3f36][i]!,
        bottom: 0x22252c,
        hair: 0x3b2618,
        hat: 'skiMask' as const,
        outfit: (['workwear', 'biker', 'hoodie'] as const)[i]!,
        build: (['average', 'stocky', 'slim'] as const)[i]!,
        sex: 'm' as const,
      },
    })),
  ),
  pieces: SET_KINDS.map((piece) => ({ name: piece, piece })),
};
const only = q.get('only')?.split(',');
const list = (LISTS[show] ?? [])
  .filter((s) => !only || only.includes(s.name))
  .slice(Number(q.get('skip') ?? 0), Number(q.get('to') ?? 999));
const small = show === 'pieces';
const per = Math.min(list.length, small ? 6 : Number(q.get('per') ?? 8));
const gap = small ? 1.3 : 1.35;
const rows = Math.ceil(list.length / per);
const cam = new THREE.PerspectiveCamera(26, innerWidth / innerHeight, 0.1, 100);
const wide = (per * gap) / 2 / Math.tan((13 * Math.PI) / 180) / cam.aspect;
const tall = (rows * (small ? 1.1 : 2.1)) / 2 / Math.tan((13 * Math.PI) / 180);
const far = Math.max(wide, tall) + 1;
const depth = small ? 1.6 : 4.6;
const mid = ((rows - 1) / 2) * -depth;
cam.position.set(0, far * 0.55, mid + far);
cam.lookAt(0, small ? 0.2 : Number(q.get('aim') ?? 0.6), mid);
cam.updateMatrixWorld();
const moving: ((t: number) => void)[] = [];
list.forEach((s, i) => {
  const x = ((i % per) - (per - 1) / 2) * gap;
  const z = -Math.floor(i / per) * depth;
  if (s.piece) {
    const g = buildSet(s.piece)!.group;
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    scene.add(g);
  }
  if (!s.piece || s.wear) {
    const v = createHumanView(s.look ?? as ?? (rollLook(i + 3, 'civ:sheet') as HumanColors), scene);
    v.root.position.set(x, 0, z);
    v.root.rotation.y = turn;
    const p = posed(s.pose!, 0.5);
    if (s.beat) layBeat(p, s.beat.do, s.beat.at);
    v.applyPose(s.aim ? POSES.aim : p);
    if (s.aim) {
      v.gun.visible = true;
      v.tools.set(4, 0, 0, true, s.aim);
    } else v.carry.hold(s.pose?.hold);
    v.carry.wear(s.wear ? [s.wear] : undefined);
    if (s.face)
      v.setFace(
        undefined,
        0,
        0,
        performanceAt(
          { name: s.face, from: 0, until: 3, release: 99, held: true },
          Number(q.get('at') ?? 1.2),
        ),
      );
    for (let n = 0; n < 4; n++) v.update(100 + n / 30);
    moving.push((t) => {
      const { move } = s.pose!;
      const p = s.aim
        ? POSES.aim.slice()
        : posed(move ? { ...s.pose, move: { ...move, from: 0 } } : s.pose!, t);
      if (s.beat) layBeat(p, s.beat.do, t % (beatInfo(s.beat.do).secs + 0.5));
      const { arms } = s.pose!;
      const folded =
        arms === 'foldArms' || arms === 'hugSelf' || arms === 'signing' || arms === 'call' ? arms : undefined;
      v.applyLivePose(p, { t, x, z, yaw: turn, lookAt: null, ...(folded ? { folded } : {}) });
      v.update(t);
    });
  }
  const at = new THREE.Vector3(x, 0, z + (small ? 0.5 : 0.65)).project(cam);
  const l = document.createElement('div');
  l.className = 'l';
  l.textContent = s.name;
  l.style.left = `${((at.x + 1) / 2) * innerWidth}px`;
  l.style.top = `${((1 - at.y) / 2) * innerHeight}px`;
  document.body.append(l);
});
/** &show=window&as=driver: leaning on the sill of a truck, from where the officer stands. */
if (show === 'window') {
  buildCar(new THREE.Vector3(), { color: 0x6f7478, type: 'pickup', plate: 'PREVIEW' }, scene);
  const v = createHumanView(as ?? AS.driver!, scene);
  v.root.position.set(0.42, 0, 0.15);
  v.root.rotation.y = 0.35;
  v.applyPose(posed({ move: { name: 'sill', from: 0, yaw: 0 } }, 0.5));
  if (v.pivots.neck) v.pivots.neck.rotation.y += 0.85;
  v.setFace(
    undefined,
    0,
    0,
    performanceAt({ name: 'deadpan', from: 0, until: 3, release: 99, held: true }, 1.2),
  );
  for (let n = 0; n < 4; n++) v.update(100 + n / 30);
  cam.position.set(2.25, 1.62, 0.95);
  cam.fov = 38;
  cam.updateProjectionMatrix();
  cam.lookAt(0.45, 1.18, 0.12);
}
renderer.render(scene, cam);
/** Everyone in motion, for making a clip: call it with rising times (seconds). */
Object.assign(window, {
  frameAt(t: number) {
    for (const m of moving) m(t);
    renderer.render(scene, cam);
  },
});
/** &show=grip&only=cup,nozzle: the right hand close up, one thing in a row, from four sides (&sex=f: a woman's). */
if (show === 'grip') {
  const names = only ?? HOLD_KINDS;
  scene.clear();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(1, 3, 2);
  scene.add(sun);
  const w = innerWidth / 5;
  const h = innerHeight / names.length;
  const near = new THREE.PerspectiveCamera(24, w / h, 0.05, 20);
  renderer.setScissorTest(true);
  names.forEach((kind, row) => {
    const v = createHumanView({ ...AS.driver!, sex: q.get('sex') === 'f' ? 'f' : 'm' }, scene);
    const arms = (q.get('arms') ?? 'carry') as (typeof ARMS)[number];
    const folded =
      arms === 'foldArms' || arms === 'hugSelf' || arms === 'signing' || arms === 'call'
        ? { folded: arms }
        : kind === 'foodBagArm'
          ? { folded: 'hugBag' as const }
          : {};
    v.carry.hold(kind);
    for (let n = 0; n < 40; n++) {
      const t = 100 + n / 30;
      v.applyLivePose(posed({ arms, hold: kind, busy: false }, t), {
        t,
        x: 0,
        z: 0,
        yaw: 0,
        lookAt: null,
        ...folded,
      });
      v.update(t);
    }
    v.root.updateMatrixWorld(true);
    const hand = v.pivots.handR!.localToWorld(new THREE.Vector3(0.08, -0.16, 0));
    // From the front, his left, above in front, behind his shoulder and from his right.
    const from = [[-0.5, 0.35, 1.5], [1.5, 0.3, 0.6], [0.6, 1.4, 0.8], [1.3, 0.9, -0.5], [-1.5, 0.2, 0.3]] as const; // prettier-ignore
    from.forEach((d, col) => {
      near.position
        .fromArray(d)
        .multiplyScalar(Number(q.get('far') ?? 1))
        .add(hand);
      near.lookAt(hand);
      renderer.setViewport(col * w, innerHeight - (row + 1) * h, w, h);
      renderer.setScissor(col * w, innerHeight - (row + 1) * h, w, h);
      renderer.render(scene, near);
    });
    v.root.removeFromParent();
  });
}
document.title = 'ready';
/** &show=engine: Engine 1 beside the patrol SUV. &from=x,y,z &at=x,y,z place the camera. */
if (show === 'engine') {
  const { buildFireEngine } = await import('../render/fireEngine');
  const e = buildFireEngine(scene);
  e.lightMats!.red.emissiveIntensity = Number(q.get('lit') ?? 2);
  e.lightMats!.blue.emissiveIntensity = Number(q.get('lit') ?? 2) / 2;
  if (!q.has('solo')) {
    const g = new THREE.Group();
    g.position.set(3.4, 0, 0.6);
    scene.add(g);
    buildCar(
      { x: 0, y: 0, z: 0 },
      { color: 0x101216, police: true, headOn: true, type: 'patrolSuv', plate: 'HC-0012' },
      g,
    );
  }
  sun.position.set(5, 8, 7);
  const v3 = (s: string) => new THREE.Vector3(...(s.split(',').map(Number) as [number, number, number]));
  cam.position.copy(v3(q.get('from') ?? '7,2.6,9'));
  cam.lookAt(v3(q.get('look') ?? '0.8,1.2,0'));
  let n = 0;
  scene.traverse((o) => (n += ((o as THREE.Mesh).geometry?.attributes.position?.count ?? 0) / 3));
  renderer.shadowMap.enabled = true;
  renderer.render(scene, cam);
  document.title = `${Math.round(n)} triangles`;
}
/** &show=handling: things taken, held, used and put away, for a clip: `frameAt(0 to 10)`. */
if (show === 'handling') {
  scene.clear();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(1, 3, 2);
  scene.add(sun);
  type Say = Parameters<typeof posed>[0];
  /** From when, what they do. */
  const parts: [look: keyof typeof AS, x: number, acts: [from: number, pose: Say][]][] = [
    ['driver', -1.35, [[0, {}], [1, { hold: 'phone' }], [3, { hold: 'phoneEar', arms: 'call' }], [6.5, { hold: 'phone' }], [8, {}]]],
    ['helper', -0.45, [[0, {}], [1.5, { hold: 'phone' }], [3.5, { hold: 'phoneUp', arms: 'photo' }], [7, { hold: 'phone' }], [8.5, {}]]],
    ['bystander1', 0.45, [[0, {}], [1.2, { hold: 'hotDog' }], [5, { hold: 'hotDog', once: { do: 'offer', until: 6.2 } }], [6.2, { hold: 'hotDog' }], [8.6, {}]]],
    ['bystander2', 1.4, [[0, { hold: 'foodBag' }]]],
    // On the kerb, like the man in the drive-through call.
    ['driver', 2.35, [[0, { hold: 'foodBag', body: 'sitFloor' }]]],
  ]; // prettier-ignore
  const crew = parts.map(([look, x, acts]) => ({ v: createHumanView(AS[look]!, scene), x, acts }));
  const view = new THREE.PerspectiveCamera(20, innerWidth / innerHeight, 0.05, 30);
  view.position.set(0.5, 1.35, 6.6);
  view.lookAt(0.5, 0.78, 0);
  Object.assign(window, {
    frameAt(t: number) {
      for (const { v, x, acts } of crew) {
        const pose = acts.filter(([from]) => from <= t).at(-1)![1];
        // The one with the bag comes forward, stops, turns and goes back.
        const walks = pose.hold === 'foodBag' && !pose.body;
        const u = Math.min(1, Math.max(0, (t - 0.8) / 2.6));
        const w = Math.min(1, Math.max(0, (t - 5.6) / 2.6));
        const go = (k: number) => k * k * (3 - 2 * k);
        const z = walks ? -2 + 2.6 * (go(u) - go(w)) : 0;
        const yaw = walks ? Math.PI * go(Math.min(1, Math.max(0, (t - 4.7) / 0.8))) : 0;
        const { arms } = pose;
        v.root.position.set(x, 0, z);
        v.root.rotation.y = yaw;
        // In the arm while they stand, by its handles on the way.
        const hugs = !!pose.body || (walks && !((t > 0.8 && t < 3.2) || (t > 5.6 && t < 8)));
        v.carry.hold(hugs ? 'foodBagArm' : pose.hold);
        const folded = hugs ? ('hugBag' as const) : arms === 'call' ? arms : undefined;
        v.applyLivePose(posed({ ...pose, busy: hugs }, t), {
          t,
          x,
          z,
          yaw,
          lookAt: null,
          ...(folded ? { folded } : {}),
        });
        v.update(t);
      }
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, innerWidth, innerHeight);
      renderer.render(scene, view);
    },
  });
  document.title = 'ready';
}

/** &show=bags: people walking off, stopping and turning with a bag, from the right, ahead, behind and the left: `frameAt(0 to 6)`. &hug=1: groceries in the arm, standing still. */
if (show === 'bags') {
  scene.clear();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(1, 3, 2);
  scene.add(sun);
  const who = (['driver', 'bystander2', 'medic', 'medic', 'helper'] as const).map((look, i) => {
    const as = look === 'medic' ? { ...AS.driver!, top: 0x1f2f4a, bottom: 0x16202f, sex: i === 3 ? ('f' as const) : ('m' as const) } : AS[look]!; // prettier-ignore
    const v = createHumanView(as, scene);
    if (look === 'medic') v.carry.wear(['emsBack']);
    return {
      v,
      hold: q.get('hug') ? 'foodBagArm' : look === 'medic' ? 'jumpBag' : i === 4 ? 'laundryBag' : 'foodBag',
    };
  });
  const list = who.filter((_, i) => !q.get('only') || q.get('only')!.split(',').includes(String(i)));
  const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 40);
  for (const one of who) one.v.root.visible = list.includes(one);
  const hug = !!q.get('hug');
  const SIDES = ([[-1, 0], [0, 1], [0, -1], [1, 0]]).slice(0, Number(q.get('sides') ?? 4)); // prettier-ignore
  Object.assign(window, {
    frameAt(t: number) {
      renderer.setScissorTest(true);
      // Off at a walk (or a hurry, for the medics), a stop, a turn on the spot.
      const go = (k: number) => (hug ? 0 : Math.min(4, Math.max(0, k - 0.5)));
      const yaw = Math.PI * 0.9 * Math.min(1, Math.max(0, t - 5) / 0.7);
      list.forEach(({ v, hold }, i) => {
        const z = go(t) * (hold === 'jumpBag' ? 2.6 : 1.3);
        v.root.position.set(i * 100, 0, z);
        v.root.rotation.y = yaw;
        v.carry.hold(hold);
        v.applyLivePose(
          hold === 'jumpBag'
            ? medicPose('walk', t)
            : posed(
                hug
                  ? { hold: 'foodBag', arms: 'free', busy: true, body: i % 2 ? 'sit' : 'stand' }
                  : { hold, busy: false },
                t,
              ),
          {
            t,
            x: i * 100,
            z,
            yaw,
            lookAt: null,
            ...(hug ? { folded: 'hugBag' as const } : {}),
          },
        );
        v.update(t);
        SIDES.forEach(([x, dz], k) => {
          const [w, h] = [innerWidth / list.length, innerHeight / SIDES.length];
          renderer.setViewport(i * w, innerHeight - (k + 1) * h, w, h);
          renderer.setScissor(i * w, innerHeight - (k + 1) * h, w, h);
          cam.aspect = w / h;
          cam.updateProjectionMatrix();
          cam.position.set(i * 100 + x! * 4.8, 1, z + dz! * 4.8);
          cam.lookAt(i * 100, 0.7, z);
          renderer.render(scene, cam);
        });
      });
    },
  });
  document.title = 'ready';
}
