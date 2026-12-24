import { BEATS, FACES } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import {
  createShift,
  createWorld,
  emptyInput,
  issueCommand,
  lightFire,
  shiftWorld,
  stateHash,
  step,
  stepShift,
  type World,
} from '../src/index';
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
    expect(seen.handler!.faces.size).toBeGreaterThan(4);
    expect(seen.handler!.beats.size).toBeGreaterThan(3);
  });
  test('the fire department', () => {
    const lit = () => {
      const w = call(1);
      run(w, 1);
      lightFire(w, { x: w.officer.pos.x + 5, y: 0, z: w.officer.pos.z + 5, size: 1.2, cause: 'bin' });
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
    go(60);
    expect(seen.walker!.faces.size).toBeGreaterThan(4);
    const at = w.walkers.find((x) => !x.down)!.pos;
    w.events.push({ t: w.t, type: 'shot', from: { ...at, y: 1.4 }, dir: { x: 0, y: 0, z: 1 } } as never);
    go(6);
    expect([...seen.walker!.faces].some((f) => ['panicked', 'terrified', 'frozen'].includes(f))).toBe(true);
    // Nobody is left behind in the list for good.
    expect(Object.keys(w.acting ?? {}).length).toBeLessThanOrEqual(w.walkers.length);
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
      // How far a body 15 cm deep reaches into a stretcher 2.08 m long and 66 cm wide.
      const lead = at(e.medics[0]!);
      if (!e.medics[0]!.gone && Math.min(1.19 - lead.along, 0.48 - lead.side) > 0.05) inside++;
      if (e.phase !== 'board') expect(at(e.medics[1]!).along).toBeGreaterThan(1.3);
    }
    expect(loaded).toBe(true);
    // Brushing past as it swings round is all right; walking along inside it is not.
    expect(inside / 30).toBeLessThan(0.3);
  });
});
