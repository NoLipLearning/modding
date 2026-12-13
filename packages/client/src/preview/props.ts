// PREVIEW ONLY: a line-up of the Blender street props (public/models/street), for pictures.
import * as THREE from 'three';
import { STREET_PROPS, loadStreetProp } from '../render/assets';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(2);
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4c8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7078, 1.6));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
sun.position.set(-3, 8, 6);
scene.add(sun);
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshLambertMaterial({ color: 0x8a9098 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
const cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 100);
cam.position.set(0, 6, 22);
cam.lookAt(0, 0.9, 0);
const batch = new URLSearchParams(location.search).get('batch');
const batches = (await (await fetch('models/street/batches.json')).json()) as Record<string, string[]>;
// ?names=a,b,c shows just those props (close-ups); ?batch=x shows a whole batch.
const pick = new URLSearchParams(location.search).get('names');
const names = pick ? pick.split(',') : batch ? (batches[batch] ?? []) : [...STREET_PROPS];
const per = Math.ceil(Math.sqrt(names.length * 1.6));
const gap =
  Number(new URLSearchParams(location.search).get('gap')) ||
  (batch === '6-vehicles' ? 7 : batch === 'town-infill' ? 6.5 : 3);
cam.position.set(0, gap * 2.2, gap * (per + 1.5));
cam.lookAt(0, 0.6, 0);
void Promise.all(
  names.map(async (name, i) => {
    const m = await loadStreetProp(name, 4);
    if (!m) return;
    const r = Math.floor(i / per);
    m.position.set(
      ((i % per) - (per - 1) / 2) * gap,
      0,
      (r - Math.floor((names.length - 1) / per) / 2) * gap,
    );
    m.rotation.y = -0.4;
    scene.add(m);
  }),
).then(() => {
  renderer.render(scene, cam);
  (window as unknown as { done: boolean }).done = true;
});
