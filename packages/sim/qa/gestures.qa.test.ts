import { describe, expect, it } from 'vitest';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { canGesture, doLineActs, lineActs } from '../src/dialogue/gestures';
import { POSE_KEYS, POSES } from '../src/skeleton';
import { actBeat, layBeats, type StageBody } from '../src/stage';
import { CATALOG } from '../test/content';

/** People talk with their hands on ordinary calls too, and never in a way that hides a real danger. */
const CALLS = ['traffic-stop', 'noise-complaint', 'shoplifter', 'domestic-3b', 'bar-fight'];

function play(id: string, secs: number, each: (w: World) => void) {
  const call = CATALOG.incidents.find((i) => i.id === id)!;
  const w = createWorld(CATALOG.levels[call.level]!, call, { seed: 4, driverMode: 'comply' });
  for (let i = 0; i < secs * 30 && !w.mission.ended; i++) {
    const ask = i % 240 === 120 ? { command: 'license' } : {};
    step(w, { ...emptyInput(w), ...ask } as Parameters<typeof step>[1]);
    each(w);
  }
  return w;
}

describe('gestures on ordinary lines', () => {
  it.each(CALLS)('%s: people move while they talk, only when they are free to', (id) => {
    let moved = 0;
    let free = 0;
    let seen = 0;
    play(id, 60, (w) => {
      // Whoever has their hands full, or is walking or cuffed, is meant to keep still.
      for (const e of w.events.slice(seen))
        if (e.type === 'speak' && e.who !== 'officer' && canGesture(w, e.who)) free++;
      seen = w.events.length;
      const people = [['driver', w.driver] as const, ...w.civilians.map((c) => [c.id, c] as const)];
      for (const [who, p] of people)
        for (const b of p.stage?.beats ?? [])
          if (b.from === w.t) {
            moved++;
            expect(canGesture(w, who), `${who} ${b.do}`).toBe(true);
            expect(['self', 'thumb', 'slap']).not.toContain(b.do);
          }
    });
    if (free > 3) expect(moved).toBeGreaterThan(free / 4);
  });

  it('people left alone shift about, and a suspect never does what could pass for a reach', () => {
    const did = new Map<string, Set<string>>();
    for (const id of CALLS)
      play(id, 45, (w) => {
        for (const [who, p] of [
          ['driver', w.driver] as const,
          ...w.civilians.map((c) => ['other', c] as const),
        ])
          for (const b of p.stage?.beats ?? []) did.set(who, (did.get(who) ?? new Set()).add(b.do));
      });
    expect(did.get('other')!.size).toBeGreaterThan(5);
    const never = [
      'self',
      'thumb',
      'slap',
      'scratch',
      'rubNeckOnce',
      'watch',
      'pointDown',
      'flinch',
      'recoil',
    ];
    expect([...did.get('driver')!].filter((b) => never.includes(b))).toEqual([]);
  });

  it.each(['calm', 'nervous', 'hostile', 'drunk'] as const)(
    'a %s suspect left alone varies what they do',
    (kind) => {
      const did = new Set<string>();
      const call = CATALOG.incidents.find((i) => i.id === 'noise-complaint')!;
      const w = createWorld(CATALOG.levels[call.level]!, call, { seed: 4, driverMode: 'comply' });
      Object.assign(w.driver, { state: 'standing' });
      w.driver.temper.kind = kind;
      delete w.scene;
      for (let i = 0; i < 40 * 30; i++) {
        w.t = i / 30;
        delete w.driver.stage;
        doLineActs(w);
        for (const b of (w.driver.stage as StageBody | undefined)?.beats ?? []) did.add(b.do);
      }
      expect(did.size).toBeGreaterThanOrEqual(3);
    },
  );

  it('nobody does it in the crisis call', () => {
    const call = CATALOG.incidents.find((i) => i.id === 'person-in-crisis')!;
    const w = createWorld(CATALOG.levels[call.level]!, call, { seed: 4, driverMode: 'comply' });
    for (let i = 0; i < 900; i++) {
      step(w, emptyInput(w));
      expect(w.floor.acts ?? []).toEqual([]);
      expect(w.driver.stage?.beats).toBeUndefined();
    }
  });
});

describe('gestures never hide what matters', () => {
  const arms = ['shLx', 'shRx', 'elL', 'elR', 'shLz', 'shRz'].map((k) => POSE_KEYS.indexOf(k as never));
  /** The same suspect with and without a chop under way, posed by the same rules. */
  const pair = (set: (d: World['driver'], w: World) => void) => {
    const call = CATALOG.incidents.find((i) => i.id === 'noise-complaint')!;
    return [true, false].map((busy) => {
      const w = createWorld(CATALOG.levels[call.level]!, call, { seed: 4, driverMode: 'comply' });
      const d = w.driver;
      set(d, w);
      if (busy) actBeat(w, 'driver', { do: 'chop' });
      const out = [...POSES.reach];
      w.t += 0.3;
      layBeats(w, d, out);
      return arms.map((i) => out[i]!);
    });
  };

  it('a suspect going for a gun is seen going for it, even mid-sentence', () => {
    const [a, b] = pair((d, w) => {
      d.state = 'standing';
      d.windup = { kind: 'draw', at: w.t, until: w.t + 1, seen: w.t };
    });
    expect(a).toEqual(b);
  });

  it.each(['hands_up', 'kneeling'] as const)('%s: the hands do not dip on a word', (state) => {
    const [a, b] = pair((d) => (d.state = state));
    expect(a).toEqual(b);
  });

  it('the control: standing and only talking, the arm does move', () => {
    const [a, b] = pair((d) => (d.state = 'standing'));
    expect(a).not.toEqual(b);
  });

  it('they listen to the officer who is talking to them, not to the first one', () => {
    const call = CATALOG.incidents.find((i) => i.id === 'noise-complaint')!;
    const w = createWorld(CATALOG.levels[call.level]!, call, { seed: 4, driverMode: 'comply' });
    const at = w.driver.pos;
    const near = { ...w.officer, pos: { ...at, x: at.x + 1.5 } };
    w.officer.pos = { ...at, x: at.x + 40 };
    w.officers = [w.officer, near];
    const ask = { type: 'ask', text: 'Do you have any idea why I stopped you tonight?', dur: 3 };
    expect(lineActs(w, { ...ask, oi: 0 })).toEqual([]);
    expect(lineActs(w, { ...ask, oi: 1 }).length).toBeGreaterThan(0);
  });
});
