// The bodycam's hands and tools (chestReplay) over whole recordings, played, paused, sped up, sought and cut: everything the
// old code tells the hands, the wires, the mist and the sound of the tools, against what the C# tells them.
import process from 'node:process';
import { registerHooks } from 'node:module';
import { surfaceAt } from '@ci/shared';
import { frameAt } from '../../../../packages/client/src/video/frames.ts';
import { CATALOG, pinned, put, tape } from '../kit.mjs';
pinned(
  'client/src/video/chestReplay.ts', 'client/src/chestCues.ts', 'client/src/audio/toolSounds.ts',
  'client/src/render/taserWires.ts', 'sim/src/equipment.ts', 'sim/src/extinguisher.ts',
); // prettier-ignore

// (sprayMist.ts has newer clouds than reference/typescript; the two small ones used here, mistFromEvent and puffFromEvent, are the same.)
let log = [];
const n = (v) =>
  v === undefined || v === null ? null : Number.isFinite(v) || typeof v !== 'number' ? v : String(v);
const v3 = (v) => (v ? [v.x, v.y, v.z] : null);
const say = (...a) => void log.push(a.map((x) => (x && typeof x === 'object' && 'x' in x ? v3(x) : n(x))));

// The tool sounds go through the names and loudnesses that samples.ts is asked for.
globalThis.heardTool = (name, vol) => say('sound', name, vol);
const stub = (text) => ({
  url: 'data:text/javascript,' + encodeURIComponent(text),
  shortCircuit: true,
  format: 'module',
});
registerHooks({
  resolve: (name, from, next) =>
    from.parentURL?.includes('/audio/toolSounds') && name === './samples'
      ? stub(
          'export const hasSample = () => false; export const playSample = (n, d, v) => (globalThis.heardTool(n, v), true);',
        )
      : from.parentURL?.includes('/audio/toolSounds') && name === './sfx'
        ? stub('export const synth = { log() {}, out: () => null };')
        : next(name, from),
});
const { createChestReplay } = await import('../../../../packages/client/src/video/chestReplay.ts');
const THREE = await import('three');

/** Hands, wires, mist and people that only write down what they are told. ReplayTools.cs has the same ones. */
function stage(withRest) {
  let [sets, arc, press, due, landed, yaw] = [0, 0, 0, [], 0, 0];
  const chest = {
    set(w, aim, recoil, bx, by, fl, reload, dt) {
      sets++;
      if (arc > 0) arc--;
      for (; due.length && due[0] <= sets; landed++) due.shift();
      say('set', w, aim, recoil, bx, by, fl, reload, dt);
    },
    pistolState: (e) => say('pistol', e),
    shot: (y) => (due.push(sets + 8), say('shot', y)),
    settle: () => ((due = []), say('settle')),
    dryFire: () => say('dry'),
    taserState: (s) => say('taser', s.armed, s.linked, s.left),
    taserFired: () => ((arc = 5), say('zap')),
    sprayState: (k) => say('spray', k),
    sprayPressed: () => (press++, say('press')),
    longGunLook: (id) => say('long', id),
    moving: (m) => ((yaw = m.yaw), say('moving', m.yaw, m.pitch, m.speed, m.wall, m.fx)),
    muzzleWorld: () => new THREE.Vector3(sets * 0.01, 1.4, yaw),
    sprayLook: () => ({ guard: (press * 0.3 + sets * 0.01) % 1 }),
    taserLook: () => ({ arc: arc > 0 }),
    pistolLook: () => ({ landed }),
  };
  const holds = (x) => ({ tools: { tip: () => new THREE.Vector3(x, 1.3, sets * 0.001) } });
  const spine = (x) => ({ pivots: { spine: { getWorldPosition: (o) => o.set(x, 1.1, sets * 0.002) } } });
  const views = {
    driver: spine(3), extras: [spine(4), { pivots: {} }], teammates: [undefined, holds(7)], officer: holds(9), camera: { position: { x: 1, y: 2, z: 3 } },
  }; // prettier-ignore
  // Wires as simple as they get: joined until one update finds neither end.
  let pairs = [];
  let lying = 0;
  const wires = {
    fired(oi, from, to, hit, air, ground) {
      say('wire', oi, from, to, hit, air, ground);
      pairs = pairs.filter((p) => p.oi !== oi);
      pairs.push({ oi, hit, attached: false });
    },
    update(dt, ends) {
      say('wires', dt);
      for (const p of [...pairs]) {
        const e = ends(p.oi);
        say('ends', p.oi, e.muzzle, e.target, e.live, e.ground);
        p.attached = p.hit && !!e.target;
        if (!e.muzzle && !p.attached) {
          pairs.splice(pairs.indexOf(p), 1);
          lying++;
        }
      }
    },
    look: () => pairs.map((p) => ({ oi: p.oi, attached: p.attached })),
    lying: () => lying,
    clear: () => ((pairs = []), (lying = 0), say('noWires')),
  };
  const mist = {
    fired: (nozzle, eye, dir, range, cone, powder, thick) =>
      say('mist', nozzle, eye, dir, range, cone, powder, thick),
    update: (dt, cam) => say('mists', dt, cam),
    clear: () => say('noMist'),
  };
  return { chest, views, ...(withRest ? { wires, mist } : {}) };
}

const at = (x, y, z) => ({ x, y, z });
/** What the dice of a call seldom throw, put in between what did happen. */
function spice(rec) {
  const a = at(1, 1.5, 2);
  const more = [
    ...[3, 3.4].map((t) => ({ t, type: 'taser', hit: true, si: 1, a, b: at(2, 1.2, 4) })),
    { t: 5, type: 'tased', si: 1 }, { t: 5.5, type: 'getUp', si: 0, pos: a }, { t: 6, type: 'getUp', si: 1, pos: a },
    { t: 6.4, type: 'reload', weapon: 'taser' }, { t: 9, type: 'taser', hit: false, a, b: at(1, 1.5, 11) }, { t: 9.1, type: 'taser', hit: false, oi: 1, a, b: at(1, 1.5, 9) },
    { t: 10, type: 'extinguisher', phase: 'take' }, { t: 10.1, type: 'extinguisher', phase: 'puff', a, b: at(3, 0.5, 6) },
    { t: 10.2, type: 'extinguisher', phase: 'puff', oi: 1, a, b: at(3, 0.5, 6) }, { t: 10.3, type: 'extinguisher', phase: 'puff', a }, { t: 10.4, type: 'extinguisher', phase: 'puff' },
    { t: 11, type: 'spray', hit: false, oi: 1, a, b: at(2, 1, 5) }, { t: 11.2, type: 'spray', hit: false, oi: 2, a, b: at(2, 1, 5) },
    ...[...Array(17).keys()].map((i) => ({ t: 12 + i * 0.2, type: 'shot', by: 'officer', ...(i === 4 ? { gun: 'rifle' } : {}) })),
    { t: 15.6, type: 'shot', by: 'driver' }, { t: 16, type: 'reload', weapon: 'pistol' }, { t: 16.5, type: 'dryFire' }, { t: 16.7, type: 'dryFire', oi: 1 },
    { t: 19, type: 'taser', hit: true, oi: 1, a, b: at(2, 1.2, 4) }, { t: 20, type: 'cuffed' }, { t: 21, type: 'taser', hit: true, si: 2, a, b: at(2, 1.2, 4) }, { t: 23, type: 'down', si: 2, pos: a, dead: true },
    ...[...Array(7).keys()].map((i) => ({ t: 25 + i, type: 'spray', hit: true, a, b: at(2, 1, 5) })),
  ]; // prettier-ignore
  // And tools in the hand for all that.
  const frames = rec.frames.map((f) => {
    const weapon = f.t < 11 ? 2 : f.t < 18.5 ? 1 : f.t < 24 ? 2 : f.t < 33 ? 3 : 4;
    return { ...f, officer: { ...f.officer, weapon, ...(weapon === 4 ? { lg: 'rifle' } : {}), ...(f.t > 36 ? { seated: true } : {}), ...(f.t > 38 ? { alive: false } : {}) } };
  }); // prettier-ignore
  return { ...rec, frames, events: [...rec.events, ...more].sort((x, y) => x.t - y.t) };
}

const wanted = [
  'shot',
  'reload',
  'dryFire',
  'taser',
  'getUp',
  'cuffed',
  'down',
  'spray',
  'extinguisher',
  'tased',
];
const jobs = [
  ...['traffic-stop', 'bank-heist', 'bar-fight'].flatMap((c) => [1, 7, 11].map((s) => [c, s])), ['cartel-shootout', 1], ['test-drive', 1], ['ride-along', 1],
  ['bar-fight', 7, 2], ['cartel-shootout', 1, 2], ['traffic-stop', 1, 1, true], ['bank-heist', 7, 1, true], ['bar-fight', 7, 2, true],
]; // prettier-ignore
const met = {};
for (const [job, [call, seed0, officers = 1, spiced]] of jobs.entries()) {
  let { rec } = tape(call, seed0, { officers });
  if (spiced) rec = spice(rec);
  rec = {
    incidentId: rec.incidentId, duration: rec.duration, events: rec.events.filter((e) => wanted.includes(e.type)),
    frames: rec.frames.map((f) => ({ t: f.t, officer: f.officer, driver: f.driver, others: f.others })),
  }; // prettier-ignore
  const level = CATALOG.levels[CATALOG.incidents.find((i) => i.id === call).level];
  let seed = 9000 + job;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), (seed >>> 5) / 2 ** 27);
  const of = (l) => l[Math.floor(rnd() * l.length)];
  const rest = job !== 4;
  const tools = createChestReplay(stage(rest));
  let [t, ei, cam, ground] = [0, 0, 0, null];
  const [todo, out, floors] = [[], [], []];
  const until = (to, live) => {
    while (ei < rec.events.length && rec.events[ei].t <= to) tools.event(rec.events[ei++], live, cam);
  };
  function act(x) {
    todo.push(x);
    log = [];
    if (x[0] === 'level') tools.setLevel((ground = level));
    else if (x[0] === 'cam') cam = x[1];
    else if (x[0] === 'seek') {
      tools.reset();
      [t, ei] = [x[1], 0];
      until(t, false);
    } else if (x[0] === 'cut') until((t = x[1]), false);
    else {
      const [, to, dt, bx, by, first] = x;
      t = to;
      until(t, true);
      const f = frameAt(rec.frames, t);
      const fo = cam ? f.others[cam - 1] : f.officer;
      if (ground) floors.push(surfaceAt(ground, fo.pos.x, fo.pos.z));
      tools.pose(fo, cam, t, bx, by, dt);
      tools.update(f, cam, t, dt, first);
    }
    const k = tools.look(cam, t);
    out.push([log, k.ammo, k.reload, k.taserArmed, k.pepper]);
    for (const [w, y] of log) met[w === 'sound' ? y : w] = (met[w === 'sound' ? y : w] ?? 0) + 1;
  }
  const picture = (dt, speed) =>
    act([
      'picture',
      Math.min(rec.duration, t + dt * speed),
      dt * speed,
      Math.sin(t * 9) * 0.01,
      Math.cos(t * 7) * 0.02,
      rnd() < 0.9,
    ]);
  // Once right through, as somebody watches it.
  act(['seek', 0]);
  picture(1 / 30, 1);
  act(['level']);
  while (t < rec.duration) picture(1 / 30, 1);
  // Then all over the place.
  for (let i = 0; i < 45; i++) {
    const what = rnd();
    if (what < 0.35) act(['seek', rnd() * rec.duration]);
    else if (what < 0.5) act(['cut', Math.min(rec.duration, t + rnd() * 9)]);
    else if (what < 0.6 && officers > 1) act(['cam', 1 - cam]);
    const speed = of([1, 1, 4, 1.5, 0.35, 0]);
    for (let k = 5 + rnd() * 25; k > 0; k--) picture(of([1 / 60, 1 / 30, 0.05]), speed);
  }
  put(`${call} ${seed0} ${officers} ${spiced ? 'spiced' : 'as it was'}`, { rec, todo, floors, rest }, out);
}
console.log(
  'told: ' +
    Object.entries(met)
      .map(([k, v]) => `${k} ${v}`)
      .join(', '),
);
process.exit(0);
