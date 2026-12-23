// PREVIEW ONLY: the fire department at work, on a real level with the real rules.
// /fire.html?t=20&from=8,3,9&look=0,1,0 (seconds after it is lit; the camera, from the fire)
// &level=route9 &cause=car|bin|pump &fx=1 (the bodycam look) &seed=1; window.frameAt(seconds) plays on.
import { buildCatalog } from '@ci/shared';
import { createWorld, emptyInput, lightFire, step } from '@ci/sim';
import { QUALITY } from '../quality';
import { createRenderer } from '../render/renderer';
import { createWorldViews } from '../views';

const q = new URLSearchParams(location.search);
const files = <T>(m: Record<string, T>) => Object.values(m);
const catalog = buildCatalog(
  files(import.meta.glob('../../../../content/levels/*.json', { eager: true, import: 'default' })),
  files(import.meta.glob('../../../../content/incidents/*.json', { eager: true, import: 'default' })),
);
const level = q.get('level') ?? 'route9';
const call =
  catalog.incidents.find((i) => i.level === level && !i.stage) ??
  catalog.incidents.find((i) => i.id === 'traffic-stop')!;
const w = createWorld(catalog.levels[level]!, call, {
  seed: Number(q.get('seed') ?? 1),
  driverMode: 'comply',
  twists: 'none',
});
const views = createWorldViews(w.level, 8);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
for (let i = 0; i < 30; i++) step(w, emptyInput(w));
const near = (q.get('at') ?? '5,5').split(',').map(Number) as [number, number];
const at = { x: w.officer.pos.x + near[0], y: 0, z: w.officer.pos.z + near[1] };
lightFire(w, { ...at, size: Number(q.get('size') ?? 1.2), cause: (q.get('cause') ?? 'bin') as 'bin' });
const t0 = w.t;
let seen = w.events.length;
/** Milliseconds each picture's `applyFrame` took. */
const cost: number[] = [];
const v3 = (s: string) => s.split(',').map(Number) as [number, number, number];
const fx = Number(q.get('fx') ?? 0);
const post = { damage: 0, angVel: 0, rollShutter: 0, fx, flash: 0, recon: false, fade: 0 };
const frameAt = (t: number): void => {
  while (w.t < t0 + t) {
    step(w, emptyInput(w));
    for (; seen < w.events.length; seen++) views.officerAct(w.events[seen]!);
    const a = performance.now();
    views.applyFrame(w.frames.at(-1)!);
    cost.push(performance.now() - a);
  }
  const [x, y, z] = v3(q.get('from') ?? '8,3,9');
  const [lx, ly, lz] = v3(q.get('look') ?? '0,1,0');
  const cam = views.camera;
  cam.position.set(at.x + x, y, at.z + z);
  cam.fov = Number(q.get('fov') ?? 55);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  cam.lookAt(at.x + lx, ly, at.z + lz);
  out.render(views.scene, cam, post, 1 / 30);
};
Object.assign(window, { frameAt, world: w, cost, gl: out.gl });
frameAt(Number(q.get('t') ?? 20));
document.title = 'ready';
