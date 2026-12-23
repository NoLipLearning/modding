// PREVIEW ONLY: a call's opening scene as it plays, seen by the officer standing at the window, a
// frame at a time, for making short clips. /talk.html?from=60&eye=0.2,1.6,0.9  then window.frameAt(s)
// An ordinary call: &call=domestic-3b&ask=happened@6,hurt@14 (questions, seconds in). The
// officer walks straight at them, so pick a call with nothing in between.
import { buildCatalog, dist2d, speakerSlot, suspectSlot } from '@ci/shared';
import { callLooks, createWorld, emptyInput, pointAt, step, type World } from '@ci/sim';
import { mouths } from '../audio/mouthTrack';
import { QUALITY } from '../quality';
import { eventGesture, gestureDur, gestureLook, type GestureId } from '../render/gestures';
import { createRenderer } from '../render/renderer';
import { createChestRig } from '../render/viewmodel';
import { createWorldViews } from '../views';

const q = new URLSearchParams(location.search);
const files = <T>(m: Record<string, T>) => Object.values(m);
const levels = files(
  import.meta.glob('../../../../content/levels/*.json', { eager: true, import: 'default' }),
);
const calls = files(
  import.meta.glob('../../../../content/incidents/*.json', { eager: true, import: 'default' }),
);
const real = files(import.meta.glob('../../../../content/real/*.json', { eager: true, import: 'default' }));
const id = q.get('call') ?? 'real-eighty-dollar-ticket';
const catalog = buildCatalog(levels, id.startsWith('real-') ? real : calls);
const call = catalog.incidents.find((i) => i.id === id)!;
const w: World = createWorld(catalog.levels[call.level]!, call, { seed: 1, driverMode: 'asHappened' });
const views = createWorldViews(w.level, 8);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const looks = callLooks(call, w.seed);
views.setSpeechScene(call.id, w.seed);
views.setDriverLook(looks.driver);
views.setCivilians(call.civilians, looks.civilians);
const chest = createChestRig(views.camera);

let start = -1;
const asks = (q.get('ask') ?? '')
  .split(',')
  .filter(Boolean)
  .map((a) => ({ id: a.split('@')[0]!, at: Number(a.split('@')[1]) }));
let said = '';
let saidTill = 0;
let hands: { id: GestureId; t: number } | null = null;
let seen = 0;
const tick = () => {
  const at = call.real ? pointAt(w, 'driverDoor')! : w.driver.pos;
  if (duo && start < 0) w.officer.pos = { ...w.driver.pos, x: w.driver.pos.x + 1.6 };
  const o = w.officer.pos;
  const eyes = w.driver.pos;
  const far = dist2d(o, at) > (call.real ? 0.5 : Number(q.get('near') ?? 1.9));
  const to = far ? at : eyes;
  const due = start >= 0 && asks[0] && w.t >= start + asks[0].at ? asks.shift()!.id : undefined;
  step(w, {
    ...emptyInput(w),
    ...(due ? { ask: due } : {}),
    yaw: Math.atan2(-(to.x - o.x), -(to.z - o.z)),
    move: { x: 0, z: far ? 1 : 0 },
  });
  for (; seen < w.events.length; seen++) {
    const e = w.events[seen]!;
    const g = eventGesture(e);
    if (g) hands = { id: g, t: e.t };
    views.officerAct(e);
    if (e.type !== 'speak' && e.type !== 'ask') continue;
    said = e.text;
    saidTill = e.t + (e.dur ?? 2);
    const slot =
      e.type === 'speak' && e.who === 'driver'
        ? suspectSlot(call.id, 0, w.driver.personality?.id)
        : speakerSlot(call.id, e);
    if (e.type === 'speak' && slot) mouths.mime(slot, e.text, e.dur ?? 2, () => w.t);
  }
};
/** &duo=1 or -1: the camera to one side or the other of the two of them. */
const duo = Number(q.get('duo') ?? 0);
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0.5, flash: 0, recon: false, fade: 0 };
const [side, up, ahead] = (q.get('eye') ?? '0,1.55,0').split(',').map(Number) as [number, number, number];
/** Plays on to `t` seconds after she is first spoken to, and draws it. */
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
  const [o, d] = [{ ...w.officer.pos }, { ...w.driver.pos }];
  if (duo) {
    // Side on to the suspect and the nearest bystander, both in the picture.
    const c = [...w.civilians].sort((a, b) => dist2d(a.pos, d) - dist2d(b.pos, d))[0]!.pos;
    const long = Math.max(0.1, dist2d(c, d));
    const back = duo * (1.3 + long * 0.75);
    const mid = { x: (c.x + d.x) / 2, z: (c.z + d.z) / 2 };
    Object.assign(o, { x: mid.x + ((c.z - d.z) / long) * back, z: mid.z - ((c.x - d.x) / long) * back });
    Object.assign(d, mid);
  }
  const cam = views.camera;
  cam.position.set(o.x + side, up, o.z + ahead);
  cam.fov = Number(q.get('fov') ?? 52);
  cam.updateProjectionMatrix();
  cam.lookAt(d.x + (duo ? 0 : 0.2), d.y + Number(q.get('look') ?? 1.05), d.z);
  chest.set(0, 0, 0, 0, 0, false);
  chest.gesture(
    hands && w.t - hands.t < gestureDur(hands.id)
      ? gestureLook(hands.id, w.t - hands.t, { seed: hands.t })
      : [],
  );
  document.getElementById('c')!.textContent = w.t < saidTill ? said : '';
  out.render(views.scene, cam, post, 1 / 30);
  return w.t - start;
};
/** Holds the scene where it is and shows one move of the officer's hands, `t` seconds in. */
const handAt = (id: string, t: number): void => {
  chest.set(0, 0, 0, 0, 0, false);
  chest.gesture(id ? gestureLook(id as GestureId, t, { seed: 1 }) : []);
  out.render(views.scene, views.camera, post, 1 / 30);
};
Object.assign(window, { frameAt, handAt, handDur: gestureDur, world: w });
frameAt(Number(q.get('from') ?? 0));
document.title = 'ready';
