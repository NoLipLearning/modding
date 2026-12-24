import {
  addOfficer,
  createWorld,
  emptyInput,
  freshGun,
  hordeCivilians,
  issueCommand,
  lightFire,
  setFight,
  spawnAmbient,
  step,
  type World,
} from '../src/index';
import type { Vec3 } from '@ci/shared';
import { eyeOf } from '../src/player';
import { raycast } from '../src/raycast';
import { carBlocked, newCar } from '../src/vehicle';
import { CATALOG } from '../test/content';

/** One of every kind of person, in a call where they are out in the open, and every tool there is to use on them. */
export const TOOLS = ['pistol', 'shotgun', 'beanbag', 'taser', 'spray', 'punch', 'shove', 'car'] as const;
export type Tool = (typeof TOOLS)[number];
export const SLOT: Record<Tool, number> = {
  pistol: 1,
  shotgun: 4,
  beanbag: 4,
  taser: 2,
  spray: 3,
  punch: 0,
  shove: 0,
  car: 0,
};

export type Someone = { pos: Vec3; hp?: number };
/** `state` is what they are doing in one word; `aimed` is how a ray that finds them reads; `high` is where to aim (m). */
export type Case = { w: World; who: Someone; state: () => string; aimed?: string; high?: number };

export const run = (w: World, s: number, input: object = {}) => {
  for (let n = 0; n < s * 30; n++) step(w, { ...emptyInput(w), ...input });
};
export const until = (w: World, done: () => boolean, s: number) => {
  for (let n = 0; n < s * 30 && !done(); n++) step(w, emptyInput(w));
  if (!done()) throw new Error('never got there');
};
function call(id: string, opts: object = {}): World {
  const inc = { ...CATALOG.incidents.find((i) => i.id === id)!, scenes: undefined };
  return createWorld(CATALOG.levels[inc.level]!, inc, {
    seed: 3,
    driverMode: 'comply',
    twists: 'none',
    ...opts,
  } as never);
}
export const officerState = (o: World['officer']) => (o.down ? 'down' : o.alive ? 'up' : 'out');
const EXTRA = CATALOG.incidents.find((i) => {
  if (!i.roles.extras?.length) return false;
  const w = call(i.id);
  return w.extras.length > 0 && w.extras[0]!.state !== 'in_car';
})!.id;

export function k9(): World {
  const w = call('traffic-stop', { k9: true });
  until(w, () => !!w.k9 && (w.k9.phase as string) !== 'waiting', 20);
  run(w, 1);
  return w;
}

export const PEOPLE: Record<string, () => Case> = {
  suspect() {
    const w = call('drunk-disorderly');
    run(w, 1);
    return { w, who: w.driver, state: () => w.driver.state, aimed: 'driver' };
  },
  'second suspect'() {
    const w = call(EXTRA);
    run(w, 1);
    const x = w.extras[0]!;
    return { w, who: x, state: () => x.state, aimed: 'driver' };
  },
  bystander() {
    const w = call('bar-fight');
    run(w, 1);
    const c = w.civilians.find((x) => x.state === 'idle')!;
    return { w, who: c, state: () => c.state, aimed: c.id };
  },
  rioter() {
    const base = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
    const inc = { ...base, civilians: hordeCivilians(base.civilians![0]!) };
    const w = createWorld(CATALOG.levels[inc.level]!, inc, {
      seed: 3,
      driverMode: 'comply',
      horde: true,
    } as never);
    const gap = (c: Someone) => Math.hypot(c.pos.x - w.officer.pos.x, c.pos.z - w.officer.pos.z);
    const up = () => w.civilians.filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone');
    until(w, () => up().some((c) => gap(c) < 7), 40);
    w.officer.hp = 9999;
    const c = up().sort((a, b) => gap(a) - gap(b))[0]!;
    return { w, who: c, state: () => c.state, aimed: c.id };
  },
  'passer-by'() {
    const w = call('drunk-disorderly', { patrol: true });
    spawnAmbient(w, 0, 6);
    run(w, 1);
    const c = w.walkers[0]!;
    return { w, who: c, state: () => (c.down ? 'down' : 'up'), aimed: 'walker:0' };
  },
  medic() {
    const w = call('traffic-stop');
    w.driver.exitAt = 0;
    until(w, () => w.driver.state === 'standing', 10);
    Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
    issueCommand(w, 'ems');
    until(w, () => w.events.some((e) => e.type === 'emsArrived'), 80);
    run(w, 1);
    const m = w.ems!.medics[0]!;
    return { w, who: m, state: () => (m.down ? 'down' : 'up'), aimed: 'medic:0' };
  },
  firefighter() {
    const w = call('drunk-disorderly');
    run(w, 1);
    const o = w.officer.pos;
    lightFire(w, { x: o.x + 5, y: 0, z: o.z + 5, size: 1.2, cause: 'bin' } as never);
    const out = () => w.fireCrew?.men.findIndex((m) => !m.gone && (m.act as string) !== 'ride') ?? -1;
    until(w, () => out() >= 0, 80);
    // On the ground with the rest, not up on the roof with the water cannon.
    setFight(w, 'hoses');
    run(w, 1);
    const i = out();
    const m = w.fireCrew!.men[i]!;
    const state = () => (m.act === 'down' || m.act === 'fallen' ? 'down' : 'up');
    return { w, who: m, state, aimed: `fire:${i}` };
  },
  partner() {
    const w = call('drunk-disorderly');
    addOfficer(w, 'B');
    run(w, 1);
    const o = w.officers[1]!;
    return { w, who: o, state: () => officerState(o), aimed: 'officer:1' };
  },
  'Unit 14'() {
    const w = call('drunk-disorderly');
    run(w, 1);
    issueCommand(w, 'backup');
    until(w, () => w.officers.some((o) => o.ai && !o.seated), 90);
    run(w, 4);
    const o = w.officers.find((x) => x.ai)!;
    return { w, who: o, state: () => officerState(o), aimed: `officer:${w.officers.indexOf(o)}` };
  },
  'K9 dog'() {
    const w = k9();
    const d = w.k9!.dog;
    return {
      w,
      who: d as Someone,
      state: () => (['down', 'dead'].includes(d.mode) ? 'down' : 'up'),
      aimed: 'k9',
      high: 0.27,
    };
  },
  'K9 handler'() {
    const w = k9();
    const h = w.k9!.handler;
    return { w, who: h, state: () => (h.down ? 'down' : 'up'), aimed: 'k9:handler' };
  },
};

/** Stands the officer where nothing is in the way, uses the tool once, and says what it did to them. */
export function use(tool: Tool, c: Case): { did: boolean; text: string } {
  const { w, who } = c;
  const o = w.officers[0]!;
  const hands = tool === 'punch' || tool === 'shove';
  const reach = hands ? 0.8 : 2.2;
  const chest = c.high ?? 0.75;
  const stand = (): boolean => {
    for (let a = 0; a < 24; a++) {
      const t = (a / 24) * Math.PI * 2;
      o.pos = { x: who.pos.x + Math.sin(t) * reach, y: who.pos.y, z: who.pos.z + Math.cos(t) * reach };
      o.crouch = false;
      const e = eyeOf(o);
      const d = { x: who.pos.x - e.x, y: who.pos.y + chest - e.y, z: who.pos.z - e.z };
      const l = Math.hypot(d.x, d.y, d.z);
      const h = raycast(w, e, { x: d.x / l, y: d.y / l, z: d.z / l }, 10, { shooter: 0 });
      const found = !h ? '' : h.kind === 'civilian' ? h.id : h.kind === 'world' ? h.tag : h.kind;
      if (c.aimed ? found === c.aimed : !h || h.dist > l - 0.4) return true;
    }
    return false;
  };
  const aim = () => {
    const e = eyeOf(o);
    const [dx, dz] = [who.pos.x - e.x, who.pos.z - e.z];
    return {
      yaw: Math.atan2(-dx, -dz),
      pitch: Math.atan2(who.pos.y + chest - e.y, Math.hypot(dx, dz)),
      weapon: SLOT[tool] as 0,
      aim: !hands,
    };
  };
  if (!stand()) throw new Error('no clear line to them');
  if (SLOT[tool] === 4) o.longGun = freshGun(tool as 'shotgun' | 'beanbag', w.equipment);
  o.weapon = SLOT[tool] as 0;
  o.aimBlend = 1;
  if (tool === 'car') {
    const { spot, yaw } = openRoad(w);
    Object.assign(who.pos, spot);
    if (w.k9) Object.assign(w.k9.dog.pos, { x: spot.x + 1.8, z: spot.z });
    w.cars = [];
    // Close: a firefighter on the run is out of the way of a car that starts further back.
    const at = { x: who.pos.x - Math.sin(yaw) * 4, y: 0, z: who.pos.z - Math.cos(yaw) * 4 };
    const car = newCar('unit', at, yaw);
    w.cars.push(car);
    car.seats[0] = 0;
    o.seated = true;
    car.speed = 9;
  } else {
    step(w, { ...emptyInput(w), ...aim() });
    stand();
  }
  const was = { state: c.state(), hp: who.hp, at: { ...who.pos }, events: w.events.length };
  if (tool === 'car') run(w, 1.2, { move: { x: 0, z: 1 } });
  else {
    step(w, { ...emptyInput(w), ...aim(), fire: tool !== 'shove', shove: tool === 'shove' });
    // Somebody on their way somewhere is still in reach when the fist gets there.
    for (let n = 0; n < 24; n++) {
      if (tool === 'punch' && n < 10) stand();
      step(w, { ...emptyInput(w), ...aim() });
    }
  }
  const hurt = was.hp !== undefined && who.hp !== undefined && who.hp < was.hp - 0.5;
  const fell = c.state() !== was.state && ['down', 'tased', 'prone', 'kneeling', 'out'].includes(c.state());
  // Something that says it landed: a tool's own event with a hit on it (a miss says `hit: false`).
  const said = w.events
    .slice(was.events)
    .some(
      (e) => (e.type === tool && 'hit' in e && !!e.hit) || e.type === 'civilianHit' || e.type === 'carHit',
    );
  return {
    did: hurt || fell || said,
    text: `${was.state} -> ${c.state()}, hurt ${hurt}, event ${said}`,
  };
}

/** Somewhere with a dozen clear metres of road behind it and in front of it. */
export function openRoad(w: World): { spot: Vec3; yaw: number } {
  const all = [...w.civilians, w.driver, ...w.extras, ...w.officers, ...w.walkers];
  const b = w.level.bounds;
  for (const yaw of [0, Math.PI / 2])
    for (let x = b.minX + 14; x < b.maxX - 14; x += 2)
      for (let z = b.minZ + 14; z < b.maxZ - 14; z += 2) {
        if (all.some((p) => Math.hypot(p.pos.x - x, p.pos.z - z) < 6)) continue;
        let clear = true;
        for (let k = -12; k <= 12 && clear; k++) {
          // With room to fall on either side: it used to pick a lane 20 cm from a house.
          for (const side of [-1.5, 0, 1.5]) {
            const at = {
              x: x + Math.sin(yaw) * k + Math.cos(yaw) * side,
              y: 0,
              z: z + Math.cos(yaw) * k - Math.sin(yaw) * side,
            };
            clear &&= !carBlocked({ ...w, cars: [] }, newCar('unit', at, yaw));
          }
        }
        if (clear) return { spot: { x, y: 0, z }, yaw };
      }
  throw new Error('no open road');
}
