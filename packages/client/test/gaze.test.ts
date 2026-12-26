import { describe, expect, it } from 'vitest';
import { createAttention, namesIn, type Person } from '../src/render/gaze';
import type { SimEvent } from '@ci/shared';

const who = (over: Partial<Record<string, Partial<Person>>> = {}) => {
  const base: Record<string, Person> = {
    o0: { x: 0, z: 0, y: 1.4, side: 'officer' },
    s0: { x: -1, z: 2, y: 1.3, side: 'suspect', sex: 'm' },
    'c:karen': { x: 1, z: 2, y: 1.3, side: 'other', sex: 'f' },
    'c:dave': { x: 2, z: 3, y: 1.3, side: 'other', sex: 'm' },
  };
  for (const [k, v] of Object.entries(over)) base[k] = { ...base[k]!, ...v } as Person;
  return new Map(Object.entries(base));
};
const says = (e: object) => ({ type: 'speak', t: 10, dur: 4, ...e }) as unknown as SimEvent;
/** Who `key` looks at, every 1/30 s from `from` to `to`. */
const watch = (
  a: ReturnType<typeof createAttention>,
  people: Map<string, Person>,
  key: string,
  from: number,
  to: number,
  given?: { x: number; z: number } | null,
  attends = false,
) => {
  // prettier-ignore
  a.see(people);
  const out: string[] = [];
  for (let t = from; t < to; t += 1 / 30) {
    const l = a.look(key, t, 5, given, attends);
    out.push(l ? ([...people].find(([, p]) => p.x === l.x && p.z === l.z)?.[0] ?? 'thing') : 'nobody');
  }
  return out;
};
const share = (l: string[], k: string) => l.filter((x) => x === k).length / l.length;

describe('who people look at', () => {
  it('the officer only some of the time when it is quiet: the others too, and nothing much', () => {
    const l = watch(createAttention(), who(), 's0', 0, 120);
    expect(share(l, 'o0')).toBeGreaterThan(0.3);
    expect(share(l, 'o0')).toBeLessThan(0.65);
    expect(share(l, 'c:karen') + share(l, 'c:dave')).toBeGreaterThan(0.2);
    expect(share(l, 'thing')).toBeGreaterThan(0.03);
    // Alone with the officer it is mostly the officer, but not only.
    const two = who();
    for (const k of ['c:karen', 'c:dave']) two.delete(k);
    const alone = share(watch(createAttention(), two, 's0', 0, 120), 'o0');
    expect(alone).toBeGreaterThan(0.55);
    expect(alone).toBeLessThan(0.9);
  });

  it('somebody who has left while their words are still in the air: nobody trips over them', () => {
    // In a browser this stopped the picture: every frame failed until the line was over.
    for (const text of ['Officer, he did it. She saw them.', 'Ask him. Ask her. Ask the officer.']) {
      const a = createAttention();
      a.note(says({ who: 'civilian', civ: 'gone', text }));
      expect(() => watch(a, who(), 's0', 9.8, 16)).not.toThrow();
    }
  });

  it('whoever is talking, whatever kind of person listens, and still just after', () => {
    // Medics, firefighters and the dog's handler only ever looked at the officer.
    const p = who({
      m: { x: 2, z: 1, y: 1.4, side: 'other' },
      h: { x: -2, z: 1, y: 1.4, side: 'other' },
      f2: { x: 0, z: 4, y: 1.4, side: 'other' },
    });
    const a = createAttention();
    a.note(says({ who: 'civilian', civ: 'dave', dur: 4, text: 'So anyway, the goat got in.' }));
    for (const key of ['m', 'h', 'f2', 's0', 'c:karen'])
      expect(share(watch(a, p, key, 10.5, 16), 'c:dave'), key).toBeGreaterThan(0.75);
    expect(a.hears('f2', 12, 5)?.who).toBe('c:dave');
    // A medic, and a man shouting over the hoses.
    a.note(says({ who: 'medic', t: 20, text: 'Give me some room.' }));
    expect(share(watch(a, p, 'h', 20.5, 23.9), 'm')).toBeGreaterThan(0.75);
    a.note({ type: 'yell', t: 30, man: 2, at: { x: 0, y: 1, z: 4 }, words: 'Water on!', dur: 2 } as never);
    expect(share(watch(a, p, 's0', 30.5, 31.9), 'f2')).toBeGreaterThan(0.75);
  });

  it('the one they are answering', () => {
    const a = createAttention();
    a.note(says({ who: 'civilian', civ: 'karen', text: 'You took my chair.' }));
    a.note(says({ who: 'medic', t: 14.5, text: 'Nobody took a chair.' }));
    const p = who({ m: { x: 2, z: 1, y: 1.4, side: 'other' } });
    expect(share(watch(a, p, 'm', 15, 18), 'c:karen')).toBeGreaterThan(0.75);
  });

  it('whoever is talking while the officer aims at somebody else, but not while the gun is on them', () => {
    const a = createAttention();
    a.note(says({ who: 'civilian', civ: 'dave', text: 'So anyway, the goat got in.' }));
    const aimed = (x: number, z: number) => who({ o0: { armed: true, aim: Math.atan2(x, z) } });
    expect(share(watch(a, aimed(-1, 2), 'c:karen', 10.5, 13.9), 'c:dave')).toBeGreaterThan(0.75);
    expect(share(watch(a, aimed(1, 2), 'c:karen', 10.5, 13.9), 'o0')).toBe(1);
  });

  it('the woman he is talking about, on the word, and she looks up at him', () => {
    const a = createAttention();
    a.note(says({ who: 'driver', text: 'I was just standing there and she threw a shoe at my head.' }));
    const word = 10 + 4 * namesIn('I was just standing there and she threw a shoe at my head.')[0]!.at;
    expect(share(watch(a, who(), 's0', word, word + 0.6), 'c:karen')).toBe(1);
    expect(share(watch(a, who(), 's0', 10, word - 0.2), 'o0')).toBe(1);
    expect(share(watch(a, who(), 'c:karen', word + 0.4, word + 1.2), 's0')).toBe(1);
  });

  it('whoever the sim says is talking, with only short breaks; and a scene’s own look is left alone', () => {
    const p = who();
    const dave = p.get('c:dave')!;
    const a = createAttention();
    a.note(says({ who: 'civilian', civ: 'dave', dur: 40, text: 'So anyway, that is when the goat got in.' }));
    const l = watch(a, p, 's0', 12, 48, { x: dave.x, z: dave.z }, true);
    expect(share(l, 'c:dave')).toBeGreaterThan(0.75);
    expect(share(l, 'c:dave')).toBeLessThan(1);
    expect(share(watch(a, p, 's0', 12, 48, { x: 9, z: 9 }), 'thing')).toBe(1);
    expect(share(watch(a, p, 's0', 12, 48, null), 'nobody')).toBe(1);
  });

  it('a gun that is out, and nothing else', () => {
    const l = watch(createAttention(), who({ s0: { armed: true } }), 'c:karen', 0, 40);
    expect(share(l, 's0')).toBe(1);
  });

  it('towards a shot, then back', () => {
    const a = createAttention();
    a.note({ type: 'shot', t: 5, from: { x: 7, y: 1, z: -3 } } as unknown as SimEvent);
    expect(share(watch(a, who(), 'c:karen', 5.5, 6.3), 'thing')).toBe(1);
    expect(share(watch(a, who(), 'c:karen', 7, 9), 'thing')).toBe(0);
  });

  it('the officer who is talking when there are two, and the dead look at nobody', () => {
    const p = who({ o1: { x: 3, z: 0, y: 1.4, side: 'officer' }, 'c:dave': { out: true } });
    const a = createAttention();
    a.note(says({ who: 'officer', oi: 1, text: 'Sir. Over here.' }));
    expect(share(watch(a, p, 's0', 10, 13.9), 'o1')).toBeGreaterThan(0.6);
    expect(share(watch(a, p, 'c:dave', 0, 20), 'nobody')).toBe(1);
    expect(share(watch(a, p, 's0', 20, 60), 'c:dave')).toBe(0);
  });

  it('the same again when the replay is wound back', () => {
    const [a, b] = [createAttention(), createAttention()];
    for (const x of [a, b]) x.note(says({ who: 'driver', text: 'He did it, officer. He always does it.' }));
    watch(b, who(), 's0', 0, 30);
    expect(watch(b, who(), 's0', 9, 16)).toEqual(watch(a, who(), 's0', 9, 16));
  });

  it('never flicks: every look is held long enough to read', () => {
    const a = createAttention();
    a.note(says({ who: 'driver', dur: 9, text: 'He came over, he took my chair, she laughed, and then he sat in it, and they all just watched him.' })); // prettier-ignore
    for (const key of ['s0', 'c:karen', 'c:dave']) {
      const l = watch(a, who(), key, 0, 60);
      let run = 0;
      let short = 0;
      for (let i = 1; i < l.length; i++)
        if (l[i] === l[i - 1]) run++;
        else {
          if (run < 7) short++;
          run = 0;
        }
      expect(short, key).toBeLessThanOrEqual(1);
    }
  });

  /** Whole looks shorter than 0.35 s in what `watch` saw. */
  const flicks = (l: string[]) => {
    let [run, n] = [0, 0];
    for (let i = 1; i < l.length; i++)
      if (l[i] === l[i - 1]) run++;
      else {
        if (run < 10) n++;
        run = 0;
      }
    return n;
  };
  const shot = (t: number, x = 7, z = -3) =>
    ({ type: 'shot', t, from: { x, y: 1, z } }) as unknown as SimEvent;

  it('on the word also when the line had to wait its turn (t is when it really starts)', () => {
    const text = 'I was just standing there and she threw a shoe at my head.';
    const a = createAttention();
    a.note(says({ who: 'driver', text, wait: 3 }));
    const word = 10 + 4 * namesIn(text)[0]!.at;
    expect(share(watch(a, who(), 's0', word, word + 0.6), 'c:karen')).toBe(1);
  });

  it('one of two drawn guns, not both by turns', () => {
    const a = createAttention();
    const seen: string[] = [];
    for (let i = 0; i < 300; i++) {
      const sway = 0.02 * Math.sin(i / 1.5);
      a.see(
        who({ o0: { x: -3 + sway, armed: true }, o1: { x: 1, z: 0, y: 1.4, side: 'officer', armed: true } }),
      );
      seen.push(a.look('s0', i / 30, 5)!.who!);
    }
    expect(new Set(seen).size).toBe(1);
  });

  it('towards the shooting for as long as it goes on, without flicking', () => {
    for (const gap of [0.2, 0.5]) {
      const a = createAttention();
      a.see(who());
      const [seen, passing]: string[][] = [[], []];
      let next = 5;
      for (let t = 5; t < 9; t += 1 / 30) {
        if (t >= next) {
          a.note(shot(next));
          next += gap;
        }
        for (const [l, x] of [
          [seen, a.look('c:karen', t, 5)],
          [passing, a.passing('c:dave', t, 6)],
        ] as const)
          // prettier-ignore
          l!.push(x && !x.who ? 'bang' : 'else');
      }
      for (const l of [seen, passing]) {
        expect(share(l!.slice(15), 'bang'), `every ${gap}`).toBe(1);
        expect(flicks(l!.slice(15))).toBe(0);
      }
    }
  });

  it('the way a far shot came from, at something near enough for the eyes and neck to turn to', () => {
    const a = createAttention();
    a.note(shot(5, 30, 2));
    a.see(who());
    for (const l of [a.look('c:karen', 6, 5)!, a.passing('c:karen', 6, 5)!]) {
      expect(Math.hypot(l.x - 1, l.z - 2)).toBeLessThan(12);
      expect(l.x).toBeGreaterThan(5);
    }
  });

  it('a horde gunman who fires', () => {
    const a = createAttention();
    a.see(who());
    a.note({ type: 'hordeShot', t: 5, id: 'dave', hit: false } as unknown as SimEvent);
    expect(share(watch(a, who(), 'c:karen', 5.5, 6.3), 'c:dave')).toBe(1);
  });

  it('the officer who shouts from ten metres off, not the quiet one beside them', () => {
    const a = createAttention();
    a.note(says({ who: 'officer', oi: 0, text: 'Sir! Step away from the goat.' }));
    const p = who({ o0: { z: -8 }, o1: { x: 1, z: 0, y: 1.4, side: 'officer' } });
    expect(share(watch(a, p, 's0', 10.5, 13.9), 'o0')).toBeGreaterThan(0.6);
  });

  it('not a stranger walking by for "she", when nobody knows who he is', () => {
    const text = 'I was just standing there and she threw a shoe at my head.';
    const a = createAttention();
    a.note(says({ who: 'driver', text }));
    const word = 10 + 4 * namesIn(text)[0]!.at;
    const p = who({ 'c:walker': { x: -1, z: 3, y: 1.4, side: 'other' } });
    expect(share(watch(a, p, 's0', word, word + 0.6), 'c:karen')).toBe(1);
  });

  it('nobody for words that were never said, when a second suspect is cut off', () => {
    const text = 'I was just standing there and she threw a shoe at my head.';
    const a = createAttention();
    a.note(says({ who: 'driver', si: 1, text }));
    a.note({ type: 'cutOff', t: 10.5, who: 'driver' } as unknown as SimEvent);
    const word = 10 + 4 * namesIn(text)[0]!.at;
    const p = who({ s1: { x: 0, z: 3, y: 1.3, side: 'suspect', sex: 'm' } });
    expect(share(watch(a, p, 's1', word, word + 0.6), 'c:karen')).toBe(0);
  });
});
