import { BEATS, FACES } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import {
  addOfficer,
  createShift,
  createWorld,
  emptyInput,
  issueCommand,
  lightFire,
  setFight,
  shiftWorld,
  stateHash,
  step,
  stepAll,
  stepShift,
  type PlayerInput,
  type World,
} from '../src/index';
import { cotHalf } from '../src/emsCrew';
import { CATALOG } from '../test/content';

/**
 * Dec 23 (Eric: "why don't some systems translate across characters"): faces and gestures were only ever
 * given to suspects and bystanders. Everybody else has the same ones now, so every kind of person who can
 * turn up has to pull faces, move their head and hands, and be the same on two machines.
 */
const call = (seed: number, more: object = {}): World => {
  const incident = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  return createWorld(CATALOG.levels[incident.level]!, incident, { seed, driverMode: 'comply', twists: 'none', ...more }); // prettier-ignore
};
type Seen = { faces: Set<string>; beats: Set<string>; hands: Set<string> };
/** Notes what the frames show of everyone, by kind (`medic`, `fire`, `handler`, `walker`). */
const last = new Map<string, { name: string; from: number }>();
function look(w: World, seen: Record<string, Seen>, fast?: string[]): void {
  for (const [who, a] of Object.entries(w.frames.at(-1)?.acting ?? {})) {
    const s = (seen[who.split(':')[0]!] ??= { faces: new Set(), beats: new Set(), hands: new Set() });
    const x = a.expression;
    if (x) {
      s.faces.add(x.name);
      const was = last.get(who);
      if (was && was.name !== x.name && x.from > was.from && x.from - was.from < 0.3) fast?.push(`${who} ${was.name}>${x.name}`); // prettier-ignore
      last.set(who, x);
    }
    a.beats?.forEach((b) => s.beats.add(b.do));
    if (a.hands) s.hands.add(a.hands);
    expect(!a.expression || (FACES as readonly string[]).includes(a.expression.name)).toBe(true);
    expect((a.beats ?? []).every((b) => (BEATS as readonly string[]).includes(b.do))).toBe(true);
  }
}
const run = (w: World, secs: number, seen: Record<string, Seen> = {}, twin?: World, fast?: string[]) => {
  last.clear();
  for (let i = 0; i < secs * 30; i++) {
    step(w, emptyInput(w));
    look(w, seen, fast);
    if (!twin) continue;
    step(twin, emptyInput(twin));
    if (i % 60 === 0) expect(stateHash(twin)).toBe(stateHash(w));
  }
  return seen;
};
const hurt = (w: World) => {
  run(w, 2);
  Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
  issueCommand(w, 'ems');
};

describe('everybody acts, not only suspects', () => {
  test('the ambulance crew', () => {
    const [w, twin] = [call(3), call(3)];
    [w, twin].forEach(hurt);
    const seen = run(w, 75, {}, twin);
    expect(seen.medic!.faces.size).toBeGreaterThan(5);
    expect(seen.medic!.beats.size).toBeGreaterThan(3);
    // Hands on the gurney or on him stay there.
    expect(seen.medic!.hands).toContain('none');
    // Their lines put a face on the one who says them, not on the officer's hands.
    const line = w.events.find((e) => e.type === 'speak' && e.who === 'medic')!;
    const said = w.frames.find((f) => f.t > line.t + 0.3)!;
    expect(said.acting!['medic:0']!.expression).toBeDefined();
  });
  test('nobody is bored or rolls their eyes on a sad call', () => {
    const w = call(3);
    w.incident = { ...w.incident, id: 'welfare-check' };
    hurt(w);
    for (let i = 0; i < 75 * 30 && w.ems?.phase !== 'treat'; i++) step(w, emptyInput(w));
    // Nothing wrong with them: anywhere else that earns an eye roll.
    w.ems!.outcome = 'fine';
    const seen = run(w, 4);
    expect(seen.medic!.faces).toContain('relieved');
    for (const f of ['bored', 'eyeRoll', 'sideeye', 'amused']) expect(seen.medic!.faces).not.toContain(f);
  });
  test('a medic who is shot stops acting, and his partner starts', () => {
    const w = call(3);
    hurt(w);
    run(w, 40);
    w.ems!.medics[0]!.down = true;
    run(w, 2);
    const a = w.frames.at(-1)!.acting!;
    expect(a['medic:0']).toBeUndefined();
    expect(a['medic:1']!.expression!.name).toBe('panicked');
  });
  test('the dog handler', () => {
    const seen = run(call(2, { k9: true }), 70, {}, call(2, { k9: true }));
    expect(seen.k9!.faces.size).toBeGreaterThan(4);
    expect(seen.k9!.beats.size).toBeGreaterThan(3);
  });
  test('the fire department', () => {
    const lit = () => {
      const w = call(1);
      run(w, 1);
      lightFire(w, { x: w.officer.pos.x + 5, y: 0, z: w.officer.pos.z + 5, size: 1.2, cause: 'bin' });
      for (let i = 0; i < 30 * 60 && !w.fireCrew?.fight; i++) run(w, 1 / 30);
      setFight(w, 'hoses');
      return w;
    };
    const fast: string[] = [];
    const seen = run(lit(), 60, {}, lit(), fast);
    expect(seen.fire!.faces.size).toBeGreaterThan(10);
    expect(seen.fire!.beats.size).toBeGreaterThan(5);
    // Whoever has a hand free uses it (the captain has one, the hose men none).
    expect([...seen.fire!.hands].sort()).toEqual(['both', 'left', 'none']);
    // Faces are seen before the next one comes: no flicker.
    expect(fast).toEqual([]);
  });
  test('people walking by, going about their day and running from a shot', () => {
    const s = createShift(CATALOG.levels.neighborhood!, { seed: 5, incidents: CATALOG.incidents, length: 1200, time: 'day' }); // prettier-ignore
    s.nextCallAt = s.nextOnViewAt = 1e9;
    const w = shiftWorld(s);
    const seen: Record<string, Seen> = {};
    const go = (secs: number) => {
      for (let i = 0; i < secs * 30; i++) {
        stepShift(s, [emptyInput(w)]);
        look(w, seen);
      }
    };
    // Two minutes: which faces come up in one depends on who happens to pass whom.
    go(120);
    expect(seen.walker!.faces.size).toBeGreaterThan(4);
    const at = w.walkers.find((x) => !x.down)!.pos;
    w.events.push({ t: w.t, type: 'shot', from: { ...at, y: 1.4 }, dir: { x: 0, y: 0, z: 1 } } as never);
    go(6);
    expect([...seen.walker!.faces].some((f) => ['panicked', 'terrified', 'frozen'].includes(f))).toBe(true);
    // Nobody is left behind in the list for good.
    expect(Object.keys(w.acting ?? {}).length).toBeLessThanOrEqual(w.walkers.length);
  });
});

describe('the officers, as their partners and the incident video see them', () => {
  const pair = () => {
    const w = call(3);
    addOfficer(w);
    return w;
  };
  type Do = Partial<PlayerInput>;
  const both = (
    w: World,
    secs: number,
    mate: (i: number) => Do = () => ({}),
    seen: Record<string, Seen> = {},
  ) => {
    for (let i = 0; i < secs * 30; i++) {
      stepAll(w, [emptyInput(w), { ...emptyInput(w, 1), ...mate(i) }]);
      look(w, seen);
    }
    return seen;
  };
  const face = (w: World, i = 1) => w.frames.at(-1)!.acting?.[`officer:${i}`]?.expression?.name;

  test('a partner has a face and moves, the same on two machines', () => {
    const [w, twin] = [pair(), pair()];
    const talk = (i: number): Do => (i % 150 === 40 ? { command: i % 300 === 40 ? 'license' : 'hands' } : {});
    const seen = both(w, 40, talk);
    both(twin, 40, talk);
    expect(stateHash(twin)).toBe(stateHash(w));
    expect(seen.officer!.faces.size).toBeGreaterThan(4);
    expect(seen.officer!.beats.size).toBeGreaterThan(3);
  });
  test('an order goes with a gesture and a face on the one who gives it, not on the other', () => {
    const w = pair();
    both(w, 2);
    both(w, 0.5, (i) => (i === 0 ? { command: 'hands' } : {}));
    const a = w.frames.at(-1)!.acting!;
    expect(w.events.some((e) => e.type === 'cmd' && e.oi === 1)).toBe(true);
    expect(a['officer:1']!.beats?.map((b) => b.do)).toContain('openUp');
    expect(a['officer:0']!.beats?.map((b) => b.do) ?? []).not.toContain('openUp');
  });
  test('a weapon keeps the hands on it, a hit hurts, and a partner going down shows on the other', () => {
    const w = pair();
    both(w, 3, () => ({ weapon: 1 }));
    expect(w.officers[1]!.weapon).toBe(1);
    expect(w.frames.at(-1)!.acting!['officer:1']!.hands).toBe('none');
    w.officers[1]!.hp -= 20;
    both(w, 0.5, () => ({ weapon: 1 }));
    expect(face(w)).toBe('wincing');
    Object.assign(w.officers[1]!, { hp: 0, alive: false, down: { at: w.t, until: w.t + 60, prog: 0, heldAt: -1 } }); // prettier-ignore
    both(w, 1);
    expect(face(w)).toBeUndefined();
    expect(face(w, 0)).toBe('panicked');
  });
  test('your own officer acts too, for the incident video', () => {
    expect(run(call(3), 20).officer!.faces.size).toBeGreaterThan(2);
  });
});

/** Eric, Dec 23, of a picture of the ambulance crew: "why is the medic in the bed". */
describe('the medics and their stretcher', () => {
  test.each([
    [1.8, 0],
    [2.5, -4],
    [-3, 3],
  ])('nobody walks in it or leans into it (patient at %d, %d)', (x, z) => {
    const w = call(3);
    run(w, 2);
    Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
    w.driver.pos.x += x;
    w.driver.pos.z += z;
    issueCommand(w, 'ems');
    let inside = 0;
    let loaded = false;
    for (let i = 0; i < 80 * 30; i++) {
      step(w, emptyInput(w));
      const e = w.ems!;
      loaded ||= e.held;
      if (!e.gurney.visible) continue;
      const g = e.gurney;
      const at = (m: { pos: { x: number; z: number } }) => {
        const [dx, dz] = [m.pos.x - g.pos.x, m.pos.z - g.pos.z];
        const [s, c] = [Math.sin(g.yaw), Math.cos(g.yaw)];
        return { along: Math.abs(dx * s + dz * c), side: Math.abs(dx * c - dz * s) };
      };
      // How far a body 15 cm deep reaches into a stretcher 2.08 m long and 66 cm wide, less when it is stood up.
      const long = cotHalf(g.tilt) + 0.24;
      const lead = at(e.medics[0]!);
      if (!e.medics[0]!.gone && Math.min(long - lead.along, 0.48 - lead.side) > 0.05) inside++;
      // The other one is at its handles, or has let go of it to help; either way never in it.
      const other = at(e.medics[1]!);
      if (e.phase !== 'board' && Math.min(long - other.along, 0.48 - other.side) > 0.05) inside++;
      if (e.grip && e.phase !== 'board') expect(other.along).toBeGreaterThan(cotHalf(g.tilt) + 0.35);
    }
    expect(loaded).toBe(true);
    // Brushing past as it swings round is all right; walking along inside it is not.
    expect(inside / 30).toBeLessThan(0.3);
  });
});
