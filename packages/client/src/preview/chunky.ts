// PREVIEW ONLY: a line-up of people in the current or the chunky body, for before/after pictures.
import * as THREE from 'three';
import { BUILDS, HATS, OUTFITS } from '@ci/shared';
import { POSES, rollLook } from '@ci/sim';
import { createHumanView, type HumanColors } from '../render/humanView';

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
const seeds = close ? [3, 9, 12] : [1, 2, 3, 4, 9, 12];
const looks: HumanColors[] = [
  ...(close ? [] : [officer]),
  ...seeds.map((s) => {
    const l = rollLook(s, 'driver') as HumanColors;
    const sex = q.get('sex');
    if (sex === 'm' || sex === 'f') l.sex = sex;
    else if (sex === 'mix') l.sex = seeds.indexOf(s) % 2 ? 'm' : 'f';
    return l;
  }),
];
// ?outfits=m|f: every outfit once (half of them with a hat, builds in turn), to check for odd bits.
const every = q.get('outfits');
const half = q.get('half') === '2' ? 6 : 0;
if (every === 'm' || every === 'f') {
  looks.length = 0;
  OUTFITS.slice(half, half + 6).forEach((outfit, i) => {
    const l = rollLook(40 + i + half, 'driver') as HumanColors;
    l.sex = every;
    l.outfit = outfit;
    l.build = BUILDS[(i + half) % BUILDS.length];
    l.hat = (i + half) % 2 ? HATS[((i + half) >> 1) % HATS.length] : undefined;
    l.glasses = (i + half) % 3 === 0;
    looks.push(l);
  });
}
const gap = close ? 0.9 : 1.0;
if (q.get('bare')) for (const l of looks) l.barefoot = true;
if (q.get('big')) for (const l of looks) l.big = true;
const views = looks.map((c, i) => {
  const v = createHumanView(c, scene);
  v.root.position.x = (i - (looks.length - 1) / 2) * gap;
  v.root.rotation.y = (i - (looks.length - 1) / 2) * -0.12 + (q.get('side') === '1' ? 1.2 : 0);
  v.applyPose(i % 3 === 1 && !every ? POSES.agitated : POSES.idle);
  if (q.get('mood'))
    v.setFace((['calm', 'nervous', 'drunk', 'hostile', 'calm', 'pain', 'out'] as const)[i % 7] as never);
  return v;
});
if (wound)
  views.forEach((v, i) => {
    // Like the game: find the real skin along the shot (a woman's chest stands further out).
    const chest = v.probe('spine', { x: 0.07, y: 0.38, z: 0.6 }, { x: 0, y: 0, z: -1 }, 1).enter;
    v.carve('spine', chest ?? { x: 0.07, y: 0.38, z: 0.13 }, 0.075, 11 + i);
    const belly = v.probe('spine', { x: -0.05, y: 0.12, z: 0.6 }, { x: 0, y: 0, z: -1 }, 1).enter;
    if (belly && i % 2 === 1) v.carve('spine', belly, 0.06, 91 + i);
    if (i % 2 === 0) v.carve('neck', { x: -0.05, y: 0.2, z: 0.1 }, 0.05, 31 + i);
    if (i % 2 === 1) v.carve('hipL', { x: 0, y: -0.2, z: 0.08 }, 0.07, 51 + i);
    v.carve('shoulderR', { x: 0, y: -0.15, z: 0.05 }, 0.055, 71 + i);
  });
// ?swap=1: shot first, then turned into big heads (the wounds must come along).
if (q.get('swap')) views.forEach((v) => v.setBig(true));
const cam = new THREE.PerspectiveCamera(close ? 26 : 30, innerWidth / innerHeight, 0.1, 100);
cam.position.set(0, close ? 1.35 : 1.15, close ? 5 : 6.4);
cam.lookAt(0, close ? 1.2 : 0.92, 0);
if (q.get('feet')) {
  cam.fov = 7.5;
  cam.updateProjectionMatrix();
  cam.position.set(2.6, 1.9, 6);
  cam.lookAt(Number(q.get('feet')) - 1, 0.13, 0);
}
let n = 0;
const frame = () => {
  views.forEach((v, i) => {
    // Posed afresh each frame, like the game does: the live face adds its head moves on top.
    v.applyPose(i % 3 === 1 && !every ? POSES.agitated : POSES.idle);
    v.update(100 + n / 60);
  });
  renderer.render(scene, cam);
  if (++n === 30) document.title = 'ready';
  requestAnimationFrame(frame);
};
frame();
