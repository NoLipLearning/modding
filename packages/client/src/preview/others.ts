// PREVIEW ONLY: the people who aren't suspects, up close, in a real call with the real rules.
// /others.html?show=medic|handler|walker|fire|officer|suspect&n=0 (which of them). `frameAt(seconds)` plays on and draws; the
// camera stays in front of them. &far=2.2 stands further off, &round=1.5 to their side, &act=chat waits for a passer-by doing that.
// An officer is your co-op partner: &act=order|talk|aim|hurt|down|cuffed is what goes on.
import { buildCatalog } from '@ci/shared';
import {
  addOfficer,
  createShift,
  createWorld,
  emptyInput,
  issueCommand,
  lightFire,
  shiftWorld,
  startRagdoll,
  step,
  stepAll,
  stepShift,
  type World,
} from '@ci/sim';
import { mouths } from '../audio/mouthTrack';
import { QUALITY } from '../quality';
import { createRenderer } from '../render/renderer';
import { setRenderTime } from '../render/timeOfDay';
import { createWorldViews } from '../views';

const q = new URLSearchParams(location.search);
const files = <T>(m: Record<string, T>) => Object.values(m);
const catalog = buildCatalog(
  files(import.meta.glob('../../../../content/levels/*.json', { eager: true, import: 'default' })),
  files(import.meta.glob('../../../../content/incidents/*.json', { eager: true, import: 'default' })),
);
const show = q.get('show') ?? 'medic';
const n = Number(q.get('n') ?? 0);
const seed = Number(q.get('seed') ?? 3);
let w: World;
let tick: () => void;
if (show === 'walker') {
  const s = createShift(catalog.levels.neighborhood!, {
    seed,
    incidents: catalog.incidents,
    length: 1200,
    time: 'day',
  });
  s.nextCallAt = s.nextOnViewAt = 1e9;
  w = shiftWorld(s);
  tick = () => void stepShift(s, [emptyInput(w)]);
} else {
  const call = catalog.incidents.find((i) => i.id === 'traffic-stop')!;
  w = createWorld(catalog.levels[call.level]!, call, {
    seed,
    driverMode: 'comply',
    twists: 'none',
    ...(show === 'handler' ? { k9: true } : {}),
  });
  tick = () => step(w, emptyInput(w));
  if (show === 'officer') {
    const mate = addOfficer(w);
    const doing = q.get('act') ?? 'talk';
    const says = { order: 'hands', talk: 'license' }[doing] as 'hands' | undefined;
    tick = () => {
      const at = Math.round(w.t * 30);
      const o = w.officers[mate]!;
      if (at === 100 && doing === 'cuffed') Object.assign(w.driver, { state: 'cuffed' });
      if (at === 100 && doing === 'hurt') o.hp -= 30;
      if (at === 100 && doing === 'down') Object.assign(o, { hp: 0, alive: false, down: { at: w.t, until: w.t + 60, prog: 0, heldAt: -1 } }); // prettier-ignore
      stepAll(w, [
        emptyInput(w),
        {
          ...emptyInput(w, mate),
          ...(at > 40 && doing === 'aim' ? { weapon: 1 as const, aim: true } : {}),
          ...(at === 100 && says ? { command: says } : {}),
        },
      ]);
    };
  }
}
setRenderTime('day');
const views = createWorldViews(w.level, 8);
views.setSpeechScene(w.incident.id, w.seed);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0, flash: 0, recon: false, fade: 0 };
let seen = 0;
const one = () => {
  tick();
  for (; seen < w.events.length; seen++) {
    const e = w.events[seen]!;
    views.officerAct(e);
    if (show === 'officer' && (e.type === 'cmd' || e.type === 'ask'))
      mouths.mime('officer', e.text, e.dur ?? 2, () => w.t);
    if (e.type === 'speak' && e.who === 'medic') mouths.mime('medic', e.text, e.dur ?? 2, () => w.t);
  }
  views.applyFrame(w.frames.at(-1)!);
  if (show === 'officer') views.applyTeammates(w.frames.at(-1)!);
};
if (show === 'officer') views.setTeammates(['You', 'Unit 2'], 0);
for (let i = 0; i < 45; i++) one();
if (show === 'medic') {
  Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
  issueCommand(w, 'ems');
}
if (show === 'fire')
  lightFire(w, { x: w.officer.pos.x + 5, y: 0, z: w.officer.pos.z + 5, size: 1.2, cause: 'bin' });
if (q.has('bang')) {
  for (let i = 0; i < 60; i++) one();
  const p = w.walkers[n]!.pos;
  w.events.push({ t: w.t, type: 'shot', from: { x: p.x + 9, y: 1.4, z: p.z } } as never);
}
let who = n;
const body = () => {
  if (show === 'medic') return w.ems?.medics[who];
  if (show === 'handler') return w.k9?.handler;
  if (show === 'suspect') return w.driver; // &fall=1: knocked flat, as a ragdoll
  if (show === 'fire') return w.fireCrew?.men[who];
  if (show === 'officer') return { pos: w.officers[1]!.pos, yaw: w.officers[1]!.yaw + Math.PI };
  return w.walkers[who];
};
const there = () => {
  const act = q.get('act');
  if (show === 'handler') return !!w.k9 && w.k9.phase !== 'waiting';
  if (show === 'fire') return !!body() && !w.fireCrew!.men[who]!.gone;
  if (show !== 'walker' || !act) return !!body();
  const at = w.walkers.findIndex((x) => x.life?.act === act || x.react?.mode === act);
  if (at >= 0) who = at;
  return at >= 0;
};
for (let i = 0; i < 30 * 240 && !there(); i++) {
  one();
}
if (q.get('fall')) {
  Object.assign(w.driver, { state: 'down', pos: { ...w.officer.pos, x: w.officer.pos.x + 2.5 } });
  one();
  startRagdoll(w, 'shot', { particle: 1, dir: { x: 0.9, y: 0.2, z: 0.3 }, speed: 4 });
}
const t0 = w.t;
const round = Number(q.get('round') ?? 0.35);
const far = Number(q.get('far') ?? 1.9);
const frameAt = (t: number): string => {
  while (w.t < t0 + t) one();
  const b = body()!;
  const [dx, dz] = [Math.sin(b.yaw + round), Math.cos(b.yaw + round)];
  const h = Number(q.get('h') ?? 1.35);
  views.camera.position.set(b.pos.x + dx * far, h + 0.1, b.pos.z + dz * far);
  views.camera.lookAt(b.pos.x, h - 0.22, b.pos.z);
  views.camera.fov = 45;
  views.camera.updateProjectionMatrix();
  views.applyFrame(w.frames.at(-1)!);
  if (show === 'officer') views.applyTeammates(w.frames.at(-1)!);
  out.render(views.scene, views.camera, post, 1 / 30);
  return (w.frames.at(-1) as { acting?: object }).acting ? 'acting' : '';
};
Object.assign(window, { frameAt, world: w });
frameAt(0);
document.title = 'ready';
