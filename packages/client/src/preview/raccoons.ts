// PREVIEW ONLY: the raccoons in every pose, through the game's own picture. /raccoons.html?show=poses|crowd
// ?show=place&eye=x,y,z&look=x,y,z stands in the yard; ?show=lady is the old lady.
import * as THREE from 'three';
import { decorateLevel, loadLevel } from '@ci/shared';
import { CRITTER_POSE, POSES } from '@ci/sim';
import levelFile from '../../../../content/levels/half-acre.json';
import { createHumanView, type HumanColors } from '../render/humanView';
import { buildLevelView } from '../render/levelView';
import { setRenderTime } from '../render/timeOfDay';
import { QUALITY } from '../quality';
import { createRaccoonView } from '../render/raccoonView';
import { createRenderer } from '../render/renderer';

const q = new URLSearchParams(location.search);
const show = q.get('show') ?? 'poses';
const crowd = show === 'crowd';
const place = show === 'place';
/** ?show=dead&at=0.2: three of each end, this long after they were shot; show=hits: six shot in six places. */
const six = show === 'hits';
const ends = show === 'dead' || six;
const nums = (k: string, d: string) => (q.get(k) ?? d).split(',').map(Number) as [number, number, number];
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const scene = new THREE.Scene();
if (place) {
  setRenderTime('day');
  buildLevelView(decorateLevel(loadLevel(levelFile)), 8, scene);
} else {
  scene.background = new THREE.Color(0x86a8dc);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x8a8474, 1.6));
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
  sun.position.set(4, 9, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  scene.add(sun);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshLambertMaterial({ color: 0x6d7f45 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
}
const P = CRITTER_POSE;
const up: number[] = [];
if (crowd)
  for (let i = 0; i < 70; i++) {
    const a = i * 2.4;
    const r = 0.5 + Math.sqrt(i) * 0.42;
    up.push(
      i,
      Math.sin(a) * r,
      0,
      Math.cos(a) * r - 1,
      a * 3,
      [P.sit, P.beg, P.eat, P.run][i % 4]!,
      0.85 + (i % 5) * 0.08,
    );
  }
else if (ends)
  for (let i = 0; i < 6; i++) up.push(i, (i % 3) * 0.95 - 0.95, 0, i < 3 ? 0.35 : -0.75, 0.6, P.run, 1);
else
  [P.sit, P.run, P.beg, P.eat, P.wind, P.leap, P.dead, P.dead, P.burst, P.sit].forEach((p, i) =>
    up.push(i, (i % 5) * 0.95 - 1.9, p === P.leap ? 0.5 : 0, i < 5 ? 0.8 : -0.6, 0.6, p, i === 9 ? -1.55 : 1),
  );
const view = createRaccoonView(scene);
const cam = new THREE.PerspectiveCamera(crowd ? 60 : 38, innerWidth / innerHeight, 0.05, 100);
cam.position.set(0, crowd ? 1.7 : 1.5, crowd ? 4.2 : 5);
cam.lookAt(0, 0.25, 0);
if (ends) {
  cam.position.set(0, 1.5, 2.6);
  cam.lookAt(0, 0.05, -0.1);
  if (six) {
    cam.position.set(0, 1.6, 3.6);
    cam.lookAt(0, 0.35, -0.4);
  }
}
const people: ReturnType<typeof createHumanView>[] = [];
/** The old lady of the raccoon call, as the call's file has her. */
const LADY: HumanColors = {
  skin: 0xe7bfa4,
  top: 0xa9808c,
  bottom: 0xd8cfc0,
  hair: 0xd9d4cc,
  sex: 'f',
  outfit: 'robe',
  build: 'heavy',
  hairdo: 'curly',
  glasses: true,
  old: true,
};
if (show === 'lady' || place)
  (place
    ? [[0.9, 7.6, 0]]
    : [
        [-0.75, 0, 0],
        [0.75, 0, 0.9],
      ]
  ).forEach(([x, z, yaw]) => {
    const h = createHumanView(LADY, scene);
    h.root.position.set(x!, 0, z!);
    h.root.rotation.y = yaw!;
    h.applyPose(POSES.idle);
    h.gun.visible = h.phone.visible = h.knife.visible = false;
    people.push(h);
  });
if (place) {
  up.length = 0;
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4;
    const r = 0.8 + Math.sqrt(i) * 1.15;
    up.push(
      i,
      Math.sin(a) * r,
      0,
      Math.cos(a) * r - 16,
      a * 3,
      [P.sit, P.beg, P.walk, P.eat][i % 4]!,
      0.85 + (i % 5) * 0.08,
    );
  }
  cam.fov = 74;
  cam.updateProjectionMatrix();
  cam.position.set(...nums('eye', '0.4,1.35,13.6'));
  cam.lookAt(...nums('look', '0.6,1,0'));
} else if (show === 'lady') {
  up.length = 0;
  for (let i = 0; i < 5; i++) up.push(i, i * 0.8 - 1.6, 0, 0.9 + (i % 2) * 0.3, Math.PI, P.beg, 0.95);
  cam.fov = 34;
  cam.updateProjectionMatrix();
  cam.position.set(0, 1.35, 4.6);
  cam.lookAt(0, 0.8, 0);
}
const SHOTS = [
  ['head', 'gun', -0.05, 0.36, 0.3],
  ['body', 'gun', -0.1, 0.24, 0],
  ['leg0', 'gun', -0.09, 0.12, 0.1],
  ['body', 'rifle', -0.1, 0.25, -0.1],
  ['tail', 'rifle', -0.04, 0.2, -0.4],
  ['body', 'car', -0.1, 0.24, 0],
] as const;
const AIM = [
  { x: -0.35, y: -0.1, z: -0.93 },
  { x: -0.9, y: -0.1, z: -0.4 },
];
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0.3, flash: 0, recon: false, fade: 0 };
const film = q.get('film') === '1';
let n = 0;
const frame = (): void => {
  for (const h of people) h.update(100 + n / 30);
  const at = 10 + n / 30;
  if (ends && n === 6)
    for (let i = 0; i < 6; i++) {
      up[i * 7 + 5] = i < 3 || six ? P.dead : P.burst;
      if (!six) continue;
      const [part, by, x, y, z] = SHOTS[i]!;
      const [s, c] = [Math.sin(0.6), Math.cos(0.6)];
      const p = { x: up[i * 7 + 1]! + x * c + z * s, y, z: up[i * 7 + 3]! - x * s + z * c };
      view.hit({ t: at, type: 'critterHit', n: i, by, dead: true, p, dir: AIM[i % 2]!, size: 1, part });
    }
  view.apply({ up, dead: [] }, ends && n > 5 ? Math.min(at, 10.2 + Number(q.get('at') ?? 9)) : at);
  out.render(scene, cam, post, 0.2);
  // ?film=1: whoever is filming asks for the frames one by one.
  if (++n < (film ? 5 : ends ? 60 : 25)) setTimeout(frame, 30);
  else document.title = 'ready';
};
Object.assign(window, { __next: frame });
frame();
