import { describe, expect, test } from 'vitest';
import {
  addOfficer,
  createWorld,
  emptyInput,
  freshGun,
  hordeCivilians,
  issueCommand,
  lightFire,
  spawnAmbient,
  step,
  type World,
} from '../src/index';
import type { Vec3 } from '@ci/shared';
import { eyeOf } from '../src/player';
import { raycast } from '../src/raycast';
import { P } from '../src/ragdoll/body';
import { newCar } from '../src/vehicle';
import { CATALOG } from '../test/content';

/**
 * Every tool on every kind of person (Eric, Dec 23: "why don't some systems translate across
 * characters"). New hits used to be built and tested on the suspect only. A tool that does nothing
 * to somebody now fails here, unless it is listed in KNOWN with the reason.
 *
 * Adding a new kind of person: add them to PEOPLE. Adding a new tool: add it to TOOLS.
 */

const TOOLS = ['pistol', 'shotgun', 'beanbag', 'taser', 'spray', 'punch', 'shove', 'car'] as const;
type Tool = (typeof TOOLS)[number];
const SLOT: Record<Tool, number> = {
  pistol: 1,
  shotgun: 4,
  beanbag: 4,
  taser: 2,
  spray: 3,
  punch: 0,
  shove: 0,
  car: 0,
};

/** Gaps nobody has closed yet. Closing one makes its check fail: delete the line. */
const KNOWN: { who: string; tools: readonly Tool[]; why: string }[] = [
  ...['suspect', 'second suspect', 'bystander', 'rioter', 'passer-by', 'medic', 'firefighter'].map((who) => ({
    who,
    tools: ['car'] as const,
    why: 'a car stops for people, it never hits them',
  })),
  { who: 'passer-by', tools: ['spray', 'punch', 'shove'], why: 'only bullets and probes find them' },
  { who: 'medic', tools: ['spray', 'punch', 'shove'], why: 'only bullets and probes find them' },
  { who: 'firefighter', tools: ['spray', 'punch', 'shove'], why: 'only bullets and probes find them' },
  {
    who: 'partner',
    tools: ['beanbag', 'spray', 'shove', 'car'],
    why: 'partners take rounds, probes and fists',
  },
  {
    who: 'Unit 14',
    tools: ['beanbag', 'spray', 'shove', 'car'],
    why: 'partners take rounds, probes and fists',
  },
  { who: 'K9 dog', tools: ['spray', 'punch', 'shove'], why: 'only bullets, probes and cars find him' },
  { who: 'K9 dog', tools: ['car'], why: 'here it stops for his handler first; animalHits.qa runs him over' },
  { who: 'K9 handler', tools: ['spray', 'punch', 'shove', 'car'], why: 'only bullets and probes find them' },
];

type Someone = { pos: Vec3; hp?: number };
/** `state` is what they are doing in one word; `aimed` is how a ray that finds them reads; `high` is where to aim (m). */
type Case = { w: World; who: Someone; state: () => string; aimed?: string; high?: number };

const run = (w: World, s: number, input: object = {}) => {
  for (let n = 0; n < s * 30; n++) step(w, { ...emptyInput(w), ...input });
};
const until = (w: World, done: () => boolean, s: number) => {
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
const officerState = (o: World['officer']) => (o.down ? 'down' : o.alive ? 'up' : 'out');
const EXTRA = CATALOG.incidents.find((i) => {
  if (!i.roles.extras?.length) return false;
  const w = call(i.id);
  return w.extras.length > 0 && w.extras[0]!.state !== 'in_car';
})!.id;

function k9(): World {
  const w = call('traffic-stop', { k9: true });
  until(w, () => !!w.k9 && (w.k9.phase as string) !== 'waiting', 20);
  run(w, 1);
  return w;
}

const PEOPLE: Record<string, () => Case> = {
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
    until(w, () => w.t > 30 && !!w.fireCrew?.men.some((m) => !m.gone && (m.act as string) !== 'ride'), 80);
    const i = w.fireCrew!.men.findIndex((m) => !m.gone);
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
function use(tool: Tool, c: Case): { did: boolean; text: string } {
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
    const yaw = Math.atan2(who.pos.x - o.pos.x, who.pos.z - o.pos.z);
    const at = { x: who.pos.x - Math.sin(yaw) * 6, y: 0, z: who.pos.z - Math.cos(yaw) * 6 };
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
    run(w, 0.8, aim());
  }
  const hurt = was.hp !== undefined && who.hp !== undefined && who.hp < was.hp - 0.5;
  const fell = c.state() !== was.state && ['down', 'tased', 'prone', 'kneeling', 'out'].includes(c.state());
  // Something that says it landed: a tool's own event with a hit on it (a miss says `hit: false`).
  const said = w.events
    .slice(was.events)
    .some((e) => (e.type === tool && 'hit' in e && !!e.hit) || e.type === 'civilianHit');
  return {
    did: hurt || fell || said,
    text: `${was.state} -> ${c.state()}, hurt ${hurt}, event ${said}`,
  };
}

describe.each(Object.keys(PEOPLE))('every tool does something to: %s', (who) => {
  test.each(TOOLS)('%s', (tool) => {
    const r = use(tool, PEOPLE[who]!());
    const known = KNOWN.find((k) => k.who === who && k.tools.includes(tool));
    if (known)
      expect(r.did, `${tool} on ${who} works now (${r.text}). Delete it from KNOWN in this file.`).toBe(
        false,
      );
    else expect(r.did, `${tool} does nothing to ${who} (${r.text})`).toBe(true);
  });
});

/** How far the head is above the hips (m) of somebody who is limp, or null while they are posed. */
function limp(c: Case): number | null {
  const id = c.aimed ?? '';
  const rd =
    id === 'driver'
      ? ([c.w.driver, ...c.w.extras].find((d) => (d as Someone) === c.who)?.ragdoll ?? null)
      : (c.w.bodies?.[id]?.rd ?? null);
  if (!rd) return null;
  return rd.pos[P.head * 3 + 1]! - rd.pos[P.pelvis * 3 + 1]!;
}

const FALLERS = Object.keys(PEOPLE).filter((p) => p !== 'partner' && p !== 'Unit 14' && p !== 'K9 dog');
/** Winded, not wounded: back on their feet after a while. Rioters are out of the round; a medic's shift is over. */
const GET_UP = ['bystander', 'passer-by', 'firefighter', 'K9 handler'];

// "Funny comes from the ragdolls" (Eric, Dec 23): everyone goes down loose, nobody plays a stiff pose.
describe.each(FALLERS)('goes down as a limp body: %s', (who) => {
  test.each(['pistol', 'shotgun', 'beanbag'] as const)('%s', (tool) => {
    const c = PEOPLE[who]!();
    use(tool, c);
    // A suspect may take a round standing up; two more settle it.
    for (let n = 0; n < 4 && !limp(c); n++) use(tool, c);
    expect(limp(c), `${who} is posed, not limp, after the ${tool}`).not.toBeNull();
    if (GET_UP.includes(who) && tool === 'beanbag') {
      run(c.w, 12);
      expect(c.state(), `${who} never got up from a beanbag`).not.toBe('down');
      expect(limp(c)).toBeNull();
      return;
    }
    if (tool === 'beanbag') return;
    run(c.w, 3);
    const b = limp(c)!;
    expect(b, `${who} got up from the ${tool}`).not.toBeNull();
    // Lying on the floor, or draped over whatever they landed on.
    expect(b, `${who} is still upright`).toBeLessThan(0.5);
  });
});
