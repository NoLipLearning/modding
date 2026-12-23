// PREVIEW ONLY: fleet services' drone on a patrol, with the real rules.
// /fleet.html?do=ammo|repair&wear=0.9&from=3,1.7,4&look=0,0.6,0 (from the crate or the hood; &eye=1: the officer's own eyes)
// window.frameAt(seconds after the radio call) plays on and draws one picture.
import { buildCatalog } from '@ci/shared';
import { carPoint, createShift, emptyInput, shiftWorld, stepShift, type FleetKind } from '@ci/sim';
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
const time = q.has('night') ? 'night' : 'day';
const shift = createShift(catalog.levels.neighborhood!, {
  seed: Number(q.get('seed') ?? 3),
  incidents: catalog.incidents,
  length: 1800,
  time,
});
shift.nextCallAt = shift.nextOnViewAt = 1e9;
setRenderTime(time);
const w = shiftWorld(shift);
const car = w.cars.find((c) => c.id === 'unit')!;
const kind = (q.get('do') ?? 'ammo') as FleetKind;
if (q.has('wear')) car.wear = Number(q.get('wear'));
if (q.has('flat')) car.flats = 1;
// Beside the front of the cruiser, looking at its hood.
w.officer.pos = carPoint(car, { x: 2.6, z: 4.2 });
const hood = carPoint(car, { x: 0, z: 1.55 });
w.officer.yaw = Math.atan2(w.officer.pos.x - hood.x, w.officer.pos.z - hood.z);
const views = createWorldViews(w.level, 8);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0, flash: 0, recon: false, fade: 0, smoke: null };
const v3 = (s: string) => s.split(',').map(Number) as [number, number, number];
const t0 = w.t;
let first = true;
const frameAt = (t: number): void => {
  while (w.t < t0 + t) {
    stepShift(shift, [{ ...emptyInput(w), ...(first ? { command: kind } : {}) }]);
    first = false;
    views.applyFrame(w.frames.at(-1)!);
  }
  const at = (kind === 'ammo' && (w.fleet?.crate?.pos ?? w.fleet?.jobs[0]?.spot)) || hood;
  const cam = views.camera;
  const [x, y, z] = v3(q.get('from') ?? '3,1.7,4');
  const [lx, ly, lz] = v3(q.get('look') ?? '0,0.6,0');
  // &seat=1: from behind the wheel.
  if (q.has('seat')) {
    const eye = carPoint(car, { x: 0.38, z: 0.1 });
    cam.position.set(eye.x, 1.3, eye.z);
  } else if (q.has('eye')) cam.position.set(w.officer.pos.x, 1.5, w.officer.pos.z);
  else cam.position.set(at.x + x, y, at.z + z);
  cam.fov = Number(q.get('fov') ?? 60);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  cam.lookAt(at.x + lx, ly, at.z + lz);
  out.render(views.scene, cam, post, 1 / 30);
};
Object.assign(window, { frameAt, world: w });
frameAt(Number(q.get('t') ?? 0.2));
document.title = 'ready';
