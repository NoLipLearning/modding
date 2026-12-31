import { CATALOG, pinned, put, tape } from '../kit.mjs';
import { addOfficer, chaosBot, fpvPilot, stepAll } from '@ci/sim';
import { heightAt } from '@ci/shared';
import * as THREE from 'three';
import { fpvCall } from '../../../../packages/sim/test/fpvCall.ts';
import { frameAt } from '../../../../packages/client/src/video/frames.ts';
import { LAUNCH, bulletAt } from '../../../../packages/client/src/video/bulletCam.ts';
import { dogMount } from '../../../../packages/client/src/video/dogCam.ts';
import { camOffLook } from '../../../../packages/client/src/render/camOff.ts';
pinned('client/src/video/replayLens.ts', 'unity/bridge/replayCamera.ts');

// The bridge packs a row of numbers and hands it over. Here it is written down, and seven numbers come back.
let row;
let walls;
globalThis.hosts = {
  replayCamera: {
    Room: (a) => (walls = Array.from(a)),
    Place(a, n) {
      row = Array.from(a.slice(0, n));
      a.set([1.1, 2.2, 3.3, 0.4, 0.5, 0.6, 70.7]);
    },
  },
};
const { replayLens } = await import('../../../../packages/client/src/video/replayLens.ts');
await import('../../../../packages/unity/bridge/replayCamera.ts');

const v = ({ x, y, z }) => ({ x, y, z });
const flat = (s) => s && { pos: v(s.pos), look: v(s.look) };
const met = {};
function shoot(name, level, frames, asks) {
  const steps = [];
  const out = [];
  for (const { t, cam, ...more } of asks) {
    const f = frameAt(frames, t);
    const camOf = (g) => (cam ? (g.others?.[cam - 1] ?? g.officer) : g.officer);
    const input = {
      bullet: undefined,
      orbit: null,
      screen: null,
      dog: null,
      dash: null,
      drone: undefined,
      camOff: null,
      ...more,
    };
    const eye = new THREE.PerspectiveCamera();
    const fov = replayLens.place({ cam: eye, level, f, frames, camOf, t, ...input });
    met[row[0]] = (met[row[0]] ?? 0) + 1;
    const { x, y, z, w } = eye.quaternion;
    const b = input.bullet;
    steps.push({ t, cam, ...input, bullet: b ? { look: v(b.look), eye: v(b.eye), fov: b.fov } : null, screen: flat(input.screen), drone: input.drone ?? null, ground: [row[2], row[4], heightAt(level, row[2], row[4])] }); // prettier-ignore
    out.push({ fov, pos: v(eye.position), turn: { x, y, z, w }, row });
  }
  put(name, { frames, steps, walls }, out);
}
const near = (frames, ts) => {
  // Only the frames round the moments asked for.
  const keep = new Set();
  for (const t of ts) frames.forEach((f, i) => Math.abs(f.t - t) < 0.09 && keep.add(i));
  return frames.filter((_, i) => keep.has(i));
};
for (const [call, seed, officers] of [
  ['traffic-stop', 1, 1],
  ['traffic-stop', 7, 1],
  ['bank-heist', 1, 1],
  ['bank-heist', 11, 1],
  ['cartel-shootout', 1, 1],
  ['bar-fight', 7, 1],
  ['bank-heist', 4, 4],
]) {
  // prettier-ignore
  const { rec, plan } = tape(call, seed, { officers });
  const level = CATALOG.levels[CATALOG.incidents.find((i) => i.id === call).level];
  const ts = [...Array(24).keys()].map((i) => (i * rec.duration) / 23.5);
  const asks = [];
  ts.forEach((t, i) => {
    const cam = officers > 1 ? i % officers : 0;
    const f = frameAt(rec.frames, t);
    const [a, b] = [f.officer.pos, f.driver.pos];
    asks.push({ t, cam }, { t, cam, camOff: i % 2 ? camOffLook(1.5 + i / 30) : null });
    asks.push([
      { orbit: { origin: { ...a, y: a.y + 1.35 }, impact: { ...b, y: b.y + 1 }, u: i / 23 } },
      { screen: { pos: new THREE.Vector3(a.x + 5, 3.1, a.z), look: new THREE.Vector3(a.x, 1, a.z) } },
      { dash: { x: a.x + 2, y: a.y, z: a.z, yaw: i } },
    ].map((x) => ({ t, cam, ...x }))[i % 3]); // prettier-ignore
    const dog = dogMount(rec.frames, t);
    if (dog) asks.push({ t, cam, dog });
  });
  for (const z of plan.freezes) {
    const s = z.orbit?.shot;
    if (s)
      for (const e of [0.7, 2, 4]) asks.push({ t: s.t, cam: 0, bullet: bulletAt(s, e, z.hold) ?? undefined });
  }
  const frames = near(
    rec.frames,
    asks.map((x) => x.t),
  );
  shoot(`${call} ${seed}`, level, frames, asks);
  // In a car, on a chair, and as the shot is flying.
  const sat = frames.map((f, i) => ({
    ...f,
    officer: { ...f.officer, seated: true, ...(i % 3 ? { perch: 0.3 } : {}) },
  }));
  shoot(
    `${call} ${seed}, seated`,
    level,
    sat,
    ts.slice(0, 8).map((t) => ({ t, cam: 0 })),
  );
  // Fallen in an old recording, which has no limp bodies.
  const fallen = frames.map((f, i) => ({
    ...f,
    officer: { ...f.officer, body: undefined, alive: i % 2 > 0, lying: true },
  }));
  shoot(
    `${call} ${seed}, fallen`,
    level,
    fallen,
    ts.slice(0, 8).map((t) => ({ t, cam: 0 })),
  );
  const a = frames[0].officer.pos;
  const s = { type: 'shot', by: 'officer', t: 1, from: { ...a, y: 1.35 }, hit: { kind: 'driver', p: { x: a.x + 5, y: 1, z: a.z + 4 } } }; // prettier-ignore
  shoot(`${call} ${seed}, a bullet`, level, frames.slice(0, 4), [LAUNCH, 3, 5].map((e) => ({ t: frames[1].t, cam: 0, bullet: bulletAt(s, e, 5.5) }))); // prettier-ignore
}
for (const seed of [2, 3]) {
  const w = fpvCall(seed);
  for (let i = 1; i < seed; i++) addOfficer(w, 'Officer ' + i);
  const bots = w.officers.map((_, i) => chaosBot(seed + i));
  for (let i = 0; i < 1500; i++) stepAll(w, bots.map((b, k) => b(w, k))); // prettier-ignore
  const frames = w.frames.filter((_, i) => i % 30 < 2);
  const asks = frames.filter((f) => fpvPilot(f.fpv, 0)).map((f) => ({ t: f.t + 0.01, cam: 0, drone: frameAt(frames, f.t + 0.01).fpv })); // prettier-ignore
  shoot(`drones ${seed}`, w.level, frames, asks);
}
console.log('mounts met: ' + JSON.stringify(met));
