import { describe, expect, test } from 'vitest';
import {
  createWorld,
  emptyInput,
  sceneChoices,
  step,
  type DriverMode,
  type PlayerInput,
  type World,
} from '../src/index';
import { findPath } from '../src/nav';
import { CATALOG } from './content';

/** three ski masks at the credit union: every way through, in the real town, on foot from the cruiser. */
const town = CATALOG.levels.neighborhood!;
const inc = CATALOG.incidents.find((i) => i.id === 'bank-heist')!;
const start = (mode: DriverMode, seed = 5): World => {
  const w = createWorld(town, inc, { seed, driverMode: mode });
  w.officer.hp = 1e6;
  return w;
};
const has = (w: World, f: string) => w.mission.flags.includes(f);
const walk = (w: World, to: { x: number; z: number }): PlayerInput => {
  const input = emptyInput(w);
  const o = w.officer.pos;
  if (Math.hypot(to.x - o.x, to.z - o.z) < 0.5) return input;
  const n = findPath(w.level, o, { x: to.x, y: 0, z: to.z })?.[0] ?? to;
  return { ...input, yaw: Math.atan2(o.x - n.x, o.z - n.z), move: { x: 0, z: 1 } };
};
/** To the car, then the door for the kid if he was called out, then the counter; picks `wants` when offered. */
const tick = (w: World, wants: string[]) => {
  const p = w.site!.points!;
  const rideDone = w.scene?.done.some((d) => inc.scenes![d.i]!.id === 'ride');
  const kid = has(w, 'lured') && !has(w, 'warned') && !has(w, 'kidGone');
  const at = !rideDone ? p.rideStart! : kid ? p.frontStep! : p.doorSpot!;
  const off = !rideDone ? 1 : kid ? 1.5 : 0;
  const input = walk(w, { x: at.x + off, z: at.z + off });
  const open = sceneChoices(w);
  if (open.length)
    input.ask = (wants.map((x) => open.find((o) => o.choice.label === x)).find(Boolean) ?? open[0]!).id;
  step(w, input);
};
const play = (w: World, wants: string[], till: (w: World) => boolean, secs = 260) => {
  while (!till(w) && !w.mission.ended && w.t < secs) tick(w, wants);
  return w;
};
const at = (w: World, name: string) =>
  w.events.find((e) => e.type === 'flag' && e.name === name)?.t ?? Infinity;
const heard = (w: World, bit: string) => w.events.some((e) => e.type === 'speak' && e.text.includes(bit));

describe('three ski masks at the credit union', () => {
  test('text him, he walks out, everybody else gives up', () => {
    const wants = [
      "Text him. Say you're outside.",
      'Yeah. Hop in.',
      'Let these people go',
      "Ma'am, you're coming with me",
      "It's over. Put it down.",
    ];
    const w = play(start('comply'), wants, (x) => x.driver.state === 'hands_up');
    expect(has(w, 'kidGone')).toBe(true);
    expect(w.extras[1]!.state).toBe('prone');
    // His shotgun is on the ground, not still in his hand.
    expect(w.extras[1]!.stage?.hold).toBeUndefined();
    expect(w.litter?.map((l) => l.item)).toContain('shotgun');
    // She walked out of the door on her own two feet, and it stayed open for everybody.
    expect(has(w, 'ladyOut')).toBe(true);
    // With the kid outside, it is the big man who picks up the bag.
    expect(has(w, 'boydOut')).toBe(true);
    expect(w.events.some((e) => e.type === 'fall' && e.si === 1 && e.ragdoll)).toBe(true);
    expect(w.driver.state).toBe('hands_up');
    expect(w.events.some((e) => e.type === 'shot')).toBe(false);
  });

  test('say nothing at the end and it is a shootout, and not one shot sooner', () => {
    const wants = ["Text him. Say you're outside.", 'Say nothing'];
    const shots = (x: World) => x.events.filter((e) => e.type === 'shot');
    const w = play(start('fight'), wants, (x) => shots(x).length >= 5, 300);
    expect(has(w, 'warned')).toBe(true);
    expect(shots(w).length).toBeGreaterThanOrEqual(5);
    expect(shots(w)[0]!.t).toBeGreaterThan(at(w, 'burst'));
    // The big man had his out all along; both of them are in it, the kid on the floor is not.
    expect(w.driver.state).toBe('armed');
    expect(w.extras[0]!.state).toBe('armed');
    // The guns they stood there with are the guns they fire, and each is seen drawing his own.
    expect([w.driver.big, w.extras[0]!.big]).toEqual(['rifle', 'lmg']);
    const drew = w.events.filter((e) => e.type === 'reveal').map((e) => ('si' in e && e.si) || 0);
    expect(drew.sort()).toEqual([0, 1]);
    // It comes in bursts, and never without the wind-up first.
    const one = shots(w).filter((e) => 'si' in e && e.si === 1);
    expect(one[1]!.t - one[0]!.t).toBeLessThan(0.2);
    const seen = w.events.find((e) => e.type === 'reveal')!.t;
    expect(shots(w)[0]!.t - seen).toBeGreaterThan(0.5);
    expect(w.extras[1]!.state).toBe('prone');
  });

  test.each([5, 6, 7])(
    'once the shooting starts nobody calls for Ray or minds the clock (seed %i)',
    (seed) => {
      const own = new Set(inc.lines!.agit);
      const w = play(start('fight', seed), ['Give me your keys'], (x) => heard(x, 'Nobody move!'));
      const look = { yaw: 0, pitch: 0.9, weapon: 1 as const, aim: true };
      for (let i = 0; i < 25; i++) step(w, { ...emptyInput(w), ...look });
      step(w, { ...emptyInput(w), ...look, fire: true });
      while (!w.events.some((e) => e.type === 'shot' && e.by === 'driver') && w.t < 200)
        step(w, emptyInput(w));
      const from = w.events.length;
      for (let i = 0; i < 30 * 80; i++) {
        // One of them goes down halfway, so the other says something about it.
        if (i === 30 * 20) Object.assign(w.extras[0]!, { hp: 0, state: 'down' });
        step(w, emptyInput(w));
      }
      const said = w.events.slice(from).flatMap((e) => (e.type === 'speak' ? [e.text] : []));
      expect(said.length).toBeGreaterThan(0);
      expect(said.filter((x) => x.includes('Ray') || own.has(x))).toEqual([]);
    },
  );

  test('send the ride home and there is nothing to run to', () => {
    const wants = ["You're done for the day. Go home.", 'How long is left on it?', "It's over. Put it down."];
    const w = play(start('flee'), wants, (x) => x.driver.state === 'hands_up');
    expect(has(w, 'rideGone')).toBe(true);
    expect(heard(w, "There's no Dennis")).toBe(true);
    expect(w.driver.state).toBe('hands_up');
    // The clock on the wall is the clock in the call: over a minute from the first word at the counter.
    const first = w.events.find((e) => e.type === 'speak' && e.text === 'Cop.')!.t;
    expect(at(w, 'safeOpen') - first).toBeGreaterThan(60);
  });

  test('leave the ride alone and he goes out the back', () => {
    const wants = ['What did they look like?', 'How long is left on it?', "It's over. Put it down."];
    const w = play(start('flee'), wants, (x) => x.driver.state === 'flee' || x.driver.escaped);
    expect(heard(w, 'Go out the back')).toBe(true);
    expect(w.driver.state).toBe('flee');
  });

  test('the man outside talks first: nobody mutters through the wall over him', () => {
    const w = play(start('comply'), [], () => false, 14);
    const said = w.events.filter((e) => e.type === 'speak' || e.type === 'ask');
    expect(said.find((e) => 'text' in e && e.text.includes('your car'))!.t).toBeLessThan(12);
  });

  test('a man standing there with a gun in his hand is a threat, and never "reaches" for anything', () => {
    const w = play(start('flee'), ['Give me your keys'], (x) => x.t > 90);
    const boyd = w.extras[0]!;
    expect(boyd.stage?.hold).toBe('lmg');
    expect(boyd.state).toBe('standing');
    expect(w.events.some((e) => e.type === 'reveal' && e.si === 1)).toBe(false);
    // Shoot him where he stands: justified.
    const o = w.officer;
    o.pos = { x: boyd.pos.x, y: 0, z: boyd.pos.z + 2.2 };
    const look = { yaw: 0, pitch: -0.2, weapon: 1 as const, aim: true };
    for (let i = 0; i < 25; i++) step(w, { ...emptyInput(w), ...look });
    step(w, { ...emptyInput(w), ...look, fire: true });
    const shot = w.events.find((e) => e.type === 'shot' && e.by === 'officer');
    expect(shot).toMatchObject({ justified: true, si: 1 });
  });

  test('the officer shoots first: the ones with guns shoot back', () => {
    const w = play(start('fight'), ['Give me your keys'], (x) => heard(x, 'Nobody move!'));
    const look = { yaw: 0, pitch: 0.9, weapon: 1 as const, aim: true };
    for (let i = 0; i < 25; i++) step(w, { ...emptyInput(w), ...look });
    step(w, { ...emptyInput(w), ...look, fire: true });
    for (let i = 0; i < 30 * 12; i++) step(w, { ...emptyInput(w), weapon: 1 });
    expect(w.events.filter((e) => e.type === 'shot' && e.by === 'driver').length).toBeGreaterThan(0);
    // Kyle never had one.
    expect(w.extras[1]!.gunOut).toBeFalsy();
  });

  test('once he is cuffed there is still him, the driver and the next in line to talk to', () => {
    const w = play(
      start('comply'),
      ['Give me your keys', "It's over. Put it down."],
      (x) => x.driver.state === 'hands_up',
    );
    w.driver.state = 'cuffed';
    const wants = [
      'Leave it on',
      "How'd you know this place?",
      "Why didn't you just quit?",
      "Here's your keys",
    ];
    const offered: string[] = [];
    const visit = (who: () => { x: number; z: number }, secs: number) => {
      const till = w.t + secs;
      while (w.t < till && !w.mission.ended) {
        const near = Math.hypot(who().x - w.officer.pos.x, who().z - w.officer.pos.z) < 1.7;
        const now = near ? emptyInput(w) : walk(w, who());
        const open = sceneChoices(w);
        offered.push(...open.map((o) => o.choice.label));
        if (open.length)
          now.ask = (wants.map((x) => open.find((o) => o.choice.label === x)).find(Boolean) ?? open[0]!).id;
        step(w, now);
      }
    };
    const them = (id: string) => () => w.civilians.find((c) => c.id === id)!.pos;
    visit(() => w.driver.pos, 40);
    visit(them('customer'), 20);
    visit(them('ride'), 25);
    expect(offered).toEqual(expect.arrayContaining([...wants, "Not today, ma'am"]));
    expect(heard(w, 'Leave it on')).toBe(true);
    expect(heard(w, "Here's your keys")).toBe(true);
    // The call waits for the talking.
    expect(w.mission.ended).toBeFalsy();
  });
});
