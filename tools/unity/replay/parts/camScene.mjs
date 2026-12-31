import * as THREE from 'three';
import { CATALOG, pinned, put, tape } from '../kit.mjs';
import { everything, jumble, place, written } from '../camTown.mjs';
import { createCutaway } from '../../../../packages/client/src/video/cutaway.ts';
import { fallShot, placeSecurityCam, securityTag } from '../../../../packages/client/src/video/fixedCams.ts';
pinned('client/src/video/cutaway.ts', 'client/src/video/fixedCams.ts');

const v = ({ x, y, z }) => ({ x, y, z });
const tell = (s) => (s ? { pos: v(s.pos), look: v(s.look) } : null);
const met = { hidden: 0, camera: 0, none: 0 };

function look(name, root, spots) {
  const scene = written(root);
  const all = everything(root);
  const gone = () => all.flatMap((o, i) => (o.visible ? [] : [i]));
  const cut = createCutaway(root);
  const before = gone().length;
  const steps = [];
  const out = [];
  spots.forEach(({ cam, targets }, i) => {
    // Now and then `again` in place of a new look, as the player does while the camera orbits, once or twice over.
    const what = i % 4 === 3 ? 'again' : 'clear';
    if (what === 'clear') cut.clear(cam, targets);
    else cut.again();
    const mid = gone();
    met.hidden += mid.length - before;
    if (i % 5 === 4) cut.again();
    cut.restore();
    steps.push({ what, cam: v(cam), targets: targets.map(v), twice: i % 5 === 4 });
    out.push({ mid, after: gone() });
  });
  const places = spots.map((s) => s.targets).concat([[]]);
  const shots = places.map((t) => tell(placeSecurityCam(root, t)));
  for (const s of shots) met[s ? 'camera' : 'none']++;
  console.log(name, all.length + ' things, MB', Math.round(JSON.stringify(scene).length / 1e6));
  put(name, { scene, steps, places: places.map((t) => t.map(v)) }, { cuts: out, shots });
}

for (const seed of [5, 77, 4242]) {
  const spots = [];
  for (let i = 0; i < 24; i++) {
    const cam = new THREE.Vector3(Math.sin(i / 2) * 14, 1 + i * 0.3, Math.cos(i / 2) * 14);
    const [x, z] = [Math.sin(i * 5) * i * 0.4, Math.cos(i * 3) * i * 0.4];
    spots.push({ cam, targets: [0, 1, 2, 3].map((k) => new THREE.Vector3(x + k - 1.5, 0.4 + k * 0.4, z)) });
  }
  // The camera on top of them.
  spots.push({ cam: spots[3].targets[0].clone(), targets: spots[3].targets });
  look('jumble ' + seed, jumble(seed), spots);
}
// Real calls in their real places: round the officer and the suspect.
for (const [call, seed] of [
  ['traffic-stop', 1],
  ['bank-heist', 7],
  ['bar-fight', 11],
]) {
  const { rec } = tape(call, seed);
  const { root } = place(CATALOG.incidents.find((i) => i.id === call).level);
  const spots = [];
  for (let i = 0; i < 12; i++) {
    const f = rec.frames[Math.floor((i * (rec.frames.length - 1)) / 11)];
    const [a, b] = [f.officer.pos, f.driver.pos];
    const targets = [a, b].flatMap((p) => [1.2, 1.7].map((y) => new THREE.Vector3(p.x, y, p.z)));
    const r = 4.75 + i * 0.6;
    const cam = new THREE.Vector3((a.x + b.x) / 2 + Math.sin(i) * r, 1.9 + i * 0.1, (a.z + b.z) / 2 + Math.cos(i) * r); // prettier-ignore
    spots.push({ cam, targets });
  }
  look(`${call} ${seed}`, root, spots);
}

const tags = [];
for (const l of [...Object.values(CATALOG.levels), { id: '' }]) {
  tags.push([null, l.id], [{ id: 'x' }, l.id]);
  for (const s of l.sites ?? []) tags.push([{ id: s.id, address: s.address }, l.id]);
}
tags.push([{ id: 'a', address: 'QUIK fuel' }, 'b'], [{ id: 'Donut', address: undefined }, 'b'], [{ id: 'a', address: 'The ALIBI Inn' }, 'b']); // prettier-ignore
put(
  'tags',
  tags,
  tags.map(([s, l]) => securityTag(s, l)),
);
const falls = [...Array(40).keys()].map((i) => ({ x: i * 1.7 - 9, z: 4 - i, yaw: i * 0.9 - 12 }));
put('falls', falls, falls.map((p) => {
  const { pos, rot } = fallShot(p, p.yaw);
  const { x, y, z, w } = new THREE.Quaternion().setFromEuler(rot);
  return { pos: v(pos), pitch: rot.x, yaw: rot.y, roll: rot.z, Turn: { x, y, z, w } };
})); // prettier-ignore
console.log('met: ' + JSON.stringify(met));
