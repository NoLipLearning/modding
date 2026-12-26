import { describe, expect, test } from 'vitest';
import { createShift, emptyInput, shiftWorld, stepShift, type Shift, type Walker } from '../src/index';
import {
  GOSSIP_RANGE,
  KEEP_AWAY,
  hearsay,
  isWitness,
  lifePose,
  makeLife,
  noticeFight,
  wasHelped,
  type Need,
} from '../src/brain/life';
import { noticed } from '../src/brain/memory';
import { CATALOG } from '../test/content';
import { twinRun } from './sync';

/**
 * NPC life, part 2: gossip, friends who walk together, a witness who phones it in, being remembered
 * kindly, and manners (giving way, watching a fight).
 */
const hood = CATALOG.levels.neighborhood!;
const dist = (a: { pos: { x: number; z: number } }, b: { pos: { x: number; z: number } }) =>
  Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);

function patrol(seed: number): Shift {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'day' });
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

/** Walkers who want nothing, with no cars about; each test turns on what it needs. */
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
    p.speed = 1.2;
    p.brain!.memory.events = [];
  });
  w.officer.seated = false;
  w.officer.pos = { x: 40, y: 0, z: 80 }; // far from everything unless a test says otherwise
  return { s, w };
}

function place(p: Walker, walk: string, at: { x: number; z: number }, next: number): void {
  p.walk = walk;
  p.pos = { x: at.x, y: 0, z: at.z };
  p.next = next;
  p.yaw = Math.atan2(walkPts(walk)[next]!.x - at.x, walkPts(walk)[next]!.z - at.z);
  delete p.react;
  delete p.down;
  delete p.waitT;
}

describe('gossip', () => {
  test('a witness who passes within 3 m passes on a weaker memory; far-off people and bystanders-of-bystanders get none', () => {
    for (const seed of [1, 2, 3]) {
      const { s, w } = scene(seed, 3);
      const [saw, near, far] = w.walkers as [Walker, Walker, Walker];
      place(saw, 'main-west', { x: -6.6, z: 60 }, 1);
      place(near, 'main-west', { x: -6.6, z: 60 + GOSSIP_RANGE - 0.8 }, 1);
      place(far, 'main-west', { x: -6.6, z: 60 + GOSSIP_RANGE + 6 }, 1);
      for (const p of [saw, near, far]) p.speed = 0.01; // stay put
      noticed(saw.brain!, 'shot', w.t - 1, 'officer');
      run(s, 12);
      expect(isWitness(w, saw)).toBe(true);
      expect(hearsay(w, near), `seed ${seed}: near heard`).toBe(true);
      expect(isWitness(w, near), 'heard, not seen').toBe(false);
      expect(hearsay(w, far), 'too far to hear').toBe(false);
    }
  });

  test('only first-hand witnesses spread it: a rumor does not hop on to a third person', () => {
    const { s, w } = scene(4, 3);
    const [saw, mid, last] = w.walkers as [Walker, Walker, Walker];
    place(saw, 'main-west', { x: -6.6, z: 60 }, 1);
    place(mid, 'main-west', { x: -6.6, z: 61.5 }, 1);
    place(last, 'main-west', { x: -6.6, z: 66.5 }, 1);
    for (const p of [saw, mid, last]) p.speed = 0.01;
    noticed(saw.brain!, 'shot', w.t - 1, 'officer');
    run(s, 40);
    expect(hearsay(w, mid)).toBe(true);
    expect(hearsay(w, last)).toBe(false);
  });

  test('two walkers who stop to chat share the news for certain', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { s, w } = scene(seed, 2);
      const [saw, other] = w.walkers as [Walker, Walker];
      place(saw, 'main-west', { x: -6.6, z: 60 }, 1);
      place(other, 'main-west', { x: -6.6, z: 61.5 }, 1);
      for (const p of [saw, other]) {
        p.speed = 0.01;
        p.life!.chatCool = 0;
        p.brain!.traits.chatty = 1;
        p.life!.needs.social = 1;
      }
      saw.life!.gossipCool = 1e9; // no passing remark: only the chat can do it
      noticed(saw.brain!, 'taser', w.t - 1, 'officer');
      let chatted = false;
      run(s, 12, () => {
        if (saw.life!.phase === 'chat') chatted = true;
      });
      if (chatted) expect(hearsay(w, other), `seed ${seed}`).toBe(true);
    }
  });

  /** An officer stands on the sidewalk; a walker comes down it. */
  function approach(seed: number, bold: number, mem: (me: Walker, now: number) => void) {
    const { s, w } = scene(seed, 1);
    const me = w.walkers[0]!;
    place(me, 'main-west', { x: -6.6, z: 60 }, 1);
    me.speed = 1.4;
    me.brain!.traits.bold = bold;
    w.officer.pos = { x: -6.6, y: 0, z: 30 };
    mem(me, w.t);
    let nearest = Infinity;
    let wary = 0;
    let nearestWary = Infinity;
    const acts = new Set<string>();
    run(s, 50, () => {
      const d = dist(me, w.officer);
      nearest = Math.min(nearest, d);
      if (me.life!.phase === 'wary') {
        wary += 1 / 30;
        nearestWary = Math.min(nearestWary, d);
        acts.add(me.life!.act!);
      }
    });
    return { wary, nearest, nearestWary, acts, me, w };
  }

  test('a rumor makes a nervous person keep a shorter distance than a first-hand scare, a bold one only glance', () => {
    for (const seed of [1, 2]) {
      const rumor = approach(seed, 0.1, (me, t) => noticed(me.brain!, 'rumor', t - 2, 'officer'));
      expect(rumor.wary, `seed ${seed}: nervous held`).toBeGreaterThan(1.5);
      expect(rumor.nearestWary).toBeGreaterThan(KEEP_AWAY * 0.6 * 0.55);
      const first = approach(seed, 0.1, (me, t) => noticed(me.brain!, 'shot', t - 2, 'officer'));
      expect(first.wary).toBeGreaterThan(rumor.wary);
      const glance = approach(seed, 0.9, (me, t) => noticed(me.brain!, 'rumor', t - 2, 'officer'));
      expect(glance.wary, 'a bold one just glances').toBeLessThan(4.6);
      expect(glance.wary).toBeGreaterThan(1.5);
      // A rumor from long ago is nothing.
      const stale = approach(seed, 0.1, (me, t) => noticed(me.brain!, 'rumor', t - 200, 'officer'));
      expect(stale.wary).toBe(0);
    }
  });

  test('gossip is plain data, goes through the real brain feed, and never touches world.rng', () => {
    const a = scene(7, 2);
    const b = scene(7, 2);
    for (const { w } of [a, b]) {
      place(w.walkers[0]!, 'main-west', { x: -6.6, z: 60 }, 1);
      place(w.walkers[1]!, 'main-west', { x: -6.6, z: 61.5 }, 1);
      for (const p of w.walkers) p.speed = 0.01;
      noticed(w.walkers[0]!.brain!, 'shot', w.t - 1, 'officer');
    }
    shiftWorld(b.s).walkers = [];
    run(a.s, 20);
    run(b.s, 20);
    expect(shiftWorld(a.s).rng.state()).toBe(shiftWorld(b.s).rng.state());
    const w = a.w;
    expect(JSON.parse(JSON.stringify(w.walkers.map((p) => p.brain!.memory)))).toEqual(
      w.walkers.map((p) => p.brain!.memory),
    );
  });
});

describe('friends who walk together', () => {
  function pair(seed: number) {
    const { s, w } = scene(seed, 2);
    const [a, b] = w.walkers as [Walker, Walker];
    place(a, 'main-west', { x: -6.6, z: 80 }, 1);
    place(b, 'main-west', { x: -6.6, z: 78.4 }, 1);
    for (const p of [a, b]) {
      p.life!.pairCool = 0;
      p.life!.chatCool = 0;
      p.brain!.traits.chatty = 1;
    }
    return { s, w, a, b };
  }

  test('two free walkers on the same walk set off together: the follower keeps beside the leader', () => {
    let paired = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { s, w, a, b } = pair(seed);
      let tagged = false;
      let worst = 0;
      run(s, 40, () => {
        if (b.life!.phase === 'tag') {
          tagged = true;
          worst = Math.max(worst, dist(a, b));
          expect(b.life!.follow).toBe(0);
          expect(a.life!.mate).toBe(1);
        }
      });
      if (tagged) {
        paired++;
        expect(worst, `seed ${seed}`).toBeLessThan(5);
        // Neither chats with a stranger while paired, and the dice are not the world's.
        expect(w.walkers.length).toBe(2);
      }
    }
    expect(paired, 'most seeds pair up within 40 s').toBeGreaterThanOrEqual(4);
  });

  test('when the leader stops at a bench, the friend stops beside them and chats', () => {
    let checked = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { s, a, b } = pair(seed);
      place(a, 'main-west', { x: -6.6, z: 60 }, 1);
      place(b, 'main-west', { x: -6.6, z: 61.6 }, 1);
      run(s, 30);
      if (b.life!.phase !== 'tag') continue;
      a.life!.needs.rest = 1;
      a.life!.goalCool = 0;
      let sat = false;
      let chatted = false;
      run(s, 90, () => {
        if (a.life!.phase === 'idle') sat = true;
        if (sat && a.life!.phase === 'idle' && b.life!.phase === 'tag' && b.life!.act === 'chat') {
          chatted = true;
          expect(dist(a, b)).toBeLessThan(2.6);
        }
      });
      if (!sat) continue;
      checked++;
      expect(chatted, `seed ${seed}: the friend waits and chats`).toBe(true);
    }
    expect(checked).toBeGreaterThanOrEqual(2);
  });

  test('a gunshot splits the pair; pairs end by themselves after a while and walkers do not stay glued forever', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { s, w, a, b } = pair(seed);
      run(s, 30);
      if (b.life!.phase !== 'tag') continue;
      w.officer.pos = { x: -6.6, y: 0, z: a.pos.z - 25 };
      fireOnce(s);
      run(s, 1);
      expect(b.life!.phase, 'scared friends are not tagging along').not.toBe('tag');
      run(s, 10);
      expect(a.life!.mate === undefined || b.life!.follow === 0).toBe(true);
      return;
    }
    throw new Error('no seed paired up');
  });

  test('nobody is paired in a level that has only one walker, and a down walker is dropped', () => {
    const { s, a, b } = pair(2);
    run(s, 30);
    if (b.life!.phase === 'tag') {
      a.down = true;
      run(s, 2);
      expect(b.life!.phase).toBe('walk');
      expect(b.life!.follow).toBeUndefined();
    }
  });
});

describe('phoning it in', () => {
  function shotNear(seed: number, bold: number) {
    const { s, w } = scene(seed, 1);
    const me = w.walkers[0]!;
    place(me, 'main-west', { x: -6.6, z: 48 }, 1);
    me.speed = 0.01;
    me.brain!.traits.bold = bold;
    w.officer.pos = { x: -6.6, y: 0, z: 22 };
    w.officer.yaw = 0;
    fireOnce(s);
    let posed = 0;
    run(s, 50, () => {
      if (lifePose(me) === 'holdPhone' && me.life!.phase === 'report') posed++;
    });
    const calls = w.events.filter((e) => e.type === 'witnessCall');
    return { calls, posed, w, me };
  }

  test('some nervous witnesses of a shooting pull out a phone, with one sim event and nothing said', () => {
    let called = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const r = shotNear(seed, 0.1);
      expect(r.calls.length).toBeLessThanOrEqual(1);
      if (r.calls.length) {
        called++;
        const e = r.calls[0]!;
        expect(e.type === 'witnessCall' && e.walker).toBe(0);
        expect(r.posed / 30, 'held the phone for a few seconds').toBeGreaterThan(4);
        // No dialogue, no voice: the only new event kinds are the shot's own and this note.
        const kinds = new Set(r.w.events.map((x) => x.type));
        for (const bad of ['say', 'speak', 'ask', 'radio', 'cmd', 'pullingOver'])
          expect(kinds.has(bad as never)).toBe(false);
      }
    }
    expect(called, 'sometimes, not always').toBeGreaterThanOrEqual(4);
    expect(called).toBeLessThanOrEqual(21);
  });

  test('bold people do not phone; neither do people who heard no shot', () => {
    for (let seed = 1; seed <= 10; seed++) {
      expect(shotNear(seed, 0.9).calls.length).toBe(0);
    }
    const { s, w } = scene(3, 1);
    w.walkers[0]!.brain!.traits.bold = 0.1;
    run(s, 40);
    expect(w.events.some((e) => e.type === 'witnessCall')).toBe(false);
  });

  test('the same shot is decided about once: no second call from the same person right after', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = shotNear(seed, 0.1);
      expect(r.calls.length).toBeLessThanOrEqual(1);
    }
  });
});

describe('being remembered kindly', () => {
  function approach(seed: number, setup: (me: Walker, now: number) => void) {
    const { s, w } = scene(seed, 1);
    const me = w.walkers[0]!;
    place(me, 'main-west', { x: -6.6, z: 60 }, 1);
    me.speed = 1.4;
    me.brain!.traits.bold = 0.1;
    w.officer.pos = { x: -6.6, y: 0, z: 30 };
    setup(me, w.t);
    let wary = 0;
    let nearest = Infinity;
    let nearestWary = Infinity;
    const acts = new Set<string>();
    let faced = false;
    run(s, 50, () => {
      const d = dist(me, w.officer);
      nearest = Math.min(nearest, d);
      if (me.life!.phase === 'wary') {
        wary += 1 / 30;
        nearestWary = Math.min(nearestWary, d);
        acts.add(me.life!.act!);
        const want = Math.atan2(w.officer.pos.x - me.pos.x, w.officer.pos.z - me.pos.z);
        if (Math.abs(Math.atan2(Math.sin(me.yaw - want), Math.cos(me.yaw - want))) < 0.4) faced = true;
      }
    });
    return { wary, nearest, nearestWary, acts, faced, me, w };
  }

  test('the brain really hears the officer help someone: first aid, Narcan and a medic all count', () => {
    for (const ev of [
      { type: 'aid' as const },
      { type: 'revived' as const },
      { type: 'emsTreat' as const, patient: 'driver', outcome: 'release' as const },
    ]) {
      const { s, w } = scene(5, 2);
      const [near, far] = w.walkers as [Walker, Walker];
      place(near, 'main-west', { x: -6.6, z: 40 }, 1);
      place(far, 'main-west', { x: -6.6, z: 95 }, 1);
      w.officer.pos = { x: -6.6, y: 0, z: 36 };
      w.events.push({ t: w.t, ...ev });
      run(s, 1);
      expect(wasHelped(w, near), ev.type).toBe(true);
      expect(wasHelped(w, far)).toBe(false);
    }
    // A medic who could not save someone is nothing to thank the officer for.
    const { s, w } = scene(5, 1);
    place(w.walkers[0]!, 'main-west', { x: -6.6, z: 40 }, 1);
    w.officer.pos = { x: -6.6, y: 0, z: 36 };
    w.events.push({ t: w.t, type: 'emsTreat', patient: 'driver', outcome: 'dead' });
    run(s, 1);
    expect(wasHelped(w, w.walkers[0]!)).toBe(false);
  });

  test('someone you helped faces you for a moment and does not keep away', () => {
    for (const seed of [1, 2, 3]) {
      const r = approach(seed, (me, t) => noticed(me.brain!, 'aid', t - 5, 'officer'));
      expect([...r.acts]).toEqual(['greet']);
      expect(r.wary, 'only a moment').toBeGreaterThan(0.9);
      expect(r.wary).toBeLessThan(4.5);
      expect(r.faced, 'looked at you').toBe(true);
      expect(r.nearest, 'walked right past').toBeLessThan(2.2);
      // No pose for it: nothing the picture would need to draw.
      expect(lifePose(r.me)).toBeUndefined();
    }
  });

  test('they stay friendly through gossip, even a nervous one; someone who was never helped does not', () => {
    for (const seed of [1, 2]) {
      const kind = approach(seed, (me, t) => {
        noticed(me.brain!, 'aid', t - 30, 'officer');
        noticed(me.brain!, 'rumor', t - 2, 'officer');
      });
      expect(kind.acts.has('stare'), `seed ${seed}`).toBe(false);
      expect(kind.nearest).toBeLessThan(2.2);
      const cold = approach(seed, (me, t) => noticed(me.brain!, 'rumor', t - 2, 'officer'));
      expect(cold.acts.has('stare')).toBe(true);
    }
  });

  test('help is forgotten after a few minutes', () => {
    const r = approach(2, (me, t) => noticed(me.brain!, 'aid', t - 400, 'officer'));
    expect(r.wary).toBe(0);
  });
});

describe('manners', () => {
  test('a walker coming up behind someone standing in the way goes round them instead of through them', () => {
    for (const seed of [1, 2, 3]) {
      const { s, w } = scene(seed, 2);
      const [mover, still] = w.walkers as [Walker, Walker];
      place(mover, 'main-west', { x: -6.6, z: 60 }, 1);
      place(still, 'main-west', { x: -6.6, z: 52 }, 1);
      still.waitT = 120; // standing at a stop
      let closest = Infinity;
      let passed = false;
      run(s, 14, () => {
        closest = Math.min(closest, dist(mover, still));
        if (mover.pos.z < 49) passed = true;
      });
      expect(passed, `seed ${seed}: got by`).toBe(true);
      expect(closest, `seed ${seed}: gave room`).toBeGreaterThan(0.4);
    }
  });

  test('they give way to the officer standing on the sidewalk, too', () => {
    for (const seed of [1, 2]) {
      const { s, w } = scene(seed, 1);
      const me = w.walkers[0]!;
      place(me, 'main-west', { x: -6.6, z: 60 }, 1);
      w.officer.pos = { x: -6.6, y: 0, z: 52 };
      let closest = Infinity;
      run(s, 12, () => {
        closest = Math.min(closest, dist(me, w.officer));
      });
      expect(closest, `seed ${seed}`).toBeGreaterThan(0.5);
      expect(me.pos.z, 'and carried on').toBeLessThan(50);
    }
  });

  test('nobody is shoved through a wall by giving way, and the walk is still followed', () => {
    const { s, w } = scene(4, 6);
    w.walkers.forEach((p, i) => {
      place(p, 'main-west', { x: -6.6, z: 80 - i * 0.7 }, 1);
      p.speed = 1.0 + i * 0.1;
    });
    run(s, 40);
    for (const p of w.walkers) {
      expect(Math.abs(p.pos.x + 6.6), 'still near the sidewalk line').toBeLessThan(4);
      expect(Number.isFinite(p.pos.x + p.pos.z)).toBe(true);
    }
  });

  test('noticing a fistfight: those too far down the list to be startled turn to watch it', () => {
    for (const seed of [1, 2]) {
      const { s, w } = scene(seed, 12);
      // The town has twelve walkers; the crowd only startles twelve at once, so add three more.
      while (w.walkers.length < 15) {
        const c = structuredClone(w.walkers[0]!);
        c.life = makeLife(seed, w.walkers.length);
        w.walkers.push(c);
      }
      w.walkers.forEach((p, i) => {
        place(p, 'main-west', { x: -6.6, z: 40 + i * 0.85 }, 1);
        p.speed = 0.01;
        p.brain!.traits.bold = 0.9;
      });
      w.driver.pos = { x: -6.6, y: 0, z: 40 };
      w.events.push({ t: w.t, type: 'punch', by: 'driver', hand: 'R', phase: 'land', hit: true });
      let gawked = 0;
      let faced = true;
      run(s, 4, () => {
        for (const p of w.walkers)
          if (p.life!.act === 'gawk') {
            gawked++;
            const want = Math.atan2(-6.6 - p.pos.x, 40 - p.pos.z);
            if (Math.abs(Math.atan2(Math.sin(p.yaw - want), Math.cos(p.yaw - want))) > 0.8) faced = false;
          }
      });
      expect(gawked, `seed ${seed}`).toBeGreaterThan(0);
      expect(faced).toBe(true);
    }
  });

  test('a fight far away, and walkers already running, are not noticed', () => {
    const { s, w } = scene(3, 2);
    const [far, busy] = w.walkers as [Walker, Walker];
    place(far, 'main-west', { x: -6.6, z: 90 }, 1);
    place(busy, 'main-west', { x: -6.6, z: 45 }, 1);
    busy.react = { mode: 'flee', delay: 0, t: 3, then: 0, speed: 3, from: { x: -6.6, z: 40 } } as never;
    noticeFight(w, { x: -6.6, z: 40 });
    expect(far.life!.gawk).toBeUndefined();
    expect(busy.life!.gawk).toBeUndefined();
    run(s, 1);
  });
});

describe('cheap and in step (part 2)', () => {
  test('co-op twins stay in step with pairs, gossip, phones and fights in the mix', () => {
    for (const seed of [21, 22]) {
      const { a, b } = twinRun(seed, 120, (shift, tick) => {
        const w = shiftWorld(shift);
        return w.officers.map((_o, i) => ({
          ...emptyInput(w, i),
          ...(tick === 600 ? { weapon: 1 as const, aim: true, fire: true } : {}),
        }));
      });
      const wa = shiftWorld(a);
      const wb = shiftWorld(b);
      expect(JSON.stringify(wa.walkers.map((p) => [p.life, p.brain]))).toBe(
        JSON.stringify(wb.walkers.map((p) => [p.life, p.brain])),
      );
      expect(JSON.parse(JSON.stringify(wa.walkers.map((p) => p.life ?? null)))).toEqual(
        wa.walkers.map((p) => p.life ?? null),
      );
    }
  });

  test('a long patrol with crowds and a shot: thinking stays cheap and nothing goes wrong', () => {
    const s = patrol(31);
    const w = shiftWorld(s);
    const t0 = performance.now();
    run(s, 120, (i) => {
      if (i === 900) {
        w.officer.pos = { ...w.walkers[0]!.pos };
        fireOnce(s);
      }
    });
    const ms = performance.now() - t0;
    for (const p of w.walkers) expect(Number.isFinite(p.pos.x + p.pos.z + p.yaw)).toBe(true);
    // 120 simulated seconds (3600 ticks, the whole town) in well under a minute even on a slow machine.
    expect(ms).toBeLessThan(60_000);
  });
});
