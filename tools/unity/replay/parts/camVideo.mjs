import { pinned, put, tape } from '../kit.mjs';
import {
  LAUNCH,
  bulletAt,
  bulletProps,
  takeImpact,
} from '../../../../packages/client/src/video/bulletCam.ts';
import { dogMount, dogShot } from '../../../../packages/client/src/video/dogCam.ts';
pinned('client/src/video/dogCam.ts', 'client/src/video/bulletCam.ts');

const met = { dogShots: 0, noDog: 0, flights: 0, noFlight: 0, taken: 0, modes: {} };
const v = ({ x, y, z }) => ({ x, y, z });
const q = ({ x, y, z, w }) => ({ x, y, z, w });

// ---- the dog ----
function dog(name, frames, ts) {
  const lean = frames.map((f) => ({
    t: f.t,
    officer: f.officer,
    driver: f.driver,
    ...(f.k9 ? { k9: f.k9 } : {}),
  }));
  for (const f of frames) if (f.k9) met.modes[f.k9.dog.mode] = (met.modes[f.k9.dog.mode] ?? 0) + 1;
  const out = ts.map((t) => ({ mount: dogMount(frames, t), shot: dogShot(frames, t) }));
  for (const o of out) met[o.shot ? 'dogShots' : 'noDog']++;
  put(name, { frames: lean, ts }, out);
}
for (const [call, seed] of [
  ['traffic-stop', 1],
  ['traffic-stop', 7],
  ['test-drive', 1],
]) {
  const { rec } = tape(call, seed);
  const from = rec.frames.findIndex((f) => f.k9);
  const near = rec.frames.slice(Math.max(0, from - 20));
  const ts = [...Array(160).keys()].map((i) => near[0].t - 0.3 + i * 0.07);
  dog(`dog ${call} ${seed}`, near, ts);
  dog(
    `dog ${call} ${seed}, thinned out`,
    near.filter((_, i) => i % 15 === 0),
    ts,
  );
}
// Round in circles over the seam, with every job he has, gone for a moment, and at the very end.
const base = tape('traffic-stop', 7).rec.frames.find((f) => f.k9);
for (const speed of [0, 2, 9]) {
  const modes = ['walk', 'pet', 'tug', 'run', 'sniff'];
  const frames = [...Array(200).keys()].map((i) => {
    const a = i / 12;
    const at = { ...base.k9.dog, pos: { x: Math.sin(a) * speed, y: 0, z: Math.cos(a) * speed }, yaw: ((a * 3 + Math.PI) % (2 * Math.PI)) - Math.PI, mode: modes[Math.floor(i / 25) % 5] }; // prettier-ignore
    return { ...base, t: i / 30, k9: i > 90 && i < 110 ? undefined : { ...base.k9, dog: at } };
  });
  dog(
    `dog in circles at ${speed}`,
    frames,
    [...Array(150).keys()].map((i) => i / 20 - 0.2),
  );
}
dog('no frames', [], [0, 1]);
dog('one frame', [base], [base.t - 1, base.t, base.t + 5]);

// ---- the bullet ----
const told = (o) => {
  const g = o.geometry;
  const p = g?.parameters;
  const kind = g ? g.type.replace('Geometry', '') : 'Group';
  const args = { Group: () => [], Lathe: () => [p.segments], Sphere: () => [p.radius, p.widthSegments, p.heightSegments], Torus: () => [p.radius, p.tube, p.radialSegments, p.tubularSegments], Box: () => [p.width, p.height, p.depth], Cylinder: () => [p.radiusTop, p.radiusBottom, p.height, p.radialSegments] }[kind](); // prettier-ignore
  const m = o.material;
  const lit = !!m?.isMeshStandardMaterial;
  return {
    name: o.name, shape: kind, args, outline: kind === 'Lathe' ? p.points.map((x) => [x.x, x.y]) : null,
    paint: m ? { lit, seeThrough: m.transparent, writesDepth: m.depthWrite, colour: m.color.getHex(), glow: lit ? m.emissive.getHex() : 0, metal: lit ? m.metalness : 0, rough: lit ? m.roughness : 1, opacity: m.opacity } : null,
    at: v(o.position), size: v(o.scale), turn: q(o.quaternion), visible: o.visible, parts: o.children.map(told),
  }; // prettier-ignore
};
function flight(name, shot, hold) {
  const props = bulletProps();
  const other = { ...shot, oi: (shot.oi ?? 0) + 1 };
  const queue = [other, { type: 'fall', t: shot.t }, { ...shot }, { ...shot }];
  const was = queue.slice();
  const elapsed = [
    0,
    LAUNCH - 1e-9,
    LAUNCH,
    ...[...Array(70).keys()].map((i) => i * 0.09),
    2,
    1,
    hold,
    hold + 1,
  ];
  const out = elapsed.map((e) => {
    const p = bulletAt(shot, e, hold);
    met[p ? 'flights' : 'noFlight']++;
    if (!p) return null;
    props.update(p);
    const ev = takeImpact(queue, shot, p);
    if (ev) met.taken++;
    const pose = { ...p };
    for (const k of ['eye', 'look', 'tip', 'end', 'forward', 'right', 'up']) pose[k] = v(p[k]);
    return { pose, props: told(props.root), took: ev ? was.indexOf(ev) : -1, left: queue.length };
  });
  put(name, { shot, was, hold, elapsed }, out);
}
let real = 0;
for (const [call, seed] of [
  ['bank-heist', 1],
  ['bank-heist', 7],
  ['bank-heist', 11],
  ['bar-fight', 1],
  ['cartel-shootout', 1],
  ['traffic-stop', 1],
]) {
  // prettier-ignore
  const { rec, plan } = tape(call, seed);
  for (const e of rec.events)
    if (e.type === 'shot') flight(`shot ${++real} of ${call} ${seed}`, e, real % 2 ? 5.5 : 7);
  for (const z of plan.freezes)
    if (z.orbit?.shot) flight(`freeze ${call} ${seed} at ${z.t}`, z.orbit.shot, z.hold);
}
const shot = (more, p = { x: 3, y: 1, z: 8 }, kind = 'driver') => ({ type: 'shot', t: 4, by: 'officer', gun: 'pistol', from: { x: 0, y: 1.35, z: 0 }, hit: { kind, p }, ...more }); // prettier-ignore
flight('rifle', shot({ gun: 'rifle' }), 5.5);
flight('shotgun', shot({ gun: 'shotgun', oi: 2 }), 5.5);
flight('bystander', shot({}, { x: -20, y: 4, z: -33 }, 'civilian'), 6);
flight('straight up', shot({}, { x: 0, y: 9, z: 0 }), 5.5);
flight('straight down', shot({ from: { x: 0, y: 9, z: 0 } }, { x: 0, y: 1, z: 0 }), 5.5);
flight('too close', shot({}, { x: 0, y: 1, z: 1 }), 5.5);
flight('just far enough', shot({}, { x: 0, y: 1.35, z: 1.31 }), 5.5);
flight('a raccoon', shot({ critter: true }), 5.5);
flight('missed', shot({ hit: null }), 5.5);
flight('no time', shot({}), 0.6);
console.log('met: ' + JSON.stringify(met));
