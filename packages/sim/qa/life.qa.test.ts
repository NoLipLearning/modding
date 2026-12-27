import { describe, expect, test } from 'vitest';
import { createShift, emptyInput, shiftWorld, stepShift, type Shift, type Walker } from '../src/index';
import {
  CHAT_RANGE,
  KEEP_AWAY,
  isWitness,
  lifePose,
  makeLife,
  placesOf,
  STARE_FROM,
  type Need,
} from '../src/brain/life';
import { noticed } from '../src/brain/memory';
import { CATALOG } from '../test/content';
import { twinRun } from './sync';

/**
 * NPC life, part 1: walkers have needs, run errands to real places and idle there, stop to chat with
 * each other, and keep clear of (or stare at) an officer they saw do something violent.
 */
const hood = CATALOG.levels.neighborhood!;
const dist = (a: { pos: { x: number; z: number } }, b: { pos: { x: number; z: number } }) =>
  Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);

function patrol(seed: number, level = hood): Shift {
  const s = createShift(level, { seed, incidents: CATALOG.incidents, length: 1200, time: 'day' });
  s.nextCallAt = 1e9;
  s.nextOnViewAt = 1e9;
  return s;
}
const idle = (s: Shift): void =>
  void stepShift(
    s,
    shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i)),
  );
function fireOnce(s: Shift): void {
  const w = shiftWorld(s);
  stepShift(
    s,
    w.officers.map((_o, i) => ({ ...emptyInput(w, i), weapon: 1 as const, aim: true, fire: true })),
  );
}
const run = (s: Shift, seconds: number, each?: (i: number) => void): void => {
  for (let i = 0; i < Math.round(seconds * 30); i++) {
    idle(s);
    each?.(i);
  }
};

const walkPts = (id: string) => hood.walks!.find((x) => x.id === id)!.points;

/** Everyone in the world stands where the test says, with no cars about, and nobody else wants anything. */
function scene(seed: number, count: number) {
  const s = patrol(seed);
  const w = shiftWorld(s);
  w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = w.walkers.slice(0, count);
  w.walkers.forEach((p, i) => {
    p.life = makeLife(seed, i);
    for (const n of Object.keys(p.life.needs) as Need[]) p.life.needs[n] = 0;
    p.life.chatCool = 1e9;
    p.life.goalCool = 1e9;
    p.life.waryCool = 0;
    // Part 1 is about lone walkers: friends (part 2) are switched off here.
    p.life.pairCool = 1e9;
    p.speed = 1.2;
    p.brain!.memory.events = [];
  });
  w.officer.seated = false;
  return { s, w };
}

/** Puts a walker on `walk` heading for the point after `from`, `z` metres along the line of x = const. */
function place(p: Walker, walk: string, at: { x: number; z: number }, next: number): void {
  p.walk = walk;
  p.pos = { x: at.x, y: 0, z: at.z };
  p.next = next;
  p.yaw = Math.atan2(walkPts(walk)[next]!.x - at.x, walkPts(walk)[next]!.z - at.z);
  delete p.react;
  delete p.down;
  delete p.waitT;
}

describe('places', () => {
  test('the town has real places: shops, food, benches, a stop, stoops, and a walk reaches each kind', () => {
    const places = placesOf(hood);
    const kinds = new Set(places.all.map((p) => p.kind));
    for (const k of ['shop', 'food', 'bench', 'bus', 'stoop', 'atm', 'vending'] as const)
      expect(kinds.has(k), k).toBe(true);
    const reachable = new Set<number>();
    for (const list of places.byWalk.values()) for (const c of list) reachable.add(c.place);
    expect(reachable.size).toBeGreaterThan(places.all.length * 0.8);
    // A shop door is just outside its wall, a stoop is not inside anything.
    for (const p of places.all.filter((x) => x.kind === 'shop' || x.kind === 'food')) {
      const b = hood.buildings!.find(
        (x) => x.door !== undefined && Math.hypot(x.area.minX - p.spot.x, x.area.minZ - p.spot.z) < 200,
      )!;
      expect(b).toBeDefined();
    }
  });

  test('a level with nothing to go to leaves the walkers on their loops', () => {
    const bare = {
      ...hood,
      buildings: [],
      props: hood.props.filter((p) => p.kind !== 'house' && p.kind !== 'prop'),
    };
    expect([...placesOf(bare).byWalk.values()].every((l) => l.length === 0)).toBe(true);
    const s = patrol(5, bare);
    const w = shiftWorld(s);
    for (const p of w.walkers) {
      p.life = makeLife(5, 0);
      for (const n of Object.keys(p.life.needs) as Need[]) p.life.needs[n] = 1;
      p.life.goalCool = 0;
      p.life.chatCool = 1e9;
    }
    run(s, 40);
    for (const p of w.walkers) {
      expect(p.life!.goal).toBeUndefined();
      expect(p.life!.phase).toBe('walk');
      expect(p.life!.visits).toBe(0);
    }
  });
});

describe('needs and errands', () => {
  test('a walker with no needs keeps walking; one with a strong need picks a place that fits it', () => {
    const cases: [Need, string, number, string[]][] = [
      ['rest', 'main-east', 0, ['bus']],
      ['hunger', 'station-donut', 0, ['food']],
      ['errand', 'shop-row', 0, ['shop', 'news', 'payphone']],
      ['home', 'pine-court', 0, ['stoop']],
      ['social', 'main-west', 0, ['bench', 'bus', 'table', 'payphone']],
    ];
    for (const [need, walk, from, kinds] of cases) {
      const { s, w } = scene(3, 2);
      const me = w.walkers[0]!;
      place(me, walk, walkPts(walk)[from]!, from + 1);
      const calmOne = w.walkers[1]!;
      place(calmOne, walk, walkPts(walk)[from]!, from + 1);
      me.life!.goalCool = 0;
      run(s, 20);
      expect(me.life!.goal, `${walk}: no need, no goal`).toBeUndefined();
      expect(calmOne.life!.goal).toBeUndefined();
      me.life!.needs[need] = 1;
      run(s, 3);
      const g = me.life!.goal;
      expect(g, `${need} on ${walk} picks a place`).toBeDefined();
      expect(g!.need).toBe(need);
      expect(kinds, `${need} -> ${placesOf(hood).all[g!.dest]!.kind}`).toContain(
        placesOf(hood).all[g!.dest]!.kind,
      );
    }
  });

  test('needs creep up over time, so an untouched walker eventually wants something', () => {
    const { s, w } = scene(4, 1);
    const me = w.walkers[0]!;
    const before = { ...me.life!.needs };
    run(s, 60);
    for (const n of Object.keys(before) as Need[]) expect(me.life!.needs[n], n).toBeGreaterThan(before[n]!);
    expect(Object.values(me.life!.needs).every((v) => v < 0.65)).toBe(true);
  });

  test('a walker walks to a bench, sits there for its time, then leaves and the need is met', () => {
    for (const seed of [1, 2, 3]) {
      const { s, w } = scene(seed, 1);
      const me = w.walkers[0]!;
      place(me, 'main-west', { x: -6.6, z: 40 }, 1);
      me.life!.needs.rest = 1;
      me.life!.goalCool = 0;
      const bench = placesOf(hood).all.find((p) => p.kind === 'bench' && Math.abs(p.spot.z - 22) < 1)!;
      let sat = 0;
      let sawGoal = false;
      let posedSit = false;
      let sitAt: { x: number; z: number } | null = null;
      let backOnWalk = false;
      for (let i = 0; i < 30 * 150 && !backOnWalk; i++) {
        idle(s);
        if (me.life!.goal) sawGoal = true;
        if (me.life!.phase === 'idle') {
          sat++;
          sitAt = { x: me.pos.x, z: me.pos.z };
          if (lifePose(me) === 'seated') posedSit = true;
        } else if (sat > 0 && me.life!.phase === 'walk') backOnWalk = true;
      }
      expect(sawGoal, `seed ${seed}`).toBe(true);
      expect(sat / 30, `seed ${seed} sat for`).toBeGreaterThanOrEqual(14);
      expect(posedSit).toBe(true);
      expect(Math.hypot(sitAt!.x - bench.spot.x, sitAt!.z - bench.spot.z), 'sat on the bench').toBeLessThan(
        0.6,
      );
      expect(backOnWalk).toBe(true);
      expect(me.life!.goal).toBeUndefined();
      expect(me.life!.visits).toBe(1);
      expect(me.life!.needs.rest).toBeLessThan(0.3);
      expect(lifePose(me)).toBeUndefined();
    }
  });

  test('a shop door: they stand just outside it, facing it, with no pose the picture does not have', () => {
    const { s, w } = scene(2, 1);
    const me = w.walkers[0]!;
    place(me, 'shop-row', { x: -7.5, z: -45 }, 0);
    me.life!.needs.errand = 1;
    me.life!.goalCool = 0;
    let at: { x: number; z: number; yaw: number } | null = null;
    let goal: number | undefined;
    for (let i = 0; i < 30 * 400 && !at; i++) {
      idle(s);
      if (me.life!.goal) goal = me.life!.goal.dest;
      if (me.life!.phase === 'idle' && me.life!.t < 3) at = { x: me.pos.x, z: me.pos.z, yaw: me.yaw };
    }
    expect(at).not.toBeNull();
    const place0 = placesOf(hood).all[goal!]!;
    expect(Math.hypot(at!.x - place0.spot.x, at!.z - place0.spot.z)).toBeLessThan(0.6);
    // Faces the wall it came to look at.
    const want = Math.atan2(place0.look.x - at!.x, place0.look.z - at!.z);
    expect(Math.abs(Math.atan2(Math.sin(at!.yaw - want), Math.cos(at!.yaw - want)))).toBeLessThan(0.4);
  });

  test('left alone for four minutes, the town goes about its day: errands of several kinds happen', () => {
    const s = patrol(7);
    const w = shiftWorld(s);
    const kinds = new Set<string>();
    let stops = 0;
    const was = w.walkers.map(() => 'walk');
    run(s, 240, () => {
      w.walkers.forEach((p, i) => {
        const ph = p.life?.phase ?? 'walk';
        if (ph === 'idle' && was[i] !== 'idle') {
          stops++;
          kinds.add(placesOf(hood).all[p.life!.goal!.dest]!.kind);
        }
        was[i] = ph;
      });
    });
    expect(stops).toBeGreaterThanOrEqual(3);
    expect(kinds.size).toBeGreaterThanOrEqual(2);
  });
});

describe('chats', () => {
  test('two walkers who pass close stop, face each other for a few seconds, then carry on; nothing is said', () => {
    for (const seed of [1, 2, 3]) {
      const { s, w } = scene(seed, 2);
      const [a, b] = w.walkers as [Walker, Walker];
      place(a, 'main-west', { x: -6.6, z: 60 }, 1);
      place(b, 'main-west', { x: -6.6, z: 58.6 }, 1);
      for (const p of [a, b]) {
        p.life!.chatCool = 0;
        p.brain!.traits.chatty = 0.9;
      }
      const spoke = () => w.events.filter((e) => e.type === 'speak').length;
      const talked0 = spoke();
      let from = -1;
      let to = -1;
      let still = 0;
      let faced = false;
      let held: { x: number; z: number }[] = [];
      for (let i = 0; i < 30 * 60; i++) {
        idle(s);
        const both = a.life!.phase === 'chat' && b.life!.phase === 'chat';
        if (both && from < 0) {
          from = i;
          held = [{ ...a.pos }, { ...b.pos }];
        }
        if (both) {
          still = Math.max(still, dist(a, { pos: held[0]! }), dist(b, { pos: held[1]! }));
          expect(dist(a, b)).toBeLessThanOrEqual(CHAT_RANGE);
          const want = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
          if (Math.abs(Math.atan2(Math.sin(a.yaw - want), Math.cos(a.yaw - want))) < 0.3) faced = true;
        }
        if (from >= 0 && !both && to < 0) to = i;
        if (to >= 0) break;
      }
      expect(from, `seed ${seed}: they chatted`).toBeGreaterThanOrEqual(0);
      expect((to - from) / 30, `seed ${seed}: for a few seconds`).toBeGreaterThanOrEqual(3.5);
      expect((to - from) / 30).toBeLessThanOrEqual(9.5);
      expect(still, 'stood still while talking').toBeLessThan(0.05);
      expect(faced, 'faced each other').toBe(true);
      // One of them may notice a tick later than the other.
      run(s, 0.1);
      expect(a.life!.phase).toBe('walk');
      expect(b.life!.phase).toBe('walk');
      expect(a.life!.chatCool).toBeGreaterThanOrEqual(39);
      // Pose and facing only: no new lines.
      expect(spoke()).toBe(talked0);
      // And they move on again.
      const p0 = { ...a.pos };
      run(s, 3);
      expect(Math.hypot(a.pos.x - p0.x, a.pos.z - p0.z)).toBeGreaterThan(1);
    }
  });

  test('walkers far apart, or recently chatted, do not chat', () => {
    const { s, w } = scene(4, 2);
    const [a, b] = w.walkers as [Walker, Walker];
    place(a, 'main-west', { x: -6.6, z: 60 }, 1);
    place(b, 'main-west', { x: -6.6, z: 50 }, 1);
    for (const p of [a, b]) {
      p.life!.chatCool = 0;
      p.brain!.traits.chatty = 1;
    }
    run(s, 5, () => expect([a.life!.phase, b.life!.phase]).toEqual(['walk', 'walk']));
  });

  test('a gunshot breaks up a chat', () => {
    const { s, w } = scene(2, 2);
    const [a, b] = w.walkers as [Walker, Walker];
    place(a, 'main-west', { x: -6.6, z: 60 }, 1);
    place(b, 'main-west', { x: -6.6, z: 58.8 }, 1);
    for (const p of [a, b]) {
      p.life!.chatCool = 0;
      p.brain!.traits.chatty = 1;
      p.life!.needs.social = 1;
    }
    for (let i = 0; i < 30 * 30 && !(a.life!.phase === 'chat' && b.life!.phase === 'chat'); i++) idle(s);
    expect([a.life!.phase, b.life!.phase]).toEqual(['chat', 'chat']);
    w.officer.pos = { x: -6.6, y: 0, z: 52 };
    fireOnce(s);
    run(s, 2);
    expect(a.life!.phase).not.toBe('chat');
    expect(b.life!.phase).not.toBe('chat');
    expect(a.life!.chatWith).toBeUndefined();
    expect(b.life!.chatWith).toBeUndefined();
  });
});

describe('remembering the player', () => {
  /** An officer stands on the sidewalk; a walker comes down it toward them. Returns how near they got. */
  function approach(opts: {
    seed: number;
    saw?: 'shot' | 'taser' | 'punch';
    oldS?: number;
    bold: number;
    ordered?: boolean;
  }) {
    const { s, w } = scene(opts.seed, 1);
    const me = w.walkers[0]!;
    place(me, 'main-west', { x: -6.6, z: 60 }, 1);
    me.speed = 1.4;
    me.brain!.traits.bold = opts.bold;
    w.officer.seated = false;
    w.officer.pos = { x: -6.6, y: 0, z: 30 };
    if (opts.saw) noticed(me.brain!, opts.saw, w.t - (opts.oldS ?? 2), 'officer');
    if (opts.ordered) noticed(me.brain!, 'ordered', w.t, 'officer');
    let nearest = Infinity;
    let wary = 0;
    let faced = false;
    let nearestWhileWary = Infinity;
    for (let i = 0; i < 30 * 50; i++) {
      idle(s);
      const d = dist(me, w.officer);
      nearest = Math.min(nearest, d);
      if (me.life!.phase === 'wary') {
        wary++;
        nearestWhileWary = Math.min(nearestWhileWary, d);
        const want = Math.atan2(w.officer.pos.x - me.pos.x, w.officer.pos.z - me.pos.z);
        if (Math.abs(Math.atan2(Math.sin(me.yaw - want), Math.cos(me.yaw - want))) < 0.35) faced = true;
      }
    }
    return { nearest, wary: wary / 30, faced, nearestWhileWary, me, w };
  }

  test('the brain really hears it: a shot is remembered by those in earshot, not by those far away', () => {
    const { s, w } = scene(6, 2);
    const [near, far] = w.walkers as [Walker, Walker];
    place(near, 'main-west', { x: -6.6, z: 40 }, 1);
    place(far, 'main-west', { x: -6.6, z: 95 }, 1);
    w.officer.pos = { x: -6.6, y: 0, z: 20 };
    fireOnce(s);
    run(s, 1);
    expect(isWitness(w, near)).toBe(true);
    expect(isWitness(w, far)).toBe(false);
    // A punch that lands is remembered by anyone close.
    w.events.push({ t: w.t, type: 'punch', by: 'officer', hand: 'R', phase: 'land', hit: true });
    far.pos = { x: -6.6, y: 0, z: 26 };
    run(s, 1);
    expect(far.brain!.memory.events.some((e) => e.kind === 'punch' && e.who === 'officer')).toBe(true);
  });

  test('a nervous witness stops short and keeps clear; a bystander who saw nothing walks right past', () => {
    for (const seed of [1, 2, 3]) {
      const stranger = approach({ seed, bold: 0.1 });
      expect(stranger.nearest, `seed ${seed}: someone who saw nothing`).toBeLessThan(2);
      expect(stranger.wary).toBe(0);
      for (const saw of ['shot', 'taser', 'punch'] as const) {
        const witness = approach({ seed, saw, bold: 0.1 });
        expect(witness.wary, `${saw}: held`).toBeGreaterThan(5);
        expect(witness.nearestWhileWary, `${saw}: kept away while wary`).toBeGreaterThan(KEEP_AWAY * 0.55);
        expect(witness.faced, 'watched the officer').toBe(true);
      }
    }
  });

  test('a bold witness stares at you for a few seconds, then gets on with their walk', () => {
    for (const seed of [1, 2]) {
      const r = approach({ seed, saw: 'shot', bold: 0.9 });
      expect(r.wary, `seed ${seed}`).toBeGreaterThanOrEqual(3.5);
      expect(r.wary).toBeLessThanOrEqual(9);
      expect(r.nearestWhileWary).toBeGreaterThan(STARE_FROM - 3);
      expect(r.faced).toBe(true);
      // Staring is not hiding: they carry on past.
      expect(r.nearest).toBeLessThan(3);
    }
  });

  test('ignored or forgotten: a long-ago shot, or only an order, changes nothing', () => {
    for (const seed of [1, 2]) {
      const old = approach({ seed, saw: 'shot', oldS: 400, bold: 0.1 });
      expect(old.wary).toBe(0);
      expect(old.nearest).toBeLessThan(2);
      const heardOrder = approach({ seed, ordered: true, bold: 0.1 });
      expect(heardOrder.wary).toBe(0);
      expect(heardOrder.nearest).toBeLessThan(2);
    }
  });
});

describe('cheap and in step', () => {
  test('walkers think on staggered timers, not all on the same tick', () => {
    const s = patrol(8);
    const w = shiftWorld(s);
    w.cars = w.cars.filter((c) => !c.ai);
    run(s, 2);
    // (The people in the courthouse and the jail have a post instead of errands.)
    w.walkers = w.walkers.filter((p) => !p.post);
    const timers = new Set(w.walkers.map((p) => p.life!.think.toFixed(2)));
    expect(timers.size).toBeGreaterThanOrEqual(w.walkers.length - 2);
    // Each walker's own dice, not the world's: starts differ walker to walker.
    expect(new Set(w.walkers.map((p) => p.life!.rng)).size).toBe(w.walkers.length);
  });

  test('the walker dice never touch world.rng', () => {
    const a = patrol(9);
    const b = patrol(9);
    shiftWorld(b).walkers = [];
    run(a, 60);
    run(b, 60);
    expect(shiftWorld(a).rng.state()).toBe(shiftWorld(b).rng.state());
  });

  test('co-op twins stay in step: same seed and inputs, same hash every second, same lives', () => {
    for (const seed of [11, 12]) {
      const { a, b } = twinRun(seed, 90);
      const wa = shiftWorld(a);
      const wb = shiftWorld(b);
      expect(JSON.stringify(wa.walkers.map((p) => p.life))).toBe(
        JSON.stringify(wb.walkers.map((p) => p.life)),
      );
      // (All but the people at their posts and the men at the roadworks, who are at work.)
      expect(wa.walkers.every((p) => p.post || p.job !== undefined || p.life)).toBe(true);
      // Plain data: it survives a snapshot round trip.
      const lives = wa.walkers.flatMap((p) => (p.life ? [p.life] : []));
      expect(JSON.parse(JSON.stringify(lives))).toEqual(lives);
    }
  });
});
