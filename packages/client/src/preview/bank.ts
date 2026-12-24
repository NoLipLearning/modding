// PREVIEW ONLY: the bank heist in the town, played by script and filmed from anywhere.
// /bank.html?route=fight|text|keys|flee  then shot(seconds, [x,y,z], [x,y,z], fov): eye and look in the
// bank's own metres (street door 7,12). Without an eye it is the officer's own view.
import { buildCatalog } from '@ci/shared';
import { callLooks, createWorld, emptyInput, sceneChoices, step, type DriverMode, type World } from '@ci/sim';
import { findPath } from '../../../sim/src/nav';
import { QUALITY } from '../quality';
import { createRenderer } from '../render/renderer';
import { setRenderTime } from '../render/timeOfDay';
import { createChestRig } from '../render/viewmodel';
import { createWorldViews } from '../views';

const q = new URLSearchParams(location.search);
const all = <T>(m: Record<string, T>) => Object.values(m);
const catalog = buildCatalog(
  all(import.meta.glob('../../../../content/levels/*.json', { eager: true, import: 'default' })),
  all(import.meta.glob('../../../../content/incidents/*.json', { eager: true, import: 'default' })),
);
const call = catalog.incidents.find((i) => i.id === 'bank-heist')!;
/** The way through each route takes, by the words on the choices. */
const ROUTES: Record<string, [DriverMode, string[]]> = {
  fight: [
    'fight',
    ["Text him. Say you're outside.", 'Say nothing', "What's on your face?", 'What did you think was in it?'],
  ],
  text: [
    'comply',
    [
      "Text him. Say you're outside.",
      'Yeah. Hop in.',
      'Let these people go',
      "Ma'am, you're coming with me",
      "It's over. Put it down.",
    ],
  ],
  keys: ['flee', ['Give me your keys', 'How long is left on it?', "It's over. Put it down."]],
  flee: [
    'flee',
    ["Text him. Say you're outside.", 'Hands! Let me see your hands!', "It's over. Put it down."],
  ],
};
const [mode, wants] = ROUTES[q.get('route') ?? 'keys']!;
setRenderTime((q.get('time') ?? 'dusk') as Parameters<typeof setRenderTime>[0]);
const w: World = createWorld(catalog.levels.neighborhood!, call, { seed: 5, driverMode: mode });
w.officer.hp = 1e6;
const site = w.site!;
const views = createWorldViews(w.level, 8);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const looks = callLooks(call, w.seed);
views.setSpeechScene(call.id, w.seed);
views.setExtras(looks.extras);
views.setDriverLook(looks.driver);
views.setCivilians(call.civilians, looks.civilians);
const chest = createChestRig(views.camera);
const walk = (to: { x: number; z: number }) => {
  const input = emptyInput(w);
  const o = w.officer.pos;
  if (Math.hypot(to.x - o.x, to.z - o.z) < 0.5) return input;
  const n = findPath(w.level, o, { x: to.x, y: 0, z: to.z })?.[0] ?? to;
  return { ...input, yaw: Math.atan2(o.x - n.x, o.z - n.z), move: { x: 0, z: 1 } };
};
let seen = 0;
let said = '';
const tick = () => {
  const f = w.mission.flags;
  const p = site.points!;
  const rideDone = w.scene?.done.some((d) => call.scenes![d.i]!.id === 'ride');
  const kid = f.includes('lured') && !f.includes('warned') && !f.includes('kidGone');
  const at = !rideDone ? p.rideStart! : kid ? p.frontStep! : p.doorSpot!;
  const off = !rideDone ? 1 : kid ? 1.5 : 0;
  const input = walk({ x: at.x + off, z: at.z + off });
  const open = sceneChoices(w);
  if (open.length)
    input.ask = (wants.map((x) => open.find((o) => o.choice.label === x)).find(Boolean) ?? open[0]!).id;
  step(w, input);
  for (; seen < w.events.length; seen++) {
    const e = w.events[seen]!;
    views.officerAct(e);
    if (e.type === 'speak') said = `${e.t.toFixed(1)} ${e.who}: ${e.text}`;
  }
};
type V3 = [number, number, number];
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0.5, flash: 0, recon: false, fade: 0 };
/** Plays on to `t` and draws it. Every frame of the last two seconds is applied, so arms ease as in play. */
const shot = (t: number, eye?: V3, look: V3 = [6, 1, 6], fov = 60): string => {
  while (w.t < t && !w.mission.ended) {
    tick();
    if (w.t > t - 2) views.applyFrame(w.frames.at(-1)!);
  }
  const o = w.officer.pos;
  const cam = views.camera;
  if (eye) cam.position.set(-23.5 + eye[0], eye[1], -153 + eye[2]);
  else cam.position.set(o.x, 1.5, o.z);
  cam.fov = fov;
  cam.updateProjectionMatrix();
  cam.lookAt(-23.5 + look[0], look[1], -153 + look[2]);
  chest.set(0, 0, 0, 0, 0, false);
  out.render(views.scene, cam, post, 1 / 30);
  return said;
};
/** When a flag goes up on this route (no drawing), to start a film just before it. The page is spent after. */
const when = (flag: string): number => {
  while (!w.mission.flags.includes(flag) && !w.mission.ended && w.t < 300) tick();
  return w.t;
};
Object.assign(window, { shot, when, world: w });
document.title = 'ready';
