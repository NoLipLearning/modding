// PREVIEW ONLY: the ambulance crew at work, with the real rules, from any side.
// /medics.html?do=hurt|dead|fine|od|sit (sit: nobody called, he is still in his car; od: with &call=slumped-driver)&on=scene|van|a|b|gurney&from=3,1.7,4&look=0,0.6,0 (from the thing `on` names, turned with it)
// window.frameAt(seconds after they pull up) plays on and draws one picture, and says who is doing what.
// window.shoot({on, from, look, fov}) points the camera somewhere else first.
import { buildCatalog } from '@ci/shared';
import { createWorld, emptyInput, issueCommand, stagePatient, step } from '@ci/sim';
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
const call = catalog.incidents.find((i) => i.id === (q.get('call') ?? 'traffic-stop'))!;
const w = createWorld(catalog.levels[call.level]!, call, {
  seed: Number(q.get('seed') ?? 3),
  // The one at the wheel who would have run is the overdose.
  driverMode: q.get('do') === 'od' ? 'flee' : 'comply',
  twists: 'none',
  // &boom=1: the ambulance blows up as it drives off.
  ...(q.has('boom') ? { boom: Number(q.get('boom')) } : {}),
});
setRenderTime(q.has('night') ? 'night' : 'day');
const views = createWorldViews(w.level, 8);
views.setSpeechScene(w.incident.id, w.seed);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0, flash: 0, recon: false, fade: 0, smoke: null };
let seen = 0;
const said: string[] = [];
const one = () => {
  step(w, emptyInput(w));
  for (; seen < w.events.length; seen++) {
    const e = w.events[seen]!;
    views.officerAct(e);
    if (e.type !== 'speak') continue;
    said.push(`${e.who}: ${e.text}`);
    if (e.who === 'medic') mouths.mime('medic', e.text, e.dur ?? 2, () => w.t);
  }
  views.applyFrame(w.frames.at(-1)!);
};
for (let i = 0; i < 45; i++) one();
const what = q.get('do') ?? 'hurt';
if (what !== 'od' && what !== 'sit') {
  // Out of his car first.
  stagePatient(w, 'out');
  for (let i = 0; i < 300 && w.driver.state !== 'standing'; i++) one();
}
// Out in the road, where the camera can see him.
if (what !== 'sit') {
  stagePatient(w, what as 'hurt' | 'dead' | 'fine' | 'od');
  issueCommand(w, 'ems');
}
for (let i = 0; what !== 'sit' && i < 30 * 90 && !w.ems?.medics.length; i++) one();
const t0 = w.t;
const v3 = (s: string) => s.split(',').map(Number) as [number, number, number];
type Shot = { on: string; from: string; look: string; fov: number };
const shot: Shot = {
  on: q.get('on') ?? 'scene',
  from: q.get('from') ?? '3,1.7,4',
  look: q.get('look') ?? '0,0.6,0',
  fov: Number(q.get('fov') ?? 50),
};
const target = (): { pos: { x: number; z: number }; yaw: number } => {
  const e = w.ems;
  const van = w.cars.find((c) => c.ambulance);
  if (shot.on === 'van' && van) return van;
  if (shot.on === 'a' && e?.medics[0]) return e.medics[0];
  if (shot.on === 'b' && e?.medics[1]) return e.medics[1];
  if (shot.on === 'gurney' && e) return e.gurney;
  return { pos: w.driver.pos, yaw: 0 };
};
const frameAt = (t: number): string => {
  while (w.t < t0 + t) one();
  views.applyFrame(w.frames.at(-1)!);
  const { pos, yaw } = target();
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const at = ([x, y, z]: [number, number, number]) =>
    [pos.x + x * c + z * s, y, pos.z - x * s + z * c] as const;
  const cam = views.camera;
  cam.position.set(...at(v3(shot.from)));
  cam.fov = shot.fov;
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  cam.lookAt(...at(v3(shot.look)));
  out.render(views.scene, cam, post, 1 / 30);
  return `${t.toFixed(1)} ${w.ems?.phase ?? ''} ${(w.ems?.medics ?? []).map((m) => (m as { act?: string }).act).join('/')} ${said.at(-1) ?? ''}`;
};
Object.assign(window, { frameAt, world: w, shoot: (s: Partial<Shot>) => Object.assign(shot, s) });
frameAt(0);
document.title = 'ready';
