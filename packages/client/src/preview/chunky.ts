// PREVIEW ONLY: a line-up of people in the current or the chunky body, for before/after pictures.
import * as THREE from 'three';
import { POSES, rollLook } from '@ci/sim';
import { createHumanView, type HumanColors } from '../render/humanView';
import { tl80Opt } from '../render/outfitKit';

const q = new URLSearchParams(location.search);
const wound = q.get('wound') === '1';
const close = q.get('close') === '1';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(2);
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4c8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7078, 1.5));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
sun.position.set(2.5, 5, 6);
scene.add(sun);
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.MeshLambertMaterial({ color: 0x77808a }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const officer: HumanColors = { skin: 0xd9a47c, top: 0x1d2b4f, bottom: 0x1a2440, hair: 0x3a2a1c, vest: true };
const tl80: HumanColors = {
  skin: 0xd9a384,
  top: 0x6f7780,
  bottom: 0x4a5058,
  hair: 0x7a5a3c,
  outfit: 'uniform',
  hat: 'peaked',
  facial: true,
  build: 'stocky',
};
const seeds = close ? [3, 9, 12] : [1, 2, 3, 4, 9, 12];
const looks: HumanColors[] = [
  ...(q.get('tl80') === 'detail'
    ? [tl80, tl80, tl80]
    : q.get('tl80')
      ? [tl80, { ...tl80, hat: undefined }, officer]
      : close
        ? []
        : [officer]),
  ...(q.get('tl80') ? [] : seeds.map((s) => rollLook(s, 'driver') as HumanColors)),
];
const gap = close ? 0.9 : 1.0;
const views = looks.map((c, i) => {
  if (q.get('tl80') === 'detail') tl80Opt.detail = ((i % 3) + 1) as 1 | 2 | 3;
  const v = createHumanView(c, scene);
  v.root.position.x = (i - (looks.length - 1) / 2) * gap;
  v.root.rotation.y = (i - (looks.length - 1) / 2) * -0.12;
  v.applyPose(i % 3 === 1 ? POSES.agitated : POSES.idle);
  if (q.get('mood'))
    v.setFace((['calm', 'nervous', 'drunk', 'hostile', 'calm', 'pain', 'out'] as const)[i % 7] as never);
  return v;
});
if (wound)
  views.forEach((v, i) => {
    v.carve('spine', { x: 0.07, y: 0.38, z: 0.13 }, 0.075, 11 + i);
    if (i % 2 === 0) v.carve('neck', { x: -0.05, y: 0.2, z: 0.1 }, 0.05, 31 + i);
    if (i % 2 === 1) v.carve('hipL', { x: 0, y: -0.2, z: 0.08 }, 0.07, 51 + i);
    v.carve('shoulderR', { x: 0, y: -0.15, z: 0.05 }, 0.055, 71 + i);
  });
const cam = new THREE.PerspectiveCamera(close ? 26 : 30, innerWidth / innerHeight, 0.1, 100);
cam.position.set(0, close ? 1.35 : 1.15, close ? 5 : 6.4);
cam.lookAt(0, close ? 1.2 : 0.92, 0);
let n = 0;
const frame = () => {
  for (const v of views) v.update(100 + n / 60);
  renderer.render(scene, cam);
  if (++n === 30) document.title = 'ready';
  requestAnimationFrame(frame);
};
frame();
