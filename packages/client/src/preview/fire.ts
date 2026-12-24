// PREVIEW ONLY: the fire department at work, on a real level with the real rules.
// /fire.html?t=20&from=8,3,9&look=0,1,0 (seconds after it is lit; the camera, from the fire)
// &call=bar-fight&who=patron (someone in that call as they cough) &lineup=1 (the twelve side by side) &level=route9 &cause=car|bin|pump &fx=1 (the bodycam look) &seed=1 &xz=11,-1.7 (exactly there; a third number is how high) &day=1 &lose=1 (it beats them) &fight=cannon|foam|blanket|hoses (instead of what they would pick); window.frameAt(seconds) plays on.
import { buildCatalog } from '@ci/shared';
import { createWorld, doomCrew, emptyInput, lightFire, setFight, step } from '@ci/sim';
import { QUALITY } from '../quality';
import { createBloodSplats } from '../render/bloodSplats';
import { poolOutline, startPool } from '../render/bloodTrail';
import { LIQUID, liquidMaterial, splashBlobs, splashStreak } from '../render/liquid';
import { createRenderer } from '../render/renderer';
import { smokeSeen, type SmokeLook } from '../render/smokeEye';
import { setRenderTime } from '../render/timeOfDay';
import { createWorldViews } from '../views';

const q = new URLSearchParams(location.search);
const files = <T>(m: Record<string, T>) => Object.values(m);
const catalog = buildCatalog(
  files(import.meta.glob('../../../../content/levels/*.json', { eager: true, import: 'default' })),
  q.get('call')?.startsWith('real-')
    ? files(import.meta.glob('../../../../content/real/*.json', { eager: true, import: 'default' }))
    : files(import.meta.glob('../../../../content/incidents/*.json', { eager: true, import: 'default' })),
);
const level = q.get('level') ?? catalog.incidents.find((i) => i.id === q.get('call'))?.level ?? 'route9';
const call =
  catalog.incidents.find((i) => i.id === q.get('call')) ??
  catalog.incidents.find((i) => i.level === level && !i.stage) ??
  catalog.incidents.find((i) => i.id === 'traffic-stop')!;
const w = createWorld(catalog.levels[level]!, call, {
  seed: Number(q.get('seed') ?? 1),
  driverMode: 'comply',
  twists: 'none',
});
if (q.has('day')) setRenderTime('day');
const views = createWorldViews(w.level, 8);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
for (let i = 0; i < 30; i++) step(w, emptyInput(w));
const near = (q.get('at') ?? '5,5').split(',').map(Number) as [number, number];
const by =
  (q.get('who') === 'driver' ? w.driver : w.civilians.find((c) => c.id === q.get('who')))?.pos ??
  w.officer.pos;
const spot = q.get('xz')?.split(',').map(Number);
const at = spot
  ? { x: spot[0]!, y: spot[2] ?? 0, z: spot[1]! }
  : { x: by.x + near[0], y: 0, z: by.z + near[1] };
lightFire(w, { ...at, size: Number(q.get('size') ?? 1.2), cause: (q.get('cause') ?? 'bin') as 'bin' });
const t0 = w.t;
let told = false;
let seen = w.events.length;
/** Milliseconds each picture's `applyFrame` took. */
const cost: number[] = [];
const v3 = (s: string) => s.split(',').map(Number) as [number, number, number];
const fx = Number(q.get('fx') ?? 0);
const post = {
  damage: 0,
  angVel: 0,
  rollShutter: 0,
  fx,
  flash: 0,
  recon: false,
  fade: 0,
  smoke: null as SmokeLook | null,
};
/** &lineup=1: the twelve of them side by side in front of the fire, facing the camera. */
const POSES = [
  'megaphone',
  'hose',
  'hoseBack',
  'hose',
  'hoseBack',
  'whip',
  'bucketRun',
  'bucketRun',
] as const;
const LAST = ['extinguish', 'panic', 'chop', 'run'] as const;
const lineUp = (f: (typeof w.frames)[number]): typeof f => {
  if (!q.has('lineup') || !f.fireCrew) return f;
  // The extinguisher goes on the end, or his cloud hides the man beside him.
  const slot = (i: number) => (i === 8 ? 11 : i > 8 ? i - 1 : i);
  const men = [...POSES, ...LAST].map((act, i) => ({
    i,
    x: at.x + (slot(i) - 4.7) * 0.98,
    z: at.z + 4,
    yaw: act === 'extinguish' ? 1.1 : 0.1,
    act,
    for: 0.6 + i * 0.37,
  }));
  return { ...f, fireCrew: { ...f.fireCrew, men, jets: [] } };
};
/** &blood=x,z: real blood on the ground there, to see that the water beside it is the same kind of stuff. */
if (q.has('blood')) {
  const [bx, bz] = q.get('blood')!.split(',').map(Number) as [number, number];
  const blood = liquidMaterial(LIQUID.blood.pool);
  const pool = startPool(views.scene, poolOutline(), blood, [], 0, at.x + bx, at.z + bz, 1, 1, 1).m;
  pool.scale.setScalar(0.8);
  pool.receiveShadow = true;
  const drops = createBloodSplats(views.scene, {
    max: 40,
    blobs: splashBlobs(),
    streak: splashStreak(),
    blood,
  });
  for (let n = 0; n < 26; n++) {
    const r = 0.8 + (n % 7) * 0.14;
    drops.add(at.x + bx + Math.sin(n * 2.4) * r, at.z + bz + Math.cos(n * 2.4) * r, 0.03 + (n % 5) * 0.02);
  }
}
const frameAt = (t: number): void => {
  while (w.t < t0 + t) {
    if (q.has('lose')) doomCrew(w);
    if (q.has('fight') && !told && w.fireCrew?.men.length) {
      setFight(w, q.get('fight') as 'foam');
      told = true;
    }
    step(w, emptyInput(w));
    for (; seen < w.events.length; seen++) views.officerAct(w.events[seen]!);
    const a = performance.now();
    views.applyFrame(lineUp(w.frames.at(-1)!));
    cost.push(performance.now() - a);
  }
  const who = q.get('who');
  if (who) {
    // On to their next cough, and round in front of them for it.
    const since = () => w.t - (w.events.filter((e) => e.type === 'cough' && e.who === who).at(-1)?.t ?? -9);
    for (let n = 0; n < 900 && Math.abs(since() - Number(q.get('into') ?? 0.6)) > 0.02; n++) {
      step(w, emptyInput(w));
      for (; seen < w.events.length; seen++) views.officerAct(w.events[seen]!);
      views.applyFrame(w.frames.at(-1)!);
    }
    const p = who.startsWith('fire:')
      ? w.fireCrew!.men[Number(who.slice(5))]!
      : who === 'driver'
        ? w.driver
        : w.civilians.find((c) => c.id === who)!;
    const a = p.yaw + Number(q.get('turn') ?? 0.5);
    const d = Number(q.get('away') ?? 2.2);
    q.set('from', [p.pos.x + Math.sin(a) * d - at.x, 1.35, p.pos.z + Math.cos(a) * d - at.z].join());
    q.set('look', [p.pos.x - at.x, 0.95, p.pos.z - at.z].join());
  }
  const [x, y, z] = v3(q.get('from') ?? '8,3,9');
  const [lx, ly, lz] = v3(q.get('look') ?? '0,1,0');
  const cam = views.camera;
  cam.position.set(at.x + x, y, at.z + z);
  cam.fov = Number(q.get('fov') ?? 55);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  cam.lookAt(at.x + lx, ly, at.z + lz);
  post.smoke = smokeSeen(w.frames.at(-1), cam);
  out.render(views.scene, cam, post, 1 / 30);
};
Object.assign(window, { frameAt, world: w, cost, gl: out.gl });
frameAt(Number(q.get('t') ?? 20));
document.title = 'ready';
