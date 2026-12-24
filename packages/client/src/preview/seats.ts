// PREVIEW ONLY: every hairdo and hat at the wheel of every car, to look for heads coming through the roof.
// ?set=m|f|hats  &view=side|front|top|eye|door  &car=sedan (one car, everybody)  &who=0,3 (only these people)
// ?moves=sill,dig,wheel,ride (one person doing each) &x=-0.42 (the other seat) &z=-1.12 (the SUV's bench) &cam=x,y,z &look=x,y,z
// `eye` is what an officer standing at the window sees; `door` is the same with the door open.
import * as THREE from 'three';
import { HAIRDOS, HATS, type Move } from '@ci/shared';
import { posed, POSES } from '@ci/sim';
import { buildCar, type CarType } from '../render/car';
import { createHumanView, type HumanColors } from '../render/humanView';

const q = new URLSearchParams(location.search);
const set = q.get('set') ?? 'm';
const CARS: CarType[] = ['sedan', 'hatch', 'pickup', 'workTruck', 'patrolSuv'];
/** `&police=1`: the patrol sedan. */
const cruiser = !!q.get('police');
const cars = q.get('car') ? [q.get('car') as CarType] : CARS;
const look = { skin: 0xc59374, top: 0x47618a, bottom: 0x2b3448, hair: 0x5a3a22 };
const everybody: HumanColors[] =
  set === 'hats'
    ? HATS.map((hat) => ({ ...look, hat, sex: 'm' }))
    : HAIRDOS.map((hairdo) => ({ ...look, hairdo, sex: set === 'f' ? 'f' : 'm' }));
const only = q.get('who')?.split(',').map(Number);
const moves = q.get('moves')?.split(',');
const people = moves
  ? moves.map(() => everybody[only?.[0] ?? 0]!)
  : only
    ? only.map((i) => everybody[i]!)
    : everybody;
const poseOf = (m: string | undefined) =>
  !m
    ? POSES.sit
    : m in POSES
      ? POSES[m as keyof typeof POSES]
      : posed({ move: { name: m as Move, from: 0, yaw: 0 } }, 1);
const view = q.get('view') ?? 'side';
const near = view === 'eye' || view === 'door';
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
const dir = new THREE.Vector3(...(DIRS[view] ?? DIRS.side!)).normalize();
const cells = cars.flatMap((type, j) =>
  people.map((c, i) => {
    const g = new THREE.Group();
    scene.add(g);
    const police = cruiser || type === 'patrolSuv';
    const car = buildCar(
      { x: 0, y: 0, z: 0 },
      { color: police ? 0x1a1d26 : 0x8a3a30, plate: 'KX-4080', door: view === 'door', police, type },
      g,
    );
    if (view === 'door' && car.door) car.door.rotation.y = -1.2;
    const h = createHumanView(c, scene);
    h.gun.visible = h.phone.visible = h.knife.visible = false;
    const up = type === 'workTruck' ? 0.2 : 0;
    h.root.position.set(Number(q.get('x') ?? 0.42), up, Number(q.get('z') ?? (police ? -0.15 : 0.15)));
    if (car.rearDoor) car.rearDoor.rotation.y = Number(q.get('rear') ?? 0);
    h.applyPose(poseOf(moves?.[i]));
    if (!q.get('old')) h.fitRoof(1, true);
    return { g, h, i, j };
  }),
);
const cam = new THREE.PerspectiveCamera(Number(q.get('fov') ?? (near ? 50 : 22)), 1, 0.1, 30);
const at = new THREE.Vector3(0.42, 1.2, 0.1);
cam.position.copy(at).addScaledVector(dir, 5);
if (near) cam.position.set(1.75, 1.45, 0.75);
const eye = q.get('cam')?.split(',').map(Number);
if (eye) cam.position.set(eye[0]!, eye[1]!, eye[2]!);
if (q.get('x')) at.x = Number(q.get('x'));
if (q.get('z')) at.z = Number(q.get('z'));
const aim = q.get('look')?.split(',').map(Number);
if (aim) at.set(aim[0]!, aim[1]!, aim[2]!);
cam.lookAt(at);
let n = 0;
const frame = () => {
  for (const { h, i, j } of cells) {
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
