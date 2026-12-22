// PREVIEW ONLY: the $80 ticket stop's models. /ticket-stop.html?show=truck&eye=x,y,z&look=x,y,z&fov=60&door=1&win=0.5
import * as THREE from 'three';
import { buildCar, type CarParams } from '../render/car';

const q = new URLSearchParams(location.search);
const nums = (k: string, d: string) => (q.get(k) ?? d).split(',').map(Number) as [number, number, number];
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x86a8dc);
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x8a8474, 2.2));
const sun = new THREE.DirectionalLight(0xfff2dd, 3);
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
const type = (q.get('show') === 'suv' ? 'patrolSuv' : 'workTruck') as CarParams['type'];
const view = buildCar(
  { x: 0, y: 0, z: 0 },
  {
    color: Number(q.get('color') ?? 0x4a4744),
    plate: 'KX-4080',
    door: true,
    police: q.get('show') === 'suv',
    type,
  },
  scene,
);
if (view.door) view.door.rotation.y = -Number(q.get('door') ?? 0);
view.setWindow?.(Number(q.get('win') ?? 0));
let draws = 0;
let tris = 0;
view.group.traverse((o) => {
  const g = (o as THREE.Mesh).geometry;
  if (!g) return;
  draws++;
  tris += (g.index ?? g.attributes.position!).count / 3;
});
const cam = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 50), innerWidth / innerHeight, 0.05, 300);
cam.position.set(...nums('eye', '5,2.2,-6'));
cam.lookAt(...nums('look', '0,0.9,0'));
renderer.render(scene, cam);
console.log(`draws ${draws} tris ${tris}`);
document.title = 'ready';
