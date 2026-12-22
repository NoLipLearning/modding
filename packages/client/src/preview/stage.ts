// PREVIEW ONLY: everything a call's `stage` can use, in rows, with its name (docs/staging.md).
// /stage.html?show=people|holds|wears|pieces, and &turn=<radians> to walk round them.
import * as THREE from 'three';
import { ARMS, BODIES, GESTURES } from '@ci/shared';
import { posed, rollLook, type StageBody } from '@ci/sim';
import { HOLD_KINDS, WEAR_KINDS } from '../render/carryKit';
import { createHumanView, type HumanColors } from '../render/humanView';
import { buildSet, SET_KINDS } from '../render/setKit';

const q = new URLSearchParams(location.search);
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

type Shown = { name: string; pose?: Partial<StageBody>; wear?: string; piece?: string };
const LISTS: Record<string, Shown[]> = {
  people: [
    ...BODIES.map((body) => ({ name: body, pose: { body, ...(body === 'sit' ? { h: 0.45 } : {}) } })),
    { name: 'sit h 0.75', pose: { body: 'sit' as const, h: 0.75, hold: 'glass' } },
    ...ARMS.map((arms) => ({ name: arms, pose: { arms, ...(arms === 'drink' ? { hold: 'glass' } : {}) } })),
    ...GESTURES.map((g) => ({ name: g, pose: { once: { do: g, until: 9 } } })),
  ],
  holds: HOLD_KINDS.map((hold) => ({ name: hold, pose: { hold } })),
  wears: WEAR_KINDS.map((wear) => ({ name: wear, pose: {}, wear })),
  pieces: SET_KINDS.map((piece) => ({ name: piece, piece })),
};
const list = LISTS[show] ?? [];
const small = show === 'pieces';
const per = Math.min(list.length, small ? 6 : 8);
const gap = small ? 1.3 : 1.35;
const rows = Math.ceil(list.length / per);
const cam = new THREE.PerspectiveCamera(26, innerWidth / innerHeight, 0.1, 100);
const wide = (per * gap) / 2 / Math.tan((13 * Math.PI) / 180) / cam.aspect;
const tall = (rows * (small ? 1.1 : 2.1)) / 2 / Math.tan((13 * Math.PI) / 180);
const far = Math.max(wide, tall) + 1;
const depth = small ? 1.6 : 4.6;
const mid = ((rows - 1) / 2) * -depth;
cam.position.set(0, far * 0.55, mid + far);
cam.lookAt(0, small ? 0.2 : 0.6, mid);
cam.updateMatrixWorld();
list.forEach((s, i) => {
  const x = ((i % per) - (per - 1) / 2) * gap;
  const z = -Math.floor(i / per) * depth;
  if (s.piece) {
    const g = buildSet(s.piece)!.group;
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    scene.add(g);
  } else {
    const v = createHumanView(rollLook(i + 3, 'civ:sheet') as HumanColors, scene);
    v.root.position.set(x, 0, z);
    v.root.rotation.y = turn;
    v.applyPose(posed(s.pose!, 0.5));
    v.carry.hold(s.pose?.hold);
    v.carry.wear(s.wear ? [s.wear] : undefined);
    for (let n = 0; n < 4; n++) v.update(100 + n / 30);
  }
  const at = new THREE.Vector3(x, 0, z + (small ? 0.5 : 0.65)).project(cam);
  const l = document.createElement('div');
  l.className = 'l';
  l.textContent = s.name;
  l.style.left = `${((at.x + 1) / 2) * innerWidth}px`;
  l.style.top = `${((1 - at.y) / 2) * innerHeight}px`;
  document.body.append(l);
});
renderer.render(scene, cam);
document.title = 'ready';
