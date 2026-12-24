// PREVIEW ONLY: people shot through the game's own gore code, one body part at a time, to look for odd wounds.
// ?part=foot|shin|hand|arm|waist|belly|chest|head|thigh  &shots=2 &gun=pistol|shotgun|rifle &big=1 &back=1 &set=people|women|works
import * as THREE from 'three';
import { BODY_SCALE, HAND_SIZE, HIT_PARTS, POSES, rollLook } from '@ci/sim';
import type { SimEvent } from '@ci/shared';
import { createGore } from '../render/gore';
import { createGroundLimbs } from '../render/groundLimbs';
import { createHumanView, type HumanColors } from '../render/humanView';
import { CHUNK, prebuild } from '../render/sculpt/body';

const q = new URLSearchParams(location.search);
const part = q.get('part') ?? 'chest';
const shots = Number(q.get('shots') ?? 1);
const gun = q.get('gun');
const back = q.get('back') === '1';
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

const roll = (seed: number, more: Partial<HumanColors>): HumanColors => ({
  ...(rollLook(seed, 'driver') as HumanColors),
  hat: undefined,
  ...more,
});
const SETS: Record<string, HumanColors[]> = {
  people: [
    { skin: 0xd9a47c, top: 0x1d2b4f, bottom: 0x1a2440, hair: 0x3a2a1c, vest: true },
    roll(1, { sex: 'm', outfit: 'tee' }),
    roll(2, { sex: 'm', outfit: 'suit' }),
    roll(3, { sex: 'f', outfit: 'robe' }),
    roll(4, { sex: 'm', barefoot: true, outfit: 'tee' }),
    roll(9, { sex: 'f', outfit: 'cardigan' }),
  ] as HumanColors[],
  women: [1, 2, 3, 4, 9, 12].map((s) => roll(s, { sex: 'f' })),
  bare: [1, 2, 3].map((s) => roll(s, { barefoot: true, outfit: 'tee' })),
  works: [
    roll(5, { sex: 'm', outfit: 'apron' }),
    roll(6, { sex: 'm', outfit: 'biker' }),
    roll(7, { sex: 'm', outfit: 'hivis' }),
    roll(8, { sex: 'm', outfit: 'western', build: 'heavy' }),
    roll(10, { sex: 'f', outfit: 'bartender' }),
    roll(11, { sex: 'm', outfit: 'robe' }),
  ] as HumanColors[],
};
// ?hands=0.8: everybody's hands at that share of their size.
const handSize = Number(q.get('hands') ?? 1);
for (const h of ['handL', 'handR'] as const)
  CHUNK[h] = [2.2 * HAND_SIZE * handSize, 2.2 * HAND_SIZE * handSize];
const looks = SETS[q.get('set') ?? 'people']!;
const gore = createGore(scene, () => 1);
const AIM: Record<string, { part: number; y: number; x?: number; z?: number; r?: number; look: number }> = {
  head: { part: 0, y: 0.3, x: 0.07, look: 1.3 },
  neck: { part: 1, y: 0.56, x: 0, look: 1.12 },
  chest: { part: 1, y: 0.36, x: 0.08, look: 0.95 },
  belly: { part: 1, y: 0.12, look: 0.85 },
  waist: { part: 2, y: 0.02, x: 0.05, look: 0.6 },
  arm: { part: 3, y: -0.12, look: 0.9 },
  hand: { part: 4, y: -0.33, x: -0.02, look: 0.65 },
  finger: { part: 4, y: -0.52, x: -0.05, z: 0.02, r: 0.085, look: 0.55 },
  thigh: { part: 7, y: -0.12, look: 0.4 },
  shin: { part: 8, y: -0.06, look: 0.25 },
  foot: { part: 8, y: -0.24, z: 0.12, r: 0.066, look: 0.14 },
  toe: { part: 8, y: -0.245, z: 0.2, r: 0.066, look: 0.14 },
};
const aim = AIM[part] ?? AIM[q.get('look') ?? 'chest']!;
const pose = q.get('pose') === 'up' ? POSES.handsUp : POSES.idle;
const views = looks.map((c, i) => {
  while (prebuild({ ...c, big: q.get('big') === '1' || undefined })); // as the loading screen does
  const v = createHumanView({ ...c, big: q.get('big') === '1' || undefined }, scene);
  v.root.position.x = (i - (looks.length - 1) / 2) * 0.95;
  v.root.rotation.y = back ? Math.PI : 0;
  v.applyPose(pose);
  return v;
});
const shoot = (n: number) =>
  views.forEach((v, i) => {
    v.root.updateMatrixWorld(true);
    const spec = HIT_PARTS[aim.part]!;
    const pivot = v.pivots[spec.pivot]!;
    const dir = new THREE.Vector3(
      (i - 2.5) * 0.04,
      part === 'foot' || part === 'shin' ? -0.35 : -0.05,
      back ? 1 : -1,
    );
    // &back=1: shot in the back. &exit=1 with it: shot in the chest, seen from behind (the way out).
    if (back) dir.z = q.get('exit') ? 1 : -1;
    dir.normalize();
    const mid = pivot.localToWorld(
      new THREE.Vector3((aim.x ?? 0) + n * 0.02, aim.y - n * 0.015, aim.z ?? spec.a.z),
    );
    const p = mid.clone().addScaledVector(dir, -(aim.r ?? spec.r) * BODY_SCALE);
    const local = pivot.worldToLocal(p.clone()).multiplyScalar(BODY_SCALE);
    const m = dir.clone().negate();
    gore.applyEvent(
      {
        t: 100 + n * 0.3 + i * 0.01,
        type: 'shot',
        by: 'officer',
        weapon: 'pistol',
        ...(gun && gun !== 'pistol' ? { gun } : {}),
        o: { x: 0, y: 1.3, z: 5 },
        dir: { x: dir.x, y: dir.y, z: dir.z },
        hit: {
          kind: 'driver',
          zone: spec.zone,
          part: aim.part,
          local: { x: local.x, y: local.y, z: local.z },
          p: { x: p.x, y: p.y, z: p.z },
          n: { x: m.x, y: m.y, z: m.z },
        },
      } as unknown as SimEvent,
      v,
      true,
    );
  });
const lost = q.get('lost')?.split(',');
if (lost) {
  const ground = createGroundLimbs(scene);
  views.forEach((v) => v.setLost(lost.map((limb) => ({ limb }))));
  ground.apply(
    views.flatMap((v, i) =>
      lost.map((limb, k) => ({
        limb,
        at: { x: (i - 2.5) * 0.95 + 0.1, z: 0.6 + k * 0.45 },
        ry: 0.5 + i,
        look: v.look(),
      })),
    ),
  );
}
// ?worn=sandalL,sandalR: what the call has them wearing on their feet.
if (q.get('worn')) views.forEach((v) => v.carry.wear(q.get('worn')!.split(',')));
const cam = new THREE.PerspectiveCamera(20, innerWidth / innerHeight, 0.1, 100);
const wide = q.get('wide') === '1';
const near = q.get('near') === '1';
cam.fov = near ? 9 : wide ? 32 : 17;
cam.position.set(0, aim.look + 0.6, wide ? 6.4 : 6.4);
if (near) cam.position.set(2.4, 1.9, 6);
// ?close=1: one person, near enough to see a finger. &who= which one.
const close = q.get('close') === '1';
const who = views[Number(q.get('who') ?? 1)]!.root.position.x;
if (close) {
  cam.fov = Number(q.get('fov') ?? 16);
  cam.position.set(who + 0.9, aim.look + 0.3, 2.6);
}
cam.lookAt(close ? who + 0.15 : 0, wide ? 0.85 : aim.look, 0);
cam.updateProjectionMatrix();
// Everything is played through unseen, then drawn once.
const shows = Number(q.get('wait') ?? 40) + 30 + shots * 9;
for (let n = 0; n < shows; n++) {
  const t = 99 + n / 30;
  views.forEach((v) => {
    v.applyPose(pose);
    v.update(t);
  });
  for (let k = 0; k < shots; k++) if (part !== 'none' && n === 30 + k * 9) shoot(k);
  gore.update(1 / 30);
}
renderer.render(scene, cam);
renderer.render(scene, cam);
document.title = 'ready';
