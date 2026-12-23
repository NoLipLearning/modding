// PREVIEW ONLY: a row of heads, each in its own state, for looking at the faces up close.
// /faces.html?show=moods|wear|hurt|crowd (add &faces=old for the flat stamped faces). `__at(t)` draws one moment.
import * as THREE from 'three';
import { POSES } from '@ci/sim';
import type { Face } from '@ci/sim';
import { performanceAt as samplePerformance, type Performance } from '../render/expression';
import { facesDrawn, lookFrom } from '../render/faceRig';
import { createHumanView, type HumanColors } from '../render/humanView';

const q = new URLSearchParams(location.search);
const show = q.get('show') ?? 'moods';
type One = {
  look?: Partial<HumanColors>;
  face?: Face;
  act?: Performance['name'];
  shot?: [number, number, number, number][];
  belly?: boolean;
  shock?: boolean;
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
  crowd: Array.from({ length: 24 }, () => ({})),
};
const set = SETS[show]!;
const cols = Math.min(6, set.length);
const rows = Math.ceil(set.length / cols);
const S = 300;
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
const head = new THREE.Vector3();
let hit = false;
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
    v.setFace(
      face,
      o.open ?? 0,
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
    cam.position.set(head.x + 0.05, head.y + 0.25, head.z + 2.5);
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
