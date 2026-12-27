// PREVIEW ONLY: what everybody wears, one person a cell, near or far, whole or shot.
// ?set=m|f|crew|rolled|street  &view=front|side|back  &near=chest|legs (close up)  &pose=agitated (any of POSES, or a stance such as sit; cuffed ones wear the cuffs)  &wound=1  &night=1  &n=6 (how many)  &from=0  &wear=gown,gownTop (put on over the rest)
import * as THREE from 'three';
import { BUILDS, OUTFITS } from '@ci/shared';
import { posed, POSES, rollLook, streetLook, type StageBody } from '@ci/sim';
import { CREW_LOOKS } from '../render/fireCrewKit';
import { createHumanView, type HumanColors } from '../render/humanView';
import { prebuild } from '../render/sculpt/body';
import { dressed } from './wardrobeLooks';

const q = new URLSearchParams(location.search);
const set = q.get('set') ?? 'm';
const view = q.get('view') ?? 'front';
const near = q.get('near');
const n = Number(q.get('n') ?? 9);
const from = Number(q.get('from') ?? 0);
const night = q.get('night') === '1';
const COATS = [0x47618a, 0x3f7f5a, 0xb8483a, 0x8a5a9a, 0xc9a24a, 0x4f8f9a, 0x7a7f88, 0x9a5a3a];
const PANTS = [0x2f4468, 0x2b2d33, 0x6a5238, 0x3b4a5a];
const all: HumanColors[] =
  set === 'crew'
    ? [
        { skin: 0xc59374, top: 0x1b2234, bottom: 0x1b2234, hair: 0x2a2018, vest: true, gloves: true },
        { skin: 0x8d5a3b, top: 0x1d2b4f, bottom: 0x1a2440, hair: 0x1a1410, vest: true },
        { skin: 0xc59374, top: 0xf2f4f6, bottom: 0x1b1f27, hair: 0x2a2018, gloves: true, outfit: 'medic' },
        ...CREW_LOOKS.slice(0, 3),
      ]
    : set === 'rolled'
      ? Array.from({ length: 40 }, (_, i) => rollLook(i, 'walker') as HumanColors)
      : set === 'street'
        ? Array.from({ length: 16 }, (_, i) => streetLook(i) as HumanColors)
        : set === 'calls'
          ? dressed()
          : OUTFITS.map((outfit, i) => ({
              ...(rollLook(40 + i, 'driver') as HumanColors),
              sex: set === 'f' ? ('f' as const) : ('m' as const),
              outfit,
              build: BUILDS[i % BUILDS.length],
              hat: undefined,
              glasses: false,
              ...(outfit === 'suit'
                ? { top: 0x4a5468, bottom: 0x4a5468 }
                : { top: COATS[i % COATS.length]!, bottom: PANTS[i % PANTS.length]! }),
            }));
// &outfit=robe,apron: only these.
const only = q.get('outfit')?.split(',');
const looks = all.filter((c) => !only || only.includes(c.outfit ?? 'tee')).slice(from, from + n);
const cols = Math.min(looks.length, Number(q.get('cols') ?? 6));
const rows = Math.ceil(looks.length / cols);
const W = Number(q.get('w') ?? 230);
const H = near ? W : Math.round(W * 1.75);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Number(q.get('dpr') ?? 1));
renderer.setSize(cols * W, rows * H);
renderer.setScissorTest(true);
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(night ? 0x141a2a : 0x9fb4c8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7078, night ? 0.35 : 1.5));
const sun = new THREE.DirectionalLight(0xfff2dd, night ? 0.9 : 2.4);
sun.castShadow = true;
sun.shadow.camera.left = sun.shadow.camera.bottom = -1.4;
sun.shadow.camera.right = sun.shadow.camera.top = 1.4;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const DIRS: Record<string, [number, number, number]> = {
  front: [0.35, 0.12, 1],
  side: [1, 0.12, 0.25],
  back: [-0.45, 0.15, -1],
};
const dir = new THREE.Vector3(...DIRS[view]!).normalize();
/** Any pose by name: one of POSES, or a stance the way a scene asks for it (`sit`, `squat`). */
const poseName = q.get('pose') ?? 'idle';
const pose =
  poseName in POSES
    ? POSES[poseName as keyof typeof POSES]
    : posed({ body: poseName as StageBody['body'], h: 0.45 }, 0.5);
const people = looks.map((c, i) => {
  while (prebuild(c)); // as the loading screen does
  const v = createHumanView(c, scene);
  v.root.position.set(i * 6, 0, 0);
  if (q.get('wear')) v.carry.wear(q.get('wear')!.split(','));
  v.setCuffs(poseName.startsWith('cuffed'));
  v.smoke.visible = poseName === 'smoke' || poseName === 'drag';
  v.applyPose(pose);
  v.root.updateMatrixWorld(true);
  if (q.get('wound')) {
    const at = v.probe('spine', { x: 0.07, y: 0.38, z: 0.6 }, { x: 0, y: 0, z: -1 }, 1).enter;
    v.update(1);
    v.carve('spine', at ?? { x: 0.07, y: 0.38, z: 0.13 }, 0.06, 11 + i);
    v.carve('hipL', { x: 0, y: -0.12, z: 0.12 }, 0.06, 51 + i);
    v.carve('shoulderR', { x: 0, y: -0.12, z: 0.09 }, 0.05, 71 + i);
  }
  return v;
});
const cam = new THREE.PerspectiveCamera(near ? 12 : 21, W / H, 0.1, 30);
let f = 0;
const frame = () => {
  people.forEach((v, i) => {
    v.applyPose(pose);
    v.update(8 + f / 60);
    const at = new THREE.Vector3(i * 6, near === 'chest' ? 1.02 : near === 'legs' ? 0.36 : 0.78, 0);
    cam.position.copy(at).addScaledVector(dir, Number(q.get('dist') ?? 4.4));
    cam.lookAt(at);
    sun.target.position.copy(at);
    sun.position.copy(at).add(new THREE.Vector3(2.5, 4, view === 'back' ? -4 : 4));
    for (const o of people) o.root.visible = o === v;
    const y = (rows - 1 - Math.floor(i / cols)) * H;
    renderer.setViewport((i % cols) * W, y, W, H);
    renderer.setScissor((i % cols) * W, y, W, H);
    renderer.render(scene, cam);
  });
  if (++f === 3) document.title = 'ready';
  if (f < 3) requestAnimationFrame(frame);
};
frame();
