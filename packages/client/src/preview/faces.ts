// PREVIEW ONLY: a row of heads, each in its own state, for looking at the faces up close.
// /faces.html?show=moods|wear|hurt|shot|guns|kinds|crowd (add &faces=old for the flat stamped faces). `__at(t)` draws one moment.
import * as THREE from 'three';
import { BODY_SCALE, HIT_PARTS, POSES } from '@ci/sim';
import type { SimEvent } from '@ci/shared';
import type { Face } from '@ci/sim';
import { performanceAt as samplePerformance, type Performance } from '../render/expression';
import { facesDrawn, lookFrom } from '../render/faceRig';
import { createGore } from '../render/gore';
import { createHumanView, type HumanColors } from '../render/humanView';
import { CREW_LOOKS } from '../render/fireCrewKit';

const q = new URLSearchParams(location.search);
const show = q.get('show') ?? 'moods';
type One = {
  look?: Partial<HumanColors>;
  face?: Face;
  act?: Performance['name'];
  shot?: [number, number, number, number][];
  belly?: boolean;
  shock?: boolean;
  /** Real rounds through the game's own gore: where on the head (as `shot`), with what, from which side. */
  rounds?: { x: number; y: number; gun?: 'shotgun' | 'rifle'; side?: number; at?: number }[];
  /** Talks all the time. */
  talk?: boolean;
  open?: number;
  /** Changes along the way: from this second on, this face. */
  cues?: [from: number, act: Performance['name'] | Face][];
  /** Hit (or tased) at this second. */
  jolt?: number;
  zap?: number;
};
const CALM = ['calm', 'nervous', 'drunk', 'hostile', 'pain', 'out'];
const HAIR = [0x3a2a1c, 0x8a6a40, 0x202020, 0xb0a898];
const SKIN = [0xd9a47c, 0x8d5a3b, 0xe8bf9c, 0x5a3a28];
const SETS: Record<string, One[]> = {
  moods: [
    ...(['calm', 'nervous', 'drunk', 'hostile', 'pain', 'out'] as const).map((face) => ({ face }) as One),
    ...(['pleading', 'disbelief', 'smug', 'sheepish', 'amused', 'sideeye'] as const).map(
      (act) => ({ act }) as unknown as One,
    ),
  ],
  wear: [
    { look: { hat: 'cap' } },
    { look: { hat: 'cap', glasses: true }, act: 'amused' as Performance['name'] },
    { look: { glasses: true, sex: 'f' }, face: 'hostile' },
    { look: { hat: 'headlamp', build: 'heavy' }, open: 3 },
    { look: { hat: 'hardhat' } as Partial<HumanColors>, face: 'pain' },
    { look: { old: true, glasses: true }, face: 'nervous' },
    { look: { hat: 'cap', sex: 'f' }, act: 'laughing' as Performance['name'] },
    { look: { hat: 'beanie', top: 0x334455 } },
    { look: { hat: 'visor', sex: 'f', glasses: true } },
    { look: { hat: 'beanie', sex: 'f', top: 0x774411 }, act: 'alarmed' as Performance['name'] },
    { look: { glasses: true, top: 0x993322 }, act: 'disbelief' as Performance['name'] },
    { look: { hat: 'hardhat', sex: 'f', top: 0x335577 }, face: 'hostile' },
  ],
  hurt: [
    { face: 'pain', shot: [[0.05, 0.14, 0.1, 0.035]] },
    { face: 'pain', shot: [[-0.06, 0.2, 0.09, 0.035]], look: { hat: 'cap' } },
    {
      face: 'pain',
      shot: [
        [0, 0.24, 0.1, 0.04],
        [0.05, 0.08, 0.1, 0.03],
      ],
    },
    { face: 'pain', belly: true },
    { face: 'pain', shock: true },
    {
      face: 'out',
      shot: [
        [0.02, 0.2, 0.1, 0.045],
        [-0.03, 0.12, -0.08, 0.08],
      ],
    },
  ],
  // Each one goes through changes, starting two seconds in: for judging how they move.
  film: [
    {
      cues: [
        [2, 'furious'],
        [3.2, 'calm'],
      ],
    },
    {
      cues: [
        [2, 'laughing'],
        [3.4, 'calm'],
      ],
    },
    {
      cues: [
        [2, 'terrified'],
        [3.2, 'calm'],
      ],
    },
    {
      cues: [
        [2, 'smug'],
        [3, 'disbelief'],
      ],
    },
    {
      cues: [
        [2, 'pain'],
        [3.6, 'out'],
      ],
      jolt: 2,
    },
    {
      cues: [
        [2, 'pain'],
        [3.6, 'calm'],
      ],
      zap: 2,
    },
  ],
  // Shot at one second, then the face goes on moving: does the wound stay on the skin and the picture round it?
  shot: [
    { rounds: [{ x: 0.06, y: 0.12 }], talk: true, cues: [[2, 'furious']] },
    { rounds: [{ x: -0.06, y: 0.176 }], talk: true, cues: [[2, 'terrified']] },
    { rounds: [{ x: 0, y: 0.07 }], talk: true, cues: [[2, 'laughing']] },
    { rounds: [{ x: 0.02, y: 0.25 }], talk: true, cues: [[2, 'disbelief']] },
    { rounds: [{ x: 0.03, y: 0.03 }], talk: true, look: { old: true }, cues: [[2, 'furious']] },
    { rounds: [{ x: 0, y: 0.13 }], talk: true, cues: [[2, 'pleading']] },
    { rounds: [{ x: 0.06, y: 0.15, side: 1.2 }], talk: true, look: { hat: 'cap' }, cues: [[2, 'alarmed']] },
    { rounds: [{ x: 0.05, y: 0.1, side: -0.9 }], talk: true, look: { glasses: true }, cues: [[2, 'smug']] },
    { rounds: [{ x: -0.05, y: 0.175 }], look: { glasses: true }, talk: true, cues: [[2, 'terrified']] },
    {
      rounds: [
        { x: 0.06, y: 0.12 },
        { x: -0.05, y: 0.07, at: 1.5 },
        { x: 0, y: 0.24, at: 2 },
      ],
      talk: true,
      cues: [[2, 'furious']],
    },
    {
      rounds: [{ x: 0.03, y: 0.14 }],
      cues: [
        [1, 'pain'],
        [2.5, 'out'],
      ],
    },
    { rounds: [{ x: 0, y: 0.07, side: Math.PI }], talk: true, cues: [[2, 'furious']] },
  ],
  guns: [
    { rounds: [{ x: 0.05, y: 0.14, gun: 'shotgun' }], talk: true, cues: [[2, 'furious']] },
    { rounds: [{ x: 0, y: 0.08, gun: 'shotgun' }], talk: true, cues: [[2, 'terrified']] },
    {
      rounds: [{ x: -0.04, y: 0.22, gun: 'shotgun' }],
      look: { hat: 'cap' },
      cues: [
        [1, 'pain'],
        [2.5, 'out'],
      ],
    },
    { rounds: [{ x: 0.05, y: 0.14, gun: 'rifle' }], talk: true, cues: [[2, 'laughing']] },
    { rounds: [{ x: 0, y: 0.08, gun: 'rifle' }], talk: true, cues: [[2, 'furious']] },
    {
      rounds: [{ x: -0.04, y: 0.22, gun: 'rifle' }],
      cues: [
        [1, 'pain'],
        [2.5, 'out'],
      ],
    },
  ],
  // The same wounds on everybody else: masks, big heads, the crews and the officer.
  kinds: [
    { look: { hat: 'skiMask' }, rounds: [{ x: 0, y: 0.07 }], talk: true },
    { look: { hat: 'skiMask' }, rounds: [{ x: 0.05, y: 0.14, gun: 'shotgun' }], talk: true },
    { look: { big: true }, rounds: [{ x: 0.06, y: 0.12 }], talk: true },
    { look: { big: true }, rounds: [{ x: 0, y: 0.08, gun: 'rifle' }], talk: true },
    { look: { big: true, sex: 'f' }, rounds: [{ x: 0, y: 0.07 }], talk: true },
    { look: CREW_LOOKS[0]!, rounds: [{ x: 0.05, y: 0.14, gun: 'shotgun' }], talk: true },
    {
      look: CREW_LOOKS[1]!,
      rounds: [
        { x: 0, y: 0.07 },
        { x: 0.02, y: 0.27, at: 1.5 },
      ],
      talk: true,
    },
    { look: { skin: 0xc59374, top: 0x26375a, hair: 0x2a2018 }, rounds: [{ x: -0.05, y: 0.13 }], talk: true },
    {
      look: { skin: 0x7a5038, top: 0x26375a, hair: 0x0f0c0a },
      rounds: [{ x: 0, y: 0.08, gun: 'shotgun' }],
      talk: true,
    },
    {
      look: { skin: 0x8d5a3b, top: 0x1d2b4f, hair: 0x1a1410, vest: true },
      rounds: [{ x: -0.04, y: 0.2, gun: 'rifle' }],
      talk: true,
    },
    {
      look: { skin: 0xc59374, top: 0x1b2234, hair: 0x2a2018, vest: true },
      rounds: [{ x: 0.05, y: 0.12 }],
      talk: true,
    },
    {
      look: { hairdo: 'long', sex: 'f', old: true },
      rounds: [{ x: -0.05, y: 0.13, gun: 'rifle' }],
      talk: true,
    },
  ],
  crowd: Array.from({ length: 24 }, () => ({})),
};
const only = q.get('only')?.split(',').map(Number);
const set = SETS[show]!.filter((_, i) => !only || only.includes(i));
const cols = Math.min(6, set.length);
const rows = Math.ceil(set.length / cols);
const S = Number(q.get('size') ?? 300);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(cols * S, rows * S);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x56687a);
scene.add(new THREE.HemisphereLight(0xffffff, 0x4a5058, 1.6));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
sun.position.set(2, 4, 6);
scene.add(sun);
const cam = new THREE.PerspectiveCamera(20, 1, 0.05, 60);
const people = set.map((o, i) => {
  const v = createHumanView(
    {
      skin: SKIN[i % 4]!,
      top: 0x5a6a8a + i * 0x050301,
      bottom: 0x2a3550,
      hair: HAIR[(i >> 1) % 4]!,
      sex: i % 3 === 2 ? 'f' : 'm',
      ...o.look,
    } as HumanColors,
    scene,
  );
  v.root.position.set((i % 6) * 3, 0, -Math.floor(i / 6) * 3);
  v.root.rotation.y = 0.25;
  return v;
});
const gore = createGore(scene, () => 1);
const spec = HIT_PARTS[0]!;
/** One round into the head where the sim would report it: on the round hit zone, seen from `side`. */
const shoot = (v: (typeof people)[number], r: NonNullable<One['rounds']>[number], t: number) => {
  v.root.updateMatrixWorld(true);
  const pivot = v.pivots[spec.pivot]!;
  const side = r.side ?? 0;
  const out = new THREE.Vector3(Math.sin(side), 0.05, Math.cos(side)).normalize();
  const mid = new THREE.Vector3(side ? 0 : r.x, r.y, side ? 0 : 0.02).multiplyScalar(v.head.scale.x);
  const p = pivot.localToWorld(mid.addScaledVector(out, spec.r));
  const n = out.clone().transformDirection(pivot.matrixWorld);
  const at = pivot.worldToLocal(p.clone()).multiplyScalar(BODY_SCALE);
  gore.applyEvent(
    {
      t,
      type: 'shot',
      by: 'officer',
      weapon: 'pistol',
      ...(r.gun ? { gun: r.gun } : {}),
      o: { x: p.x + n.x * 4, y: p.y, z: p.z + n.z * 4 },
      dir: { x: -n.x, y: -n.y, z: -n.z },
      hit: {
        kind: 'driver',
        zone: spec.zone,
        part: 0,
        local: { x: at.x, y: at.y, z: at.z },
        p: { x: p.x, y: p.y, z: p.z },
        n: { x: n.x, y: n.y, z: n.z },
      },
    } as unknown as SimEvent,
    v,
    true,
  );
};
const head = new THREE.Vector3();
let hit = false;
const fired = new Set<object>();
const pose = (t: number) => {
  lookFrom(cam);
  scene.updateMatrixWorld();
  people.forEach((v, i) => {
    const o = set[i]!;
    v.applyPose(POSES.idle);
    v.update(t);
    if (show === 'crowd') return;
    const cue = o.cues?.filter(([from]) => from <= t).at(-1);
    const act = cue && !CALM.includes(cue[1]) ? (cue[1] as Performance['name']) : o.act;
    const face = cue ? (CALM.includes(cue[1]) ? (cue[1] as Face) : undefined) : o.face;
    if (o.jolt && t >= o.jolt && t - o.jolt < 1 / 31) v.jolt(t, 1, 0, -1);
    for (const r of o.rounds ?? [])
      if (t >= (r.at ?? 1) && !fired.has(r)) {
        fired.add(r);
        shoot(v, r, t);
      }
    v.setFace(
      face,
      o.talk ? Math.round(1.5 + 1.5 * Math.sin(t * 17 + i)) : (o.open ?? 0),
      0,
      act
        ? samplePerformance(
            { name: act, from: cue?.[0] ?? 0, until: 99 },
            Math.max(t, (cue?.[0] ?? 0) + (cue ? 0 : 1)),
          )
        : undefined,
      { shock: !!o.shock || (!!o.zap && t > o.zap && t < o.zap + 1.4) },
    );
  });
  gore.update(1 / 30);
  if (t >= 1 && !hit) {
    hit = true;
    people.forEach((v, i) => {
      for (const [x, y, z, r] of set[i]!.shot ?? [])
        v.carve('neck', new THREE.Vector3(x, y, z).multiplyScalar(q.has('raw') ? 1 : 2), r, 7 + i);
      if (set[i]!.belly) v.carve('spine', new THREE.Vector3(0, 0.2, 0.12), 0.05, 5);
    });
  }
};
const draw = () => {
  renderer.setScissorTest(true);
  people.forEach((v, i) => {
    v.pivots.neck!.getWorldPosition(head);
    const x = (i % cols) * S;
    const y = (rows - 1 - Math.floor(i / cols)) * S;
    renderer.setViewport(x, y, S, S);
    renderer.setScissor(x, y, S, S);
    cam.position.set(head.x + Number(q.get('side') ?? 0.05), head.y + 0.25, head.z + 2.5);
    cam.lookAt(head.x, head.y + 0.24, head.z);
    renderer.render(scene, cam);
  });
};
let now = 0;
/** Plays on to `t` (30 a second) and draws it. */
const at = (t: number) => {
  while (now < t) pose((now += 1 / 30));
  draw();
  return facesDrawn();
};
Object.assign(window, {
  __at: at,
  __time: (n: number) => {
    const a = performance.now();
    for (let i = 0; i < n; i++) pose((now += 1 / 60));
    return (performance.now() - a) / n;
  },
});
at(0.1);
document.title = 'ready';
if (!q.has('still')) {
  const go = () => {
    at(now + 1 / 60);
    requestAnimationFrame(go);
  };
  go();
}
