import * as THREE from 'three';
import { pinned, put, tape, CATALOG } from '../kit.mjs';
import {
  addOfficer,
  chaosBot,
  createWorld,
  emptyInput,
  endMission,
  sceneChoices,
  stepAll,
  toRecording,
} from '@ci/sim';
import { heightAt } from '@ci/shared';
import { fpvCall } from '../../../../packages/sim/test/fpvCall.ts';
import { crewSpots, fpvCamera } from '../../../../packages/client/src/fpvCam.ts';
import { swarmOpen, swarmZoom } from '../../../../packages/client/src/swarmCam.ts';
import { frameOf, isOut, partnerEye, watchTarget } from '../../../../packages/client/src/watch.ts';
import { createTumbleCam } from '../../../../packages/client/src/render/tumbleCam.ts';
import { setTerrain } from '../../../../packages/client/src/render/terrain.ts';
import { camOffClock, camOffClockAt, camOffLook } from '../../../../packages/client/src/render/camOff.ts';
pinned('client/src/fpvCam.ts', 'client/src/swarmCam.ts', 'client/src/watch.ts', 'client/src/render/tumbleCam.ts', 'client/src/render/camOff.ts'); // prettier-ignore

const met = {};
const see = (k) => (met[k] = (met[k] ?? 0) + 1);
const q = ({ x, y, z, w }) => ({ x, y, z, w });
const v = ({ x, y, z }) => ({ x, y, z });
const lens = (c) => ({ pos: v(c.position), turn: q(c.quaternion), fov: c.fov });

// ---- the drone ----
for (const seed of [1, 2, 3]) {
  const w = fpvCall(seed);
  if (seed > 1) addOfficer(w, 'Two');
  if (seed > 2) addOfficer(w, 'Three');
  const bots = w.officers.map((_, i) => chaosBot(seed + i));
  const cam = new THREE.PerspectiveCamera(74, 16 / 9, 0.03, 400);
  const steps = [];
  const out = [];
  for (let i = 0; i < 4500; i++) {
    stepAll(w, bots.map((b, k) => b(w, k))); // prettier-ignore
    const f = w.frames.at(-1);
    if (!f.fpv || i % 5) continue;
    const shake = [1, 0.5, 0][(i / 5) % 3];
    see('fpv ' + f.fpv.phase);
    if (f.fpv.snow) see('snow');
    if (f.fpv.wing) see('wing');
    fpvCamera(cam, f.fpv, f.t, shake, crewSpots(f));
    steps.push({ f: { t: f.t, officer: f.officer, others: f.others, fpv: f.fpv }, shake });
    out.push({ ...lens(cam), crew: crewSpots(f).map(v) });
  }
  put(`fpv ${seed}`, steps, out);
}

// ---- the way in and the first wave ----
const call = CATALOG.incidents.find((i) => i.id === 'data-center');
for (const seed of [1, 2, 3]) {
  const w = createWorld(CATALOG.levels[call.level], call, { seed, driverMode: 'asHappened' });
  if (seed === 2) addOfficer(w, 'Two');
  const steps = [];
  const out = [];
  for (let i = 0; i < 6000 && (w.swarm?.n ?? 0) < 2; i++) {
    const inputs = w.officers.map((_, k) => emptyInput(w, k));
    const open = sceneChoices(w);
    if (open.length) inputs[0].ask = open[(seed + i) % open.length].id;
    stepAll(w, inputs);
    const f = w.frames.at(-1);
    if (i % 6 || !f.swarm) continue;
    const eye = { x: f.officer.pos.x, y: f.officer.pos.y + 1.35, z: f.officer.pos.z };
    const zoom = swarmZoom(f, eye);
    see(`swarm ${f.swarm.phase} ${f.swarm.n}`);
    if (zoom) see('zoom');
    steps.push({ f: { t: f.t, swarm: f.swarm }, eye });
    out.push(zoom ?? null);
  }
  put(`first wave ${seed}`, steps, out);
}
{
  const steps = [];
  const out = [];
  for (let i = 0; i <= 200; i++) {
    const cam = new THREE.PerspectiveCamera(74, 1);
    cam.position.set(-8 + Math.sin(i), 13, 5 + Math.cos(i));
    cam.rotation.set(Math.sin(i * 3), i, 0.1, 'YXZ');
    const k = [0, 1, 1.2][i] ?? i / 200;
    const was = lens(cam);
    swarmOpen(cam, k);
    steps.push({ was, k });
    out.push(lens(cam));
  }
  put('way in', steps, out);
}

// ---- watching a partner ----
for (const [c, seed, officers] of [
  ['alley-prowler', 1, 2],
  ['bank-heist', 3, 3],
  ['bank-heist', 4, 4],
  ['cartel-shootout', 2, 4],
]) {
  // prettier-ignore
  const { rec } = tape(c, seed, { officers, ticks: 1200 });
  const steps = [];
  const out = [];
  for (let i = 0; i < rec.frames.length; i += 20) {
    const { t, officer, others } = rec.frames[i];
    // Some of them down or in a car who were not.
    const hurt = (o, k) => ({ ...o, alive: o.alive && (i / 20 + k * 3) % 5 > 1, ...((i / 20) % 7 === k ? { seated: true } : {}), ...((i / 20) % 6 === k ? { lying: true } : {}) }); // prettier-ignore
    const f = { t, officer: hurt(officer, 0), others: others?.map((o, k) => hurt(o, k + 1)) };
    steps.push(f);
    const n = 1 + (others?.length ?? 0);
    const all = [...Array(n + 2).keys()];
    out.push({
      out: all.map((k) => (frameOf(f, k) ? isOut(frameOf(f, k)) : null)),
      eyes: all.map((k) => (frameOf(f, k) ? partnerEye(frameOf(f, k)) : null)),
      to: all.slice(0, n).flatMap((me) => [-1, ...all.slice(0, n)].flatMap((cur) => [0, 1].map((s) => watchTarget(f, me, cur, s)))), // prettier-ignore
    });
  }
  put(`watch ${c} ${seed}`, steps, out);
}

// ---- thrown ----
// A slope that is the same everywhere, so both sides can work out how high it is.
const slope = { terrain: { at: { x: -400, z: -400 }, cell: 800, heights: [[0, 80], [40, 120]] } }; // prettier-ignore
const high = (x, z) => (x + 400) * 0.1 + (z + 400) * 0.05;
if (Math.abs(heightAt(slope, 13, -57) - high(13, -57)) > 1e-9)
  throw Error('the slope is not what it was meant to be');
const bodies = [];
for (const [c, seed] of [
  ['bank-heist', 1],
  ['bank-heist', 11],
  ['cartel-shootout', 1],
  ['bar-fight', 1],
  ['bar-fight', 7],
]) {
  // prettier-ignore
  const { rec } = tape(c, seed);
  const of = (name, get) => {
    const l = rec.frames.map((f) => ({ t: f.t, body: get(f) ?? null }));
    if (l.some((x) => x.body)) bodies.push([`${c} ${seed} ${name}`, l]);
  };
  of('officer', (f) => f.officer.body);
  of('suspect', (f) => f.driver.ragdoll);
  for (let i = 0; i < 3; i++) of('extra ' + i, (f) => f.extras?.[i]?.ragdoll);
  for (let i = 0; i < 3; i++) of('civilian ' + i, (f) => f.civilians?.[i]?.body);
}
// Joints on top of each other, joints left out, and a body in one line: what it falls back on.
const flat = Array(45).fill(0);
const line = flat.map((_, i) => (i % 3 === 1 ? i / 30 : 0));
bodies.push(['odd bodies', [flat, line, line.slice(0, 20), [], flat.map((_, i) => Math.sin(i * i)), flat.map((_, i) => (i % 3 ? 0 : i))].map((body, i) => ({ t: i / 30, body }))]); // prettier-ignore
for (const hilly of [false, true]) {
  setTerrain(hilly ? slope : {});
  for (const [name, l] of bodies) {
    const tumble = createTumbleCam();
    const steps = [];
    const out = [];
    for (let i = 0; i < l.length; i++) {
      // The same moment twice, a jump back and a jump ahead come up in the video.
      const { t, body } = l[i % 97 === 96 ? i - 30 : i % 50 === 49 ? i - 1 : i];
      if (body) see('limp');
      const cam = new THREE.PerspectiveCamera();
      cam.position.set(Math.sin(i) * 2, 1.3, 4);
      cam.rotation.set(0.3, i / 9, 0.1, 'YXZ');
      const was = lens(cam);
      const lift = hilly ? 60 : 0;
      const up = body && body.map((x, j) => (j % 3 === 1 ? x + lift : x));
      const fx = [1, 0.5, 0][i % 3];
      tumble.apply(cam, up ?? undefined, t, fx);
      steps.push({ was, t, body: up, fx });
      out.push(lens(cam));
    }
    put(`thrown, ${name}${hilly ? ', on a slope' : ''}`, { hilly, steps }, out);
  }
}
setTerrain({});

// ---- switching the bodycam off ----
for (const reason of ['cleared', 'escaped', 'warned', 'ticketed', 'officerDown']) {
  const inc = CATALOG.incidents.find((i) => i.id === 'traffic-stop');
  const w = createWorld(CATALOG.levels[inc.level], inc, { seed: 1, driverMode: 'random' });
  const live = [];
  const now = [];
  for (let i = 0; i < 260; i++) {
    if (i === 60) endMission(w, reason === 'cleared' ? 5 : 1, reason);
    stepAll(w, [emptyInput(w)]);
    const { ended, endReason, endAt } = w.mission;
    live.push({ ended, endReason: endReason ?? null, endAt, t: w.t - 0.01 });
    now.push(camOffClock(w, w.t - 0.01));
  }
  put(`off, live, ${reason}`, live, now);
  const { events } = toRecording(w);
  if (events.some((e) => e.type === 'camOff')) see('camOff');
  const ts = [...Array(300).keys()].map((i) => i / 30);
  put(`off, video, ${reason}`, { events, ts }, ts.map((t) => camOffClockAt(events, t))); // prettier-ignore
}
const us = [...Array(700).keys()].map((i) => i / 200 - 0.2);
put('off, looks', us, us.map(camOffLook));
console.log('met: ' + JSON.stringify(met));
