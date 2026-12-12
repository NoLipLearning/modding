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
const rows = [STREET_PROPS.slice(0, 7), STREET_PROPS.slice(7)];
void Promise.all(
  rows.flatMap((row, r) =>
    row.map(async (name, i) => {
      const m = await loadStreetProp(name, 4);
      if (!m) return;
      m.position.set((i - 3) * 3.0, 0, r * 4 - 2);
      m.rotation.y = name === 'traffic_light' ? Math.PI / 2 : -0.35;
      if (name === 'traffic_light') m.position.x += 2;
      scene.add(m);
    }),
  ),
).then(() => {
  renderer.render(scene, cam);
  (window as unknown as { done: boolean }).done = true;
});
