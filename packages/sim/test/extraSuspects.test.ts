import { describe, expect, test } from 'vitest';
import { buildCatalog, type Incident, type Vec3 } from '@ci/shared';
import route9Json from '../../../content/levels/route9.json';
import apartmentJson from '../../../content/levels/apartment.json';
import houseJson from '../../../content/levels/house.json';
import donutJson from '../../../content/levels/donut-shop.json';
import motelJson from '../../../content/levels/motel-room.json';
import lobbyJson from '../../../content/levels/station-lobby.json';
import bankJson from '../../../content/levels/bank.json';
import courthouseJson from '../../../content/levels/courthouse.json';
import jailJson from '../../../content/levels/jail.json';
import cartelJson from '../../../content/levels/cartel-yard.json';
import hoodJson from '../../../content/levels/neighborhood.json';
import shopJson from '../../../content/incidents/shoplifter.json';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import {
  canClear,
  computeReview,
  createWorld,
  emptyInput,
  restore,
  smartDefault,
  snapshot,
  stateHash,
  step,
  targetName,
  toRecording,
  type Driver,
  type PlayerInput,
  type World,
  type WorldOpts,
  MOOD_START,
} from '../src/index';
import { targetSuspect } from '../src/suspects';

const cat = buildCatalog(
  [
    route9Json,
    apartmentJson,
    houseJson,
    donutJson,
    motelJson,
    lobbyJson,
    bankJson,
    courthouseJson,
    jailJson,
    cartelJson,
    hoodJson,
  ],
  [shopJson, trafficJson],
);
const hood = cat.levels.neighborhood!;
const shop: Incident = cat.incidents.find((i) => i.id === 'shoplifter')!;

/** These tests are about who is told what, so everyone starts calm (a rolled temperament would change how they listen). */
const world = (opts: Partial<WorldOpts> = {}): World => {
  const w = createWorld(hood, shop, {
    seed: 5,
    driverMode: 'comply',
    twists: 'none',
    temper: 'calm',
    ...opts,
  });
  for (const x of w.extras) {
    x.temper.kind = 'calm';
    x.mood = { ...MOOD_START[x.intent] };
  }
  return w;
};
const lookout = (w: World): Driver => w.extras[0]!;

/** Officer standing `back` metres from `p`, facing it. */
function face(w: World, p: Vec3, back = 3): void {
  const o = w.officer;
  o.pos = { x: p.x + back, y: 0, z: p.z };
  o.yaw = Math.atan2(-(p.x - o.pos.x), -(p.z - o.pos.z));
}
const hold = (w: World): Partial<PlayerInput> => ({ yaw: w.officer.yaw, pitch: w.officer.pitch });
function run(w: World, s: number, input: (w: World) => Partial<PlayerInput> = hold): void {
  for (let i = 0; i < Math.round(s * 30); i++) step(w, { ...emptyInput(w), ...input(w) });
}

describe('a call with a second suspect (the shoplifter and his lookout)', () => {
  test('the lookout stands at his own point, unarmed, with his own name', () => {
    const w = world();
    expect(w.extras).toHaveLength(1);
    const l = lookout(w);
    expect(l.extra).toEqual({ label: 'Lookout', unarmed: true, fleeTo: 'backYard' });
    const at = w.site!.points!.lookoutStart!;
    expect(Math.hypot(l.pos.x - at.x, l.pos.z - at.z)).toBeLessThan(0.01);
    expect(l.state).toBe('standing');
  });

  test('a call without extras has none, and plays exactly as before', () => {
    const t = createWorld(
      cat.levels.route9!,
      cat.incidents.find((i) => i.id === 'traffic-stop')!,
      {
        seed: 3,
        driverMode: 'random',
      },
    );
    expect(t.extras).toEqual([]);
    expect(t.si).toBe(0);
  });

  test('orders go to the suspect you face; the wheel names him', () => {
    const w = world();
    face(w, lookout(w).pos);
    expect(targetSuspect(w)).toBe(1);
    expect(targetName(w)).toBe('Lookout');
    face(w, w.driver.pos);
    expect(targetSuspect(w)).toBe(0);
    expect(targetName(w)).toBeNull();
  });

  test('"Show me your hands" at the lookout puts his hands up, not the shoplifter\'s', () => {
    const w = world();
    face(w, lookout(w).pos);
    expect(smartDefault(w)).toBe('hands');
    step(w, { ...emptyInput(w), ...hold(w), command: 'hands' });
    run(w, 5);
    expect(lookout(w).state).toBe('hands_up');
    expect(w.driver.state).not.toBe('hands_up');
    // His reaction is tagged as his.
    expect(w.events.some((e) => e.si === 1)).toBe(true);
  });

  test('a shot at the lookout hits him (and is judged on him), not the shoplifter', () => {
    const w = world();
    const l = lookout(w);
    face(w, l.pos, 4);
    const aim = (x: World) => {
      const o = x.officer;
      const p = lookout(x).pos;
      return { yaw: o.yaw, pitch: Math.atan2(0.82 - 1.38, Math.hypot(p.x - o.pos.x, p.z - o.pos.z)) };
    };
    run(w, 0.6, (x) => ({ ...aim(x), aim: true, weapon: 1 }));
    const hp0 = w.driver.hp;
    step(w, { ...emptyInput(w), ...aim(w), aim: true, weapon: 1, fire: true });
    const shot = w.events.find((e) => e.type === 'shot' && e.by === 'officer');
    expect(shot?.type === 'shot' && shot.hit?.kind).toBe('driver');
    expect(shot?.si).toBe(1);
    expect(shot?.type === 'shot' && shot.justified).toBe(false);
    expect(l.hp).toBeLessThan(100);
    expect(w.driver.hp).toBe(hp0);
  });

  test('the lookout running off is radioed but does not end the call', () => {
    const w = world({ driverMode: 'flee' });
    const l = lookout(w);
    l.state = 'flee';
    l.pos = { ...w.site!.points!.backYard! };
    run(w, 1);
    expect(l.escaped).toBe(true);
    expect(w.mission.ended).toBe(false);
    expect(w.events.some((e) => e.type === 'radio' && /lookout got away/.test(e.text))).toBe(true);
    // The main objective doesn't fail because of him.
    const custody = shop.objectives!.findIndex((o) => o.id === 'custody');
    expect(w.mission.objectives[custody]).toBe('active');
  });

  test('Code 4 waits for the shoplifter, and for a lookout who is still a danger', () => {
    const w = world();
    expect(canClear(w)).toBe(false);
    w.driver.state = 'cuffed';
    expect(canClear(w)).toBe(true);
    lookout(w).state = 'flee';
    expect(canClear(w)).toBe(false);
    lookout(w).state = 'cuffed';
    expect(canClear(w)).toBe(true);
  });

  test('the review says what happened to the lookout', () => {
    const w = world();
    w.driver.state = 'cuffed';
    w.events.push({ t: w.t, type: 'cuffed' });
    lookout(w).state = 'cuffed';
    w.events.push({ t: w.t, type: 'cuffed', si: 1 });
    run(w, 0.2);
    const r = computeReview(toRecording(w));
    expect(r.extras).toEqual([{ label: 'Lookout', outcome: 'custody' }]);
    expect(r.items.some(([t]) => t === 'The lookout detained too')).toBe(true);
    expect(toRecording(w).frames.at(-1)?.extras).toHaveLength(1);
    const lookoutObjective = shop.objectives!.findIndex((o) => o.id === 'lookout');
    expect(w.mission.objectives[lookoutObjective]).toBe('done');
  });

  test('two runs with the same seed match, and a snapshot carries the lookout', () => {
    const a = world({ driverMode: 'random', seed: 9 });
    const b = world({ driverMode: 'random', seed: 9 });
    run(a, 6);
    run(b, 6);
    expect(stateHash(a)).toBe(stateHash(b));
    const c = restore(hood, shop, snapshot(a));
    expect(c.extras).toHaveLength(1);
    expect(c.extras[0]!.extra?.label).toBe('Lookout');
    run(a, 2);
    run(c, 2);
    expect(stateHash(c)).toBe(stateHash(a));
  });
});
