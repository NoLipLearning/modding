import { describe, expect, test } from 'vitest';
import { buildCatalog, type SimEvent, type Vec3 } from '@ci/shared';
import { createWorld, emptyInput, step, type World } from '../src';
import { lifePose, placesOf } from '../src/brain/life';
import { toggleDoor } from '../src/doors';
import { updateJolts } from '../src/jolts';
import { otherBody } from '../src/others';
import { personOf, posed, type StageBody } from '../src/stage';
import { openDoors } from '../src/walk';
import { CATALOG, contentFolder } from '../test/content';
import { PEOPLE, run } from './people';

/**
 * Small starts and in-between moves (Eric, Dec 26: "make everything in the game more fluid"): a bang makes
 * everybody near it jump and look, a door is pushed open by a hand, and nobody sits, gets up or leans like a lift.
 */
const NAMES = { suspect: 'driver', 'second suspect': 'extra1' } as Record<string, string>;
const KINDS = ['suspect', 'second suspect', 'bystander', 'passer-by', 'medic', 'firefighter', 'K9 handler'];
const bodyOf = (w: World, who: string): StageBody | undefined => personOf(w, who)?.stage ?? otherBody(w, who);
const bang = (w: World, at: { x: number; z: number }) =>
  w.events.push({
    t: w.t,
    type: 'carCrash',
    id: 'x',
    speed: 8,
    at: { x: at.x, y: 0.5, z: at.z },
  } as SimEvent);
const JUMPS = ['startle', 'duck', 'drawBack', 'recoil'];

/** One of them who is free to look about: not in the middle of a fight, and not on the phone. */
function somebody(kind: string) {
  const { w, who: p, aimed } = PEOPLE[kind]!();
  if (kind === 'bystander') {
    const c = w.civilians.find((x) => x.state === 'idle' && x.id !== w.driver.brawl)!;
    return { w, p: c as { pos: Vec3; yaw: number }, who: c.id };
  }
  // (This one's scene has him hide his face from the officer.)
  if (kind === 'second suspect') delete w.extras[0]!.stage!.shy;
  return { w, p: p as { pos: Vec3; yaw: number }, who: NAMES[kind] ?? aimed! };
}

describe('a bang close by', () => {
  test.each(KINDS)('makes a %s jump and look where it came from', (kind) => {
    const { w, p, who } = somebody(kind);
    const at = { x: p.pos.x + 4, z: p.pos.z + 2 };
    const yaw = p.yaw;
    bang(w, at);
    let [jumped, looked] = [false, false];
    for (let n = 0; n < 40; n++) {
      step(w, emptyInput(w));
      const s = bodyOf(w, who);
      jumped ||= !!s?.beats?.some((b) => JUMPS.includes(b.do) && w.t >= b.from);
      looked ||= !!s?.gaze && Math.hypot(s.gaze.x - at.x, s.gaze.z - at.z) < 0.5;
    }
    expect(jumped, 'jumped').toBe(true);
    expect(looked, 'looked').toBe(true);
    // Looks only: a suspect is not turned round by it, which the player would read as a move.
    if (kind.includes('suspect')) expect(Math.abs(p.yaw - yaw)).toBeLessThan(0.3);
  });

  const crowd = () => {
    const inc = { ...CATALOG.incidents.find((i) => i.id === 'bar-fight')!, scenes: undefined };
    const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 3, driverMode: 'comply', twists: 'none' });
    run(w, 1);
    const c = w.civilians.find((x) => x.state === 'idle')!;
    bang(w, { x: c.pos.x + 3, z: c.pos.z + 3 });
    step(w, emptyInput(w));
    return w;
  };
  test('they go one after the other, and the same way for every player', () => {
    const from = Object.values(crowd().jolts!.look).map((l) => l.from);
    expect(from.length).toBeGreaterThan(2);
    expect(new Set(from.map((f) => Math.round(f * 30))).size).toBeGreaterThan(1);
    expect(crowd().jolts).toEqual(crowd().jolts);
  });

  test('a second one straight after does not set them off again', () => {
    const w = crowd();
    const before = JSON.stringify(w.jolts!.look);
    const c = w.civilians.find((x) => x.state === 'idle')!;
    bang(w, { x: c.pos.x + 3, z: c.pos.z + 3 });
    updateJolts(w);
    expect(JSON.stringify(w.jolts!.look)).toBe(before);
  });

  test('Real Calls keep to the video', () => {
    const real = buildCatalog(contentFolder('levels'), contentFolder('real'));
    const inc = real.incidents.find((i) => i.real)!;
    const w = createWorld(real.levels[inc.level]!, inc, { seed: 3, driverMode: 'asHappened' });
    bang(w, w.driver.pos);
    updateJolts(w);
    expect(w.jolts!.look).toEqual({});
  });
});

describe('over a long shift', () => {
  test('bangs near the empty place between calls pile nothing up', () => {
    const { w } = PEOPLE['passer-by']!();
    w.driver.pos = { x: 0, y: -50, z: 0 };
    w.driver.state = 'standing';
    for (let n = 0; n < 40; n++) {
      bang(w, { x: 3, z: 3 });
      run(w, 0.3);
      w.t += 5;
    }
    expect(w.driver.stage?.beats?.length ?? 0).toBe(0);
  });

  test('knocked off the wall or stopped by an officer, they do not go on leaning', () => {
    const { w } = PEOPLE['passer-by']!();
    const c = w.walkers[0]!;
    delete c.react;
    Object.assign(c.life!, { phase: 'idle', act: 'smoke', t: 8, wall: true, leans: true });
    expect(lifePose(c)).toMatch(/lean/);
    c.stop = {} as never;
    expect(lifePose(c)).toBeUndefined();
    delete c.stop;
    w.reels = { 'walker:0': { at: w.t, until: w.t + 0.9, vx: 0, vz: 0, secs: 0.9 } };
    step(w, emptyInput(w));
    expect(lifePose(c) ?? '').not.toMatch(/lean/);
  });
});

describe('in between', () => {
  test.each(KINDS)('a %s puts a hand to the door they open', (kind) => {
    const { w, p, who } = somebody(kind);
    // A shut door, right where they walk.
    const at = { x: p.pos.x, y: p.pos.y, z: p.pos.z + 0.6 };
    w.level = { ...w.level, doors: [{ id: 'qa', kind: 'door', hinge: { ...at, x: at.x - 0.45 }, width: 0.9, height: 2, rotY: 0, open: false, openAngle: 1.5 } as never] }; // prettier-ignore
    w.doors = [{ angle: 0, open: false, locked: false } as never];
    w.officer.pos = { ...w.officer.pos, x: p.pos.x + 8 };
    if ('path' in p) (p as { path: unknown[] }).path = [{ ...at, z: at.z + 2 }];
    openDoors(w, p.pos);
    updateJolts(w);
    expect(bodyOf(w, who)?.beats?.some((b) => b.do === 'pushDoor')).toBe(true);
  });

  test('nobody else puts a hand to the door the officer opens', () => {
    const { w, who: p } = PEOPLE.suspect!();
    const at = { x: p.pos.x, y: p.pos.y, z: p.pos.z + 0.8 };
    w.level = { ...w.level, doors: [{ id: 'qa', kind: 'door', hinge: { ...at, x: at.x - 0.45 }, width: 0.9, height: 2, rotY: 0, open: false, openAngle: 1.5 } as never] }; // prettier-ignore
    w.doors = [{ angle: 0, open: false, locked: false } as never];
    w.officer.pos = { ...w.officer.pos, x: at.x, z: at.z + 1.1 };
    toggleDoor(w, 0);
    expect(w.doors[0]!.open).toBe(true);
    updateJolts(w);
    expect(w.driver.stage?.beats ?? []).toEqual([]);
  });

  test('sitting down, getting up and leaning go by way of something, and end where they should', () => {
    for (const [was, body] of [
      ['stand', 'sitFloor'],
      ['sitFloor', 'stand'],
      ['stand', 'lean'],
      ['lean', 'stand'],
    ] as const) {
      const still = posed({ body });
      const at = (since: number) => posed({ body, was: { body: was, at: -since } });
      const off = at(0.35).map((v, i) => Math.abs(v - still[i]!));
      expect(Math.max(...off), `${was} to ${body}`).toBeGreaterThan(0.2);
      expect(at(2)).toEqual(still);
    }
  });

  // Beside the door of a shop, back to the wall, not nose to nose with the door.
  test('a passer-by who smokes at a shop leans on the wall, facing the street', () => {
    const { w } = PEOPLE['passer-by']!();
    const p = placesOf(w.level).all.find((x) => x.wall && x.kind === 'shop')!;
    const c = w.walkers[0]!;
    delete c.react;
    c.pos = { x: p.spot.x, y: 0, z: p.spot.z };
    const l = c.life!;
    Object.assign(l, { phase: 'idle', act: 'smoke', t: 8, wall: true, home: { ...p.spot }, goal: { dest: p.id, need: 'errand', left: 9 } }); // prettier-ignore
    const seen = new Set<string | undefined>();
    for (let n = 0; n < 7.8 * 30; n++) {
      step(w, emptyInput(w));
      seen.add(lifePose(c));
    }
    expect(seen).toContain('leanSmoke');
    expect(seen).toContain('leanDrag');
    expect(Math.hypot(c.pos.x - p.wall!.at.x, c.pos.z - p.wall!.at.z)).toBeLessThan(0.2);
    const out = Math.atan2(p.wall!.look.x - c.pos.x, p.wall!.look.z - c.pos.z);
    expect(Math.abs(Math.atan2(Math.sin(out - c.yaw), Math.cos(out - c.yaw)))).toBeLessThan(0.35);
  });
});
