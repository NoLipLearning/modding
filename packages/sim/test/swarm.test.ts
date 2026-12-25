import { describe, expect, it } from 'vitest';
import {
  callEnding,
  computeReview,
  createWorld,
  emptyInput,
  sceneChoices,
  raycast,
  step,
  toRecording,
  type PlayerInput,
  type World,
} from '../src/index';
import { CATALOG } from './content';

/** The data center: waves of drones, from the first hello to every way it can end. */
const CALL = CATALOG.incidents.find((i) => i.id === 'data-center')!;
const make = (seed = 1): World =>
  createWorld(CATALOG.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });
const flag = (w: World, f: string) => w.mission.flags.includes(f);

/** Answers with `wants` (the first one otherwise) and, with `shoot`, plays about as well as a new player. */
function hand(w: World, wants: string[], shoot: boolean): PlayerInput {
  const input = emptyInput(w);
  const open = sceneChoices(w);
  if (open.length) input.ask = (open.find((o) => wants.includes(o.choice.label)) ?? open[0]!).id;
  if (!shoot || !w.swarm) return input;
  const o = w.officer;
  const eye = { x: o.pos.x, y: o.pos.y + 1.4, z: o.pos.z };
  const near = w.swarm.list
    .filter((c) => c.st !== 'fall')
    .map((c) => ({ c, d: Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z) }))
    .filter((x) => x.d < 45)
    .sort((a, b) => (a.c.st === 'aim' ? -40 : 0) + a.d - ((b.c.st === 'aim' ? -40 : 0) + b.d))[0];
  if (!near) return { ...input, reload: true };
  const { c, d } = near;
  const yaw = Math.atan2(eye.x - c.x, eye.z - c.z);
  const pitch = Math.asin((c.y - eye.y) / d);
  // Follows by hand: quick, never quite on it.
  const turn = Math.atan2(Math.sin(yaw - o.yaw), Math.cos(yaw - o.yaw));
  input.yaw = o.yaw + Math.max(-0.12, Math.min(0.12, turn * 0.5));
  input.pitch = o.pitch + Math.max(-0.08, Math.min(0.08, (pitch - o.pitch) * 0.5));
  input.fire = Math.abs(turn) < 0.12 && w.tick % 6 === 0;
  return input;
}
function play(w: World, wants: string[] = [], shoot = true, seconds = 420): World {
  for (let i = 0; i < seconds * 30 && !w.mission.ended; i++) step(w, hand(w, wants, shoot));
  return w;
}

describe('the data center', () => {
  it('opens on the building, then Kip talks and the first wave comes when he is done', () => {
    const w = make();
    for (let i = 0; i < 9.5 * 30; i++) step(w, emptyInput(w));
    expect(flag(w, 'arrived')).toBe(false);
    expect(w.swarm!.list).toHaveLength(0);
    while (!flag(w, 'swarmOn') && w.t < 70) step(w, hand(w, ['Give me the rifle'], false));
    expect(w.officer.longGun?.id).toBe('rifle');
    expect(w.swarm!.n).toBe(1);
    // Six far away, side by side: something for the green triangles.
    for (let i = 0; i < 5; i++) step(w, emptyInput(w));
    expect(w.swarm!.list).toHaveLength(6);
    for (const c of w.swarm!.list) expect(Math.hypot(c.x, c.z)).toBeGreaterThan(110);
  });

  it.each([1, 2, 3])('seed %i: somebody who shoots back holds it', (seed) => {
    const w = play(make(seed), ['Give me the rifle', 'Start the diesels']);
    expect(w.mission.ended).toBeTruthy();
    expect(flag(w, 'swarmDone')).toBe(true);
    expect(w.swarm!.killed).toBeGreaterThan(20);
  });

  it('nobody lifts a finger: it goes dark, and the call still ends', () => {
    const w = play(make(4), [], false, 600);
    expect(flag(w, 'dataDown')).toBe(true);
    expect(w.mission.ended).toBeTruthy();
    expect(callEnding(CALL, computeReview(toRecording(w)))?.id).toBe('dark');
  });

  it('holding it leaves nothing in the air and nothing still to come', () => {
    const w = play(make(2), ['Give me the rifle', "Take the town's power"]);
    expect(w.mission.ended).toBeTruthy();
    expect(w.swarm!.left).toBe(0);
    expect(w.swarm!.list).toHaveLength(0);
  });

  /** One drone hanging still ten metres in front of the officer, who has just been handed `gun`. */
  const oneUp = (kind: number, gun?: 'giveRifle' | 'giveShotgun') => {
    const w = make();
    while (!flag(w, 'arrived')) step(w, emptyInput(w));
    w.mission.flags.push('ready', ...(gun ? [gun] : []));
    for (let i = 0; i < 60; i++) step(w, emptyInput(w));
    const k = w.swarm!;
    const c = k.list[0]!;
    k.list = [c];
    k.waiting = [0, 0, 0];
    k.left = 1;
    Object.assign(c, { kind, hp: [1, 6, 34][kind], st: 'hover', until: 999, dropAt: 999, id: 1 });
    return { w, c };
  };
  const shoot = (w: World, c: { x: number; y: number; z: number }, rounds: number, weapon?: number) => {
    for (let i = 0; i < rounds * 12 && w.swarm!.killed < 1; i++) {
      const o = w.officer;
      // Held where it is: this is about the gun, not the aim.
      Object.assign(c, { x: o.pos.x + 1, y: 6, z: o.pos.z - 9, vx: 0, vy: 0, vz: 0 });
      const d = Math.hypot(1, 4.6, 9);
      step(w, {
        ...emptyInput(w),
        ...(weapon === undefined ? {} : { weapon: weapon as never }),
        yaw: Math.atan2(-1, 9),
        pitch: Math.asin((6 - 1.45) / d),
        fire: i % 12 === 0,
        reload: false,
      });
    }
    return w.swarm!.killed;
  };
  it.each([
    ['the pistol', undefined, 1],
    ['the rifle', 'giveRifle', undefined],
    ['the shotgun', 'giveShotgun', undefined],
  ] as const)('%s brings a racer and a bomber down', (_n, gun, weapon) => {
    for (const kind of [0, 1]) {
      const { w, c } = oneUp(kind, gun);
      expect(shoot(w, c, 14, weapon), `kind ${kind}`).toBe(1);
      expect(w.events.some((e) => e.type === 'swarmHit' && e.dead)).toBe(true);
    }
  });

  it('nobody walks or jumps off the roof, and a round past the edge goes all the way down', () => {
    for (const yaw of [0, 1.57, 3.14, -1.57, 0.8]) {
      const w = make();
      for (let i = 0; i < 30 * 30; i++)
        step(w, {
          ...emptyInput(w),
          yaw,
          move: { x: 0, z: 1 },
          sprint: true,
          jump: i % 25 === 0,
        } as PlayerInput);
      const a = CATALOG.levels[CALL.level]!.roof!.area;
      const p = w.officer.pos;
      expect(p.y, `yaw ${yaw}`).toBeGreaterThan(-0.05);
      expect(p.x > a.minX && p.x < a.maxX && p.z > a.minZ && p.z < a.maxZ, `yaw ${yaw}`).toBe(true);
    }
    const w = make();
    const d = Math.SQRT1_2;
    const hit = raycast(w, { x: 0, y: 1.5, z: 23 }, { x: 0, y: -d, z: d }, 100, {});
    expect(hit?.p.y).toBeCloseTo(-13, 0);
  });

  it('one that gets to the officer knocks them flat, and they get up again', () => {
    const { w, c } = oneUp(0);
    const o = w.officer;
    Object.assign(c, {
      st: 'dive',
      on: -1,
      x: o.pos.x,
      y: 9,
      z: o.pos.z - 4,
      tx: o.pos.x,
      ty: 1,
      tz: o.pos.z,
    });
    for (let i = 0; i < 40; i++) step(w, emptyInput(w));
    expect(w.events.some((e) => e.type === 'swarmHurt')).toBe(true);
    expect(o.hp).toBeLessThan(100);
    expect(o.alive).toBe(false);
    for (let i = 0; i < 6 * 30; i++) step(w, emptyInput(w));
    expect(o.alive).toBe(true);
  });

  // Dec 25: a "ready" left over from a slow talk started the next wave at once, and Kip said
  // "Here they come" over a building that had already gone dark.
  it('a slow talker still gets every break, and nobody announces a wave that is not coming', () => {
    const w = make(2);
    let clear = -1;
    const breaks: number[] = [];
    let after = '';
    for (let i = 0; i < 420 * 30 && !w.mission.ended; i++) {
      // Takes his time over every answer, and the drones are swept away for him until the last wave.
      const slow = w.tick % (30 * 9) === 0;
      step(w, slow ? hand(w, [], false) : emptyInput(w));
      const k = w.swarm!;
      if (k.phase === 'wave' && k.n < k.of && w.t - k.at > 3) {
        k.waiting = [0, 0, 0];
        k.list = [];
        k.left = 0;
      }
      for (const e of w.events.filter((x) => x.t === w.t)) {
        if (e.type === 'swarmClear') clear = w.t;
        if (e.type === 'swarmWave' && clear > 0) breaks.push(w.t - clear);
        if (e.type === 'speak' && e.who === 'driver' && flag(w, 'dataDown')) after += e.text;
      }
    }
    expect(breaks.length).toBeGreaterThan(1);
    for (const b of breaks) expect(b).toBeGreaterThan(4);
    expect(after).not.toMatch(/Here they come|More of them|both sides/);
  });
  it('a break that had not started when it went dark never starts', () => {
    const w = make(3);
    while (!flag(w, 'swarmOn') && w.t < 90) step(w, hand(w, [], false));
    w.mission.flags.push('clear1', 'clear2');
    w.swarm!.hp = 0;
    const said: string[] = [];
    for (let i = 0; i < 40 * 30 && !w.mission.ended; i++) {
      step(w, hand(w, [], false));
      for (const e of w.events) if (e.t === w.t && e.type === 'speak') said.push(e.text);
    }
    expect(said.join(' ')).toContain("It's so quiet");
    expect(said.join(' ')).not.toMatch(/Here they come|run hot/);
  });
});
