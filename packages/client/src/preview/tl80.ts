// PREVIEW ONLY: TL80's truck lifting a dumpster, as a strip of frames (?lift=0..1 for one frame, ?strip=1 for six).
import * as THREE from 'three';
import { buildTl80Truck } from '../render/tl80Truck';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4c8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7078, 1.6));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
sun.position.set(-4, 9, 7);
scene.add(sun);
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshLambertMaterial({ color: 0x77808a }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
const cam = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 100);
if (q.get('lineup')) {
  cam.position.set(0, 5.5, 25);
  cam.lookAt(0, 1.8, 0);
} else {
  cam.position.set(9, 4.5, 11);
  cam.lookAt(1, 2.2, 0);
}
const variants = q.get('lineup') ? ([1, 2, 3] as const) : ([2] as const);
const trucks = await Promise.all(variants.map((v) => buildTl80Truck(scene, v)));
trucks.forEach((t, i) => t?.root.position.set((i - (variants.length - 1) / 2) * 14, 0, 0));
const truck = trucks[0];
if (!truck) throw new Error('no truck');
const times = q.get('strip') ? [0, 0.2, 0.4, 0.6, 0.8, 1] : [Number(q.get('lift') ?? 0)];
const w = innerWidth;
const h = innerHeight;
const out = document.createElement('canvas');
out.width = w * Math.min(3, times.length);
out.height = h * Math.ceil(times.length / 3);
const ctx = out.getContext('2d')!;
times.forEach((t, i) => {
  for (const tr of trucks) {
    tr?.setLift(t);
    tr?.update(1, false);
  }
  renderer.render(scene, cam);
  ctx.drawImage(renderer.domElement, (i % 3) * w, Math.floor(i / 3) * h);
});
(window as unknown as { strip: string }).strip = out.toDataURL('image/png');
document.title = 'ready';
