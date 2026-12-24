// PREVIEW ONLY: every hairdo and hat at the wheel of every car, to look for heads coming through the roof.
// ?set=m|f|hats  &view=side|front|top  &car=sedan (one car, everybody)
import * as THREE from 'three';
import { HAIRDOS, HATS } from '@ci/shared';
import { POSES } from '@ci/sim';
import { buildCar, type CarType } from '../render/car';
import { createHumanView, type HumanColors } from '../render/humanView';

const q = new URLSearchParams(location.search);
const set = q.get('set') ?? 'm';
const CARS: CarType[] = ['sedan', 'hatch', 'pickup', 'workTruck', 'patrolSuv'];
const cars = q.get('car') ? [q.get('car') as CarType] : CARS;
const look = { skin: 0xc59374, top: 0x47618a, bottom: 0x2b3448, hair: 0x5a3a22 };
const people: HumanColors[] =
  set === 'hats'
    ? HATS.map((hat) => ({ ...look, hat, sex: 'm' }))
    : HAIRDOS.map((hairdo) => ({ ...look, hairdo, sex: set === 'f' ? 'f' : 'm' }));
const S = Number(q.get('cell') ?? 260);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Number(q.get('dpr') ?? 1));
renderer.setSize(people.length * S, cars.length * S);
renderer.setScissorTest(true);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4c8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7078, 1.8));
const sun = new THREE.DirectionalLight(0xfff2dd, 2);
sun.position.set(3, 5, 2);
scene.add(sun);
const DIRS: Record<string, [number, number, number]> = {
  side: [1, 0.12, 0.35],
  front: [0.35, 0.25, 1],
  top: [0.7, 0.8, 0.5],
};
const dir = new THREE.Vector3(...DIRS[q.get('view') ?? 'side']!).normalize();
const cells = cars.flatMap((type, j) =>
  people.map((c, i) => {
    const g = new THREE.Group();
    scene.add(g);
    const police = type === 'patrolSuv';
    buildCar(
      { x: 0, y: 0, z: 0 },
      { color: police ? 0x1a1d26 : 0x8a3a30, plate: 'KX-4080', door: false, police, type },
      g,
    );
    const h = createHumanView(c, scene);
    h.gun.visible = h.phone.visible = h.knife.visible = false;
    h.root.position.set(0.42, police || type === 'workTruck' ? 0.2 : 0, 0.15);
    h.applyPose(POSES.sit);
    if (!q.get('old')) h.fitRoof(1, true);
    return { g, h, i, j };
  }),
);
const cam = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 22), 1, 0.1, 30);
const at = new THREE.Vector3(0.42, 1.2, 0.1);
cam.position.copy(at).addScaledVector(dir, 5);
cam.lookAt(at);
let n = 0;
const frame = () => {
  for (const { g, h, i, j } of cells) {
    h.update(1 + n / 60);
    for (const o of cells) o.g.visible = o.h.root.visible = o.h === h;
    const y = (cars.length - 1 - j) * S;
    renderer.setViewport(i * S, y, S, S);
    renderer.setScissor(i * S, y, S, S);
    renderer.render(scene, cam);
  }
  if (++n === 3) document.title = 'ready';
  if (n < 3) requestAnimationFrame(frame);
};
frame();
