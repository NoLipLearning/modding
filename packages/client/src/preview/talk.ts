// PREVIEW ONLY: a call's opening scene as it plays, seen by the officer standing at the window, a
// frame at a time, for making short clips. /talk.html?from=60&eye=0.2,1.6,0.9  then window.frameAt(s)
import { buildCatalog, dist2d, suspectSlot } from '@ci/shared';
import { callLooks, createWorld, emptyInput, pointAt, step, type World } from '@ci/sim';
import { mouths } from '../audio/mouthTrack';
import { QUALITY } from '../quality';
import { eventGesture, gestureDur, gestureLook, type GestureId } from '../render/gestures';
import { createRenderer } from '../render/renderer';
import { createChestRig } from '../render/viewmodel';
import { createWorldViews } from '../views';

const q = new URLSearchParams(location.search);
const files = <T>(m: Record<string, T>) => Object.values(m);
const catalog = buildCatalog(
  files(import.meta.glob('../../../../content/levels/*.json', { eager: true, import: 'default' })),
  files(import.meta.glob('../../../../content/real/*.json', { eager: true, import: 'default' })),
);
const call = catalog.incidents.find((i) => i.id === (q.get('call') ?? 'real-eighty-dollar-ticket'))!;
const w: World = createWorld(catalog.levels[call.level]!, call, { seed: 1, driverMode: 'asHappened' });
const views = createWorldViews(w.level, 8);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const looks = callLooks(call, w.seed);
views.setSpeechScene(call.id, w.seed, true);
views.setDriverLook(looks.driver);
views.setCivilians(call.civilians, looks.civilians);
const chest = createChestRig(views.camera);

let said = '';
let saidTill = 0;
let hands: { id: GestureId; t: number } | null = null;
let seen = 0;
const tick = () => {
  const at = pointAt(w, 'driverDoor')!;
  const o = w.officer.pos;
  const eyes = w.driver.pos;
  const far = dist2d(o, at) > 0.5;
  const to = far ? at : eyes;
  step(w, {
    ...emptyInput(w),
    yaw: Math.atan2(-(to.x - o.x), -(to.z - o.z)),
    move: { x: 0, z: far ? 1 : 0 },
  });
  for (; seen < w.events.length; seen++) {
    const e = w.events[seen]!;
    const g = eventGesture(e);
    if (g) hands = { id: g, t: e.t };
    if (e.type !== 'speak') continue;
    said = e.text;
    saidTill = e.t + (e.dur ?? 2);
    const slot = suspectSlot(call.id, 0, w.driver.personality?.id);
    if (e.who === 'driver') mouths.mime(slot, e.text, e.dur ?? 2, () => w.t);
  }
};
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0.5, flash: 0, recon: false, fade: 0 };
const [side, up, ahead] = (q.get('eye') ?? '0,1.55,0').split(',').map(Number) as [number, number, number];
/** Plays on to `t` seconds after she is first spoken to, and draws it. */
let start = -1;
const frameAt = (t: number): number => {
  while (start < 0) {
    tick();
    if (w.events.some((e) => e.type === 'speak')) start = w.t;
  }
  while (w.t < start + t) {
    tick();
    // Every frame, so that heads and arms ease along as they do in play.
    if (w.t > start + t - 2) views.applyFrame(w.frames.at(-1)!);
  }
  const [o, d] = [w.officer.pos, w.driver.pos];
  const cam = views.camera;
  cam.position.set(o.x + side, up, o.z + ahead);
  cam.fov = Number(q.get('fov') ?? 52);
  cam.updateProjectionMatrix();
  cam.lookAt(d.x + 0.2, d.y + Number(q.get('look') ?? 1.05), d.z);
  chest.set(0, 0, 0, 0, 0, false);
  chest.gesture(hands && w.t - hands.t < gestureDur(hands.id) ? gestureLook(hands.id, w.t - hands.t) : []);
  document.getElementById('c')!.textContent = w.t < saidTill ? said : '';
  out.render(views.scene, cam, post, 1 / 30);
  return w.t - start;
};
Object.assign(window, { frameAt, world: w });
frameAt(Number(q.get('from') ?? 0));
document.title = 'ready';
