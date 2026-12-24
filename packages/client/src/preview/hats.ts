// PREVIEW ONLY: every hat on every head of hair, close up, to look for hair (or skin) coming through.
// ?set=m|f|big|old|crew|worn  &view=front|side|back|top  &hat=cap (one hat, all heads)
import * as THREE from 'three';
import { HAIRDOS, HATS, type Hairdo, type Hat, type Sex } from '@ci/shared';
import { POSES } from '@ci/sim';
import { createHumanView, type HumanColors } from '../render/humanView';
import { CREW_LOOKS } from '../render/fireCrewKit';
import { variantFor } from '../render/sculpt';

const q = new URLSearchParams(location.search);
const set = q.get('set') ?? 'm';
const view = q.get('view') ?? 'side';
const SKINS = [0xe0b896, 0x8a5a3c, 0xc59374, 0x5c3a26, 0xf0c8a8, 0xa8775a, 0x6e4630, 0xd1a07e, 0x9a6a4a];
const HAIRS = [0x8a6a3a, 0x3b2618, 0xa8522a, 0x5a3a22, 0xc9a35a];
type Cell = { c: HumanColors; wear?: string[] };
const person = (i: number, hairdo: Hairdo, sex: Sex, more: Partial<HumanColors> = {}): HumanColors => ({
  skin: SKINS[i % SKINS.length]!,
  top: 0x47618a + i * 40,
  bottom: 0x2b3448,
  hair: HAIRS[i % HAIRS.length]!,
  hairdo,
  sex,
  ...more,
});
const hats = (q.get('hat') ? [q.get('hat')] : [...HATS]) as Hat[];
/** One look for each of the big heads. */
function bigLooks(hat: Hat): Cell[] {
  const found = new Map<string, HumanColors>();
  for (let i = 0; i < 400 && found.size < 6; i++) {
    const c = person(i, HAIRDOS[i % HAIRDOS.length]!, i % 3 ? 'm' : 'f', {
      big: true,
      hat,
      glasses: i % 2 === 0,
    });
    const kind = variantFor(c).big!;
    if (!found.has(kind)) found.set(kind, c);
  }
  return [...found.values()].map((c) => ({ c }));
}
const WORN = [
  'headphones',
  'headlamp',
  'neckBrace',
  'lanyard',
  'napkinCollar',
  'backpack',
  'airTank',
  'bikeLock',
  'waistGrip',
  'gownTop',
  'gown',
];
const rows: Cell[][] =
  set === 'big'
    ? hats.map(bigLooks)
    : set === 'crew'
      ? [CREW_LOOKS.slice(0, 6).map((c) => ({ c })), CREW_LOOKS.slice(6).map((c) => ({ c }))]
      : set === 'worn'
        ? WORN.map((w) =>
            (['bald', 'short', 'curly', 'long', 'curly', 'set', 'bun'] as const).map((h, i) => ({
              c: person(i, h, i < 3 ? 'm' : 'f', {
                build: (['slim', 'average', 'heavy', 'stocky'] as const)[i % 4],
              }),
              wear: [w],
            })),
          )
        : hats.map((hat) =>
            HAIRDOS.map((h, i) => ({
              c: person(i, h, set === 'm' ? 'm' : 'f', {
                hat: q.get('bare') ? undefined : hat,
                glasses: i % 2 === 0,
                ...(set === 'old' ? { old: true } : {}),
              }),
            })),
          );

const cols = Math.max(...rows.map((r) => r.length));
const S = Number(q.get('cell') ?? 190);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Number(q.get('dpr') ?? 1));
renderer.setSize(cols * S, rows.length * S);
renderer.setScissorTest(true);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4c8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7078, 1.5));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
scene.add(sun, sun.target);
const DIRS: Record<string, [number, number, number]> = {
  front: [0.35, 0.12, 1],
  side: [1, 0.12, 0.25],
  back: [-0.5, 0.3, -1],
  top: [0.3, 1, 0.6],
};
const dir = new THREE.Vector3(...DIRS[view]!).normalize();
const far = set === 'worn' ? 1.35 : 1;
const cells = rows.flatMap((r, j) =>
  r.map(({ c, wear }, i) => {
    const v = createHumanView(c, scene);
    v.root.position.set(i * 6, 0, j * 6);
    v.applyPose(POSES.idle);
    if (wear) v.carry.wear(wear);
    v.update(1);
    v.root.updateMatrixWorld(true);
    const at = v.pivots.neck!.localToWorld(new THREE.Vector3(0, wear ? 0.2 : 0.42, 0));
    return { v, i, j, at };
  }),
);
const cam = new THREE.PerspectiveCamera(14, 1, 0.1, 30);
let n = 0;
const frame = () => {
  for (const { v, i, j, at } of cells) {
    v.applyPose(POSES.idle);
    v.update(1 + n / 60);
    cam.position.copy(at).addScaledVector(dir, (set === 'big' ? 6 : 4.3) * far);
    cam.lookAt(at);
    sun.target.position.copy(at);
    sun.position.copy(at).add(new THREE.Vector3(2.5, 4, 5));
    for (const o of cells) o.v.root.visible = o.v === v;
    const y = (rows.length - 1 - j) * S;
    renderer.setViewport(i * S, y, S, S);
    renderer.setScissor(i * S, y, S, S);
    renderer.render(scene, cam);
  }
  if (++n === 3) document.title = 'ready';
  if (n < 3) requestAnimationFrame(frame);
};
frame();
