// PREVIEW ONLY: the $80 ticket stop's models and its place, through the game's own bodycam picture.
// /ticket-stop.html?show=truck|suv&eye=x,y,z&look=x,y,z&fov=60&door=1&win=0.5
// /ticket-stop.html?show=place|yard stands the cars in the level (content/levels/church-road.json).
import { decorateLevel, loadLevel } from '@ci/shared';
import * as THREE from 'three';
import { QUALITY } from '../quality';
import { buildCar, type CarParams } from '../render/car';
import { buildLevelView } from '../render/levelView';
import { createRenderer } from '../render/renderer';
import { setRenderTime } from '../render/timeOfDay';

const q = new URLSearchParams(location.search);
const nums = (k: string, d: string) => (q.get(k) ?? d).split(',').map(Number) as [number, number, number];
const show = q.get('show') ?? 'truck';
const place = show === 'place' || show === 'yard';
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const scene = new THREE.Scene();

function studio(): void {
  scene.background = new THREE.Color(0x86a8dc);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x8a8474, 1.6));
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
  sun.position.set(12, 22, -8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
  scene.add(sun);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshLambertMaterial({ color: 0x7d7d7c }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
}

function car(type: string, x: number, z: number, yaw: number): void {
  const police = type === 'patrolSuv';
  const v = buildCar(
    { x, y: 0, z },
    {
      color: Number(q.get('color') ?? (police ? 0x1a1d26 : 0x5a5c5e)),
      plate: 'KX-4080',
      door: true,
      police,
      type: type as CarParams['type'],
    },
    scene,
  );
  v.group.rotation.y = yaw;
  if (v.rearDoor) v.rearDoor.rotation.y = Number(q.get('rear') ?? 0);
  if (police) return;
  if (v.door) v.door.rotation.y = -Number(q.get('door') ?? 0);
  v.setWindow?.(Number(q.get('win') ?? 0));
}

if (place) {
  setRenderTime('day');
  const files = import.meta.glob<unknown>('../../../../content/levels/church-road.json', {
    eager: true,
    import: 'default',
  });
  const raw = Object.values(files)[0];
  if (!raw) throw new Error('content/levels/church-road.json is not here yet');
  const level = loadLevel(raw);
  buildLevelView(decorateLevel({ ...level, sites: [] }), 8, scene);
  if (show === 'yard') {
    car('workTruck', -26, 396, -Math.PI / 2);
    car('patrolSuv', -13, 397, -Math.PI / 2);
  } else {
    car('workTruck', -3.6, 0, 0);
    car('patrolSuv', -3.6, -9.5, 0);
  }
} else {
  studio();
  car(show === 'suv' ? 'patrolSuv' : 'workTruck', 0, 0, 0);
}

let draws = 0;
let tris = 0;
scene.traverse((o) => {
  const g = (o as THREE.Mesh).geometry;
  if (!g) return;
  draws++;
  tris += (g.index ?? g.attributes.position!).count / 3;
});
const cam = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 50), 16 / 9, 0.05, 600);
cam.position.set(...nums('eye', '5,2.2,-6'));
cam.lookAt(...nums('look', '0,0.9,0'));
cam.rotateZ(Number(q.get('roll') ?? 0));
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0.6, flash: 0, recon: false, fade: 0 };
let n = 0;
const frame = (): void => {
  out.render(scene, cam, post, 0.2);
  if (++n < 14) setTimeout(frame, 30);
  else {
    console.log(`draws ${draws} tris ${tris}`);
    document.title = 'ready';
  }
};
frame();
