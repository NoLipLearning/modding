// PREVIEW ONLY: a patrol car and somebody in the road, on a real level with the real rules.
// /carhit.html?who=suspect|bystander|passer|medic|fire|officer|handler&speed=9 (2 is a tap, 16 is flat out)
// &own=1 (who=officer: through their own bodycam) &off=0.5 (off the middle of the car) &turn=1 (which way they face)
// who=raccoon|dog as well. &crew=1 (the car is the ambulance, its own crew driving)
// &do=shove|punch|spray|leg|arm|taser (no car: an officer does that to them, a second time after &again=0.8 seconds; also who=dog)
// &from=5,1.7,3 (the camera, from them: right, up, along the road). window.frameAt(seconds) plays on.
import { buildCatalog } from '@ci/shared';
import {
  addOfficer,
  callLooks,
  carBlocked,
  createWorld,
  emptyInput,
  eyeOf,
  issueCommand,
  lightFire,
  newCar,
  spawnAmbient,
  step,
  type World,
  raycast,
} from '@ci/sim';
import { QUALITY } from '../quality';
import { createRenderer } from '../render/renderer';
import { setRenderTime } from '../render/timeOfDay';
import { createTumbleCam } from '../render/tumbleCam';
import { fallShot } from '../video/fixedCams';
import { createWorldViews } from '../views';

const q = new URLSearchParams(location.search);
const files = <T>(m: Record<string, T>) => Object.values(m);
const catalog = buildCatalog(
  files(import.meta.glob('../../../../content/levels/*.json', { eager: true, import: 'default' })),
  files(
    q.get('who') === 'raccoon'
      ? import.meta.glob('../../../../content/real/raccoon-flood.json', { eager: true, import: 'default' })
      : import.meta.glob('../../../../content/incidents/*.json', { eager: true, import: 'default' }),
  ),
);
const who = q.get('who') ?? 'suspect';
const call = {
  bystander: 'bar-fight',
  medic: 'traffic-stop',
  handler: 'traffic-stop',
  dog: 'traffic-stop',
  raccoon: 'real-raccoon-flood',
}[who];
const inc = { ...catalog.incidents.find((i) => i.id === (call ?? 'drunk-disorderly'))!, scenes: undefined };
const w = createWorld(catalog.levels[inc.level]!, inc, {
  seed: Number(q.get('seed') ?? 3),
  driverMode: 'comply',
  twists: 'none',
  ...(who === 'handler' || who === 'dog' ? { k9: true } : {}),
  ...(who === 'passer' ? { patrol: true } : {}),
} as Parameters<typeof createWorld>[2]);
const play = (s: number, done: () => boolean = () => false) => {
  for (let n = 0; n < s * 30 && !done(); n++) step(w, emptyInput(w));
};
play(1);
type Person = { pos: { x: number; y: number; z: number }; yaw: number };
/** A raccoon keeps its place in its own way. */
const raccoon = () => w.critters!.list[0]!;
const pick: Record<string, () => Person> = {
  suspect: () => w.driver,
  bystander: () => w.civilians.find((c) => c.state === 'idle')!,
  passer: () => {
    spawnAmbient(w, 0, 6);
    return w.walkers[0]!;
  },
  medic: () => {
    w.driver.exitAt = 0;
    play(10, () => w.driver.state === 'standing');
    Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
    issueCommand(w, 'ems');
    play(80, () => w.events.some((e) => e.type === 'emsArrived'));
    play(1);
    return w.ems!.medics[0]!;
  },
  fire: () => {
    const o = w.officer.pos;
    lightFire(w, { x: o.x + 5, y: 0, z: o.z + 5, size: 1.2, cause: 'bin' });
    play(80, () => !!w.fireCrew?.men.some((m) => !m.gone && (m.act as string) !== 'ride'));
    play(1);
    return w.fireCrew!.men.find((m) => !m.gone && (m.act as string) !== 'ride')!;
  },
  officer: () => {
    addOfficer(w, 'B');
    play(0.2);
    return w.officers[1]!;
  },
  handler: () => {
    play(20, () => !!w.k9 && (w.k9.phase as string) !== 'waiting');
    play(1);
    return w.k9!.handler;
  },
  raccoon: () => {
    w.mission.flags.push('flood');
    play(0.3);
    w.critters!.list.length = 1;
    Object.assign(raccoon(), { hp: 1, size: 1.1 });
    delete raccoon().big;
    const at = { y: 0 };
    for (const k of ['x', 'z'] as const)
      Object.defineProperty(at, k, {
        enumerable: true,
        get: () => raccoon()[k],
        set: (v: number) => (raccoon()[k] = v),
      });
    return { pos: at as Person['pos'], yaw: 0 };
  },
  dog: () => {
    play(20, () => !!w.k9 && (w.k9.phase as string) !== 'waiting');
    play(1);
    return w.k9!.dog;
  },
};
const them = pick[who]!();

/** The nearest bit of straight, empty road. */
function road(w: World) {
  const all = [...w.civilians, w.driver, ...w.extras, ...w.officers, ...w.walkers];
  const b = w.level.bounds;
  for (const yaw of [0, Math.PI / 2])
    for (let x = b.minX + 14; x < b.maxX - 14; x += 2)
      for (let z = b.minZ + 14; z < b.maxZ - 14; z += 2) {
        if (all.some((p) => p !== them && Math.hypot(p.pos.x - x, p.pos.z - z) < 6)) continue;
        let clear = true;
        for (let k = -14; k <= 14 && clear; k++)
          clear = !carBlocked(
            { ...w, cars: [] },
            newCar('unit', { x: x + Math.sin(yaw) * k, y: 0, z: z + Math.cos(yaw) * k }, yaw),
          );
        if (clear) return { x, z, yaw };
      }
  throw new Error('no open road');
}
const r = road(w);
const speed = Number(q.get('speed') ?? 9);
const along = { x: Math.sin(r.yaw), z: Math.cos(r.yaw) };
const side = { x: along.z, z: -along.x };
const does = q.get('do');
const place = () => {
  Object.assign(them.pos, { x: r.x, y: 0, z: r.z });
  if (who === 'raccoon') Object.assign(raccoon(), { st: 'idle', until: 1e9, y: 0, yaw: r.yaw + Math.PI / 2 });
  if (who !== 'suspect') return;
  them.yaw = r.yaw + Number(q.get('turn') ?? 1);
};
place();
if (who === 'handler')
  Object.assign(w.k9!.dog.pos, { x: r.x + along.x * 1.8 + side.x, z: r.z + along.z * 1.8 + side.z });
if (!does) w.cars = [];
const back = 2.65 + speed * Number(q.get('lead') ?? 0.25);
const off = Number(q.get('off') ?? 0);
const car = newCar(
  'unit',
  { x: r.x - along.x * back + side.x * off, y: 0, z: r.z - along.z * back + side.z * off },
  r.yaw,
);
car.speed = speed;
if (q.has('crew'))
  Object.assign(car, { police: false, ambulance: true, crewed: true, half: { x: 1.06, z: 2.95 } });
else car.seats[0] = 0;
if (!does) {
  w.officers[0]!.seated = !q.has('crew');
  w.cars.push(car);
}
/** One use of a hand, the spray or the pistol, by an officer standing where the car would come from. */
const use = () => {
  const o = w.officers[0]!;
  const far = does === 'shove' || does === 'punch' ? 0.8 : 1.9;
  o.pos = { x: them.pos.x - along.x * far, y: 0, z: them.pos.z - along.z * far };
  const e = eyeOf(o);
  const up =
    who === 'raccoon'
      ? 0.15
      : who === 'dog'
        ? 0.27
        : does === 'leg'
          ? 0.25
          : does === 'spray'
            ? 1.1
            : does === 'arm'
              ? 0.72
              : 0.75;
  const weapon = (
    does === 'spray' ? 3 : does === 'taser' ? 2 : does === 'leg' || does === 'arm' ? 1 : 0
  ) as 0;
  o.weapon = weapon;
  o.aimBlend = 1;
  // Whichever way they stand, a leg (or an arm) is wherever a ray finds one.
  const onLeg = (side: number) => {
    const d = { x: them.pos.x + along.z * side - e.x, y: up - e.y, z: them.pos.z - along.x * side - e.z };
    const l = Math.hypot(d.x, d.y, d.z);
    const h = raycast(w, e, { x: d.x / l, y: d.y / l, z: d.z / l }, 10, { shooter: 0 });
    return h && 'zone' in h && h.zone === does;
  };
  const side =
    does === 'leg' || does === 'arm'
      ? ([0.09, -0.09, 0.05, -0.05, 0.13, -0.13, 0.17, -0.17, 0.21, -0.21, 0.25, -0.25, 0.3, -0.3, 0].find(
          onLeg,
        ) ?? 0)
      : 0;
  const [dx, dz] = [them.pos.x + along.z * side - e.x, them.pos.z - along.x * side - e.z];
  const aim = { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(up - e.y, Math.hypot(dx, dz)), weapon };
  return { ...emptyInput(w), ...aim, aim: weapon > 0, fire: does !== 'shove', shove: does === 'shove' };
};
const again = Number(q.get('again') ?? 0);

if (q.get('night') !== '1') setRenderTime('day');
const views = createWorldViews(w.level, 8);
views.setCivilians(w.incident.civilians, callLooks(w.incident, w.opts.seed).civilians);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0, flash: 0, recon: false, fade: 0, smoke: null };
const own = q.has('own');
const tumble = createTumbleCam();
let fallen: ReturnType<typeof fallShot> | null = null;
const t0 = w.t;
let seen = w.events.length;
let hit = false;
const input = { ...emptyInput(w), move: { x: 0, z: Number(q.get('gas') ?? 0) } };
const frameAt = (t: number): void => {
  while (w.t < t0 + t) {
    if (does) {
      const at = Math.round((w.t - t0) * 30);
      // (The dog would trot off before the fist gets there.)
      if (at < (who === 'dog' ? 12 : 6)) place();
      const now = at === 5 || (again > 0 && at === 5 + Math.round(again * 30));
      step(
        w,
        now
          ? use()
          : {
              ...emptyInput(w),
              yaw: w.officers[0]!.yaw,
              pitch: w.officers[0]!.pitch,
              weapon: w.officers[0]!.weapon,
            },
      );
    } else {
      if (!hit) place();
      step(w, input);
    }
    for (; seen < w.events.length; seen++) {
      if (['carHit', 'k9Hit', 'critterHit'].includes(w.events[seen]!.type)) hit = true;
      views.officerAct(w.events[seen]!);
      if (['critterHit', 'k9Hit'].includes(w.events[seen]!.type)) views.animalHit(w.events[seen]!);
    }
    const f = w.frames.at(-1)!;
    views.applyFrame(f);
    if (w.officers.length > 1) {
      views.setTeammates(['You', 'Partner'], own ? 1 : 0);
      views.applyTeammates(f);
    }
    if (own) {
      const o = f.others?.[0] ?? f.officer;
      const cam = views.camera;
      const lying = !o.alive || !!o.lying;
      if (!lying) {
        fallen = null;
        cam.position.set(o.pos.x, 1.15, o.pos.z);
        cam.rotation.set(0, o.yaw, 0, 'YXZ');
      } else {
        fallen ??= fallShot(o.pos, o.yaw);
        cam.position.copy(fallen.pos);
        cam.quaternion.setFromEuler(fallen.rot);
      }
      tumble.apply(cam, lying ? o.body : undefined, f.t);
    }
  }
  const cam = views.camera;
  cam.fov = Number(q.get('fov') ?? (own ? 85 : 50));
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  if (!own) {
    const [a, y, b] = (q.get('from') ?? '7,2.2,4').split(',').map(Number) as [number, number, number];
    // Slides along the road with them.
    if (does) Object.assign(r, { x: them.pos.x, z: them.pos.z });
    const go = Math.max(0, (them.pos.x - r.x) * along.x + (them.pos.z - r.z) * along.z) * 0.8;
    const at = { x: r.x + along.x * go, z: r.z + along.z * go };
    cam.position.set(at.x + side.x * a + along.x * b, y, at.z + side.z * a + along.z * b);
    cam.lookAt(at.x, 0.8, at.z);
  }
  out.render(views.scene, cam, post, 1 / 30);
};
Object.assign(window, { frameAt, world: w });
frameAt(0.04);
document.title = 'ready';
