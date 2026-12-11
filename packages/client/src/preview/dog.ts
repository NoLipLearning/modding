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

const views: { update(t: number): void }[] = [];
const modes: DogMode[] = close ? ['stand'] : ['stand', 'sniff', 'sit', 'walk'];
modes.forEach((m, i) => {
  const d = createDogView(scene);
  d.root.position.x = (i - (modes.length - 1) / 2) * 1.3;
  d.root.rotation.y = close ? 0.9 : 1.2;
  d.update(m === 'walk' ? 0.12 : 1.0, m);
});
if (!close) {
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
let n = 0;
const frame = () => {
  for (const v of views) v.update(100 + n / 60);
  renderer.render(scene, camera);
  if (++n === 30) document.title = 'ready';
  requestAnimationFrame(frame);
};
frame();
