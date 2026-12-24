// PREVIEW ONLY: the K9 in its poses, for pictures before it goes in the game.
import * as THREE from 'three';
import { POSES } from '@ci/sim';
import { createHumanView, type HumanColors } from '../render/humanView';
import { createDogView, type DogMode } from '../render/dogView';

const q = new URLSearchParams(location.search);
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

const dogs: ReturnType<typeof createDogView>[] = [];
const views: { update(t: number): void }[] = [];
/** ?shot=1&at=0.3: hit in the head, the ribs, a leg (and up again, limping) and by a car, this long ago. */
const shot = q.get('shot') === '1';
const modes: DogMode[] = close
  ? ['stand']
  : shot
    ? ['stand', 'walk', 'stand', 'walk']
    : ['stand', 'sniff', 'sit', 'walk'];
modes.forEach((m, i) => {
  const d = createDogView(scene);
  d.root.position.x = (i - (modes.length - 1) / 2) * 1.3;
  d.root.rotation.y = close ? 0.9 : 1.2;
  d.update(m === 'walk' ? 0.12 : 1.0, m);
  if (shot) dogs.push(d);
});
const SHOTS = [
  ['head', 'gun', -0.06, 0.66, 0.5],
  ['body', 'rifle', -0.14, 0.42, 0],
  ['leg0', 'gun', -0.09, 0.2, 0.18],
  ['body', 'car', -0.14, 0.4, 0],
] as const;
/** He is loaded by now: every frame of it from the shot to `at`, or one after another (?film=1). */
const film = q.get('film') === '1';
let filmed = 10;
const how = (i: number, t: number): DogMode => (i !== 2 ? 'dead' : t < 11.1 ? 'down' : 'stand');
function next(): void {
  filmed += 1 / 30;
  dogs.forEach((d, i) => {
    // The one with the bad leg goes off for the car.
    const off = i === 2 ? Math.max(0, filmed - 11.9) * 1.1 : 0;
    d.update(filmed, off ? 'walk' : how(i, filmed), {
      x: (i - 1.5) * 1.3 + off * 0.93,
      z: off * 0.36,
      yaw: 1.2,
    });
  });
  renderer.render(scene, camera);
}
Object.assign(window, { __next: next });
function shoot(): void {
  const at = film ? 0 : Number(q.get('at') ?? 4);
  dogs.forEach((d, i) => {
    const x = (i - 1.5) * 1.3;
    const place = { x, z: 0, yaw: 1.2 };
    const [part, by, px, y, pz] = SHOTS[i]!;
    const [s, c] = [Math.sin(1.2), Math.cos(1.2)];
    for (let k = 0; k < 20; k++) d.update(9 + k / 20, 'stand', place);
    const p = { x: x + px * c + pz * s, y, z: -px * s + pz * c };
    d.hit({
      t: 10,
      type: 'k9Hit',
      by,
      from: 'officer',
      dead: i !== 2,
      part,
      p,
      dir: { x: -0.3, y: 0, z: -0.95 },
    });
    for (let t = 10; t <= 10 + at; t += 1 / 30) d.update(t, how(i, t), place);
  });
}
if (!close && !shot) {
  const handler: HumanColors = {
    skin: 0x8d5a3b,
    top: 0x1d2b4f,
    bottom: 0x1a2440,
    hair: 0x1a1410,
    vest: true,
  };
  const h = createHumanView(handler, scene);
  h.root.position.set(-2.9, 0, -0.3);
  h.root.rotation.y = 0.5;
  h.applyPose(POSES.idle);
  h.gun.visible = h.phone.visible = h.knife.visible = false;
  views.push(h);
}
const camera = new THREE.PerspectiveCamera(close ? 30 : 32, innerWidth / innerHeight, 0.05, 100);
if (close) {
  camera.position.set(1.6, 1.0, 2.4);
  camera.lookAt(0, 0.45, 0.1);
} else {
  camera.position.set(0, 1.5, 6.5);
  camera.lookAt(-0.5, 0.55, 0);
}
if (shot) {
  camera.fov = 42;
  camera.updateProjectionMatrix();
  camera.position.set(-0.2, 1.9, 5);
  camera.lookAt(-0.2, 0.45, 0);
}
let n = 0;
const frame = () => {
  for (const v of views) v.update(100 + n / 60);
  renderer.render(scene, camera);
  if (shot && n === 24) shoot();
  if (++n === 30) document.title = 'ready';
  if (!film || n < 31) requestAnimationFrame(frame);
};
frame();
