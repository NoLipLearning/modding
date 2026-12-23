import { describe, expect, it } from 'vitest';
import { BEATS, HANDS, LineBeatSchema, buildCatalog, readActing } from '@ci/shared';
import {
  autoBeats,
  beatInfo,
  createWorld,
  emptyInput,
  layBeat,
  lostBeats,
  pointAt,
  step,
} from '../src/index';
import { POSE_KEYS, POSES } from '../src/skeleton';
import { armsUntil, joinBeats, wordTime } from '../src/beats';
import { lineActs } from '../src/dialogue/gestures';
import { through } from '../src/keys';
import { contentFolder } from './content';

const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-eighty-dollar-ticket')!;
const at = (name: (typeof BEATS)[number], t: number, arms: 'none' | 'left' | 'both' = 'both') => {
  const out = POSES.sit.slice();
  layBeat(out, name, t, { arms });
  return out;
};

describe('beats: what people do on the words they say', () => {
  it.each(BEATS)('%s starts and ends where the body was, without a jump', (name) => {
    const { secs, hit } = beatInfo(name);
    expect(hit).toBeLessThan(secs);
    expect(at(name, 0)).toEqual(POSES.sit);
    expect(at(name, secs)).toEqual(POSES.sit);
    for (let t = 0; t < secs; t += 1 / 30) {
      const [a, b] = [at(name, t), at(name, t + 1 / 30)];
      POSE_KEYS.forEach((k, i) => expect(Math.abs(b[i]! - a[i]!), `${k} at ${t}`).toBeLessThan(0.55));
    }
  });

  it('leaves cuffed arms where they are, but the head still talks', () => {
    const arm = POSE_KEYS.indexOf('shRx');
    expect(at('point', 0.4)[arm]).not.toBeCloseTo(POSES.sit[arm]!);
    expect(at('point', 0.4, 'none')[arm]).toBe(POSES.sit[arm]);
    expect(at('point', 0.4, 'none')).not.toEqual(POSES.sit);
    expect(at('point', 0.4, 'left')[arm]).toBe(POSES.sit[arm]);
  });

  it('one gesture runs into the next: the hand does not drop in between', () => {
    const gap = 0.5;
    const next = armsUntil('palm')! + gap;
    const acts = joinBeats([
      { at: 0, who: 'a', do: 'palm' as const },
      { at: next, who: 'a', do: 'chop' as const },
      { at: 9, who: 'a', do: 'palm' as const },
      { at: 0.4, who: 'b', do: 'nod' as const },
    ]);
    expect(acts.map((a) => (a as { hold?: number }).hold)).toEqual([expect.closeTo(gap), undefined, undefined, undefined]); // prettier-ignore
    const arm = POSE_KEYS.indexOf('shRx');
    const lift = (hold: number) => {
      const out = POSES.idle.slice();
      layBeat(out, 'palm', next, { hold });
      return Math.abs(out[arm]! - POSES.idle[arm]!);
    };
    expect(lift(gap)).toBeGreaterThan(lift(0) + 0.3);
  });

  it('a joint keeps moving through a key on its way, and never swings past one', () => {
    const [at, v] = [
      [0, 0.3, 0.6, 1],
      [0, 0.5, 1, 1],
    ];
    const f = (t: number) => through(4, (i) => at[i]!, (i) => v[i]!, t); // prettier-ignore
    expect((f(0.31) - f(0.29)) / 0.02).toBeGreaterThan(1);
    for (let t = 0; t <= 1; t += 0.01) expect(f(t)).toBeLessThanOrEqual(1 + 1e-9);
  });

  it('lands on the word', () => {
    expect(wordTime('Yes, I do. Very well.', 'very', 2.1)).toBeCloseTo(1.1);
  });

  it('finds gestures in words nobody wrote any for, always the same ones', () => {
    const line = "No, I'm not paying eighty dollars for that.";
    expect(autoBeats(line, 'driver', 3)[0]).toEqual({ do: 'shake', on: 'No' });
    expect(autoBeats(line, 'driver', 3)).toEqual(autoBeats(line, 'driver', 3));
    expect(autoBeats('Step out of the car.', 'officer', 2, 'driver').map((b) => b.who)).toContain('driver');
  });

  it("the officer's hands fit the words of an order", () => {
    const hands = (text: string) => autoBeats(text, 'officer', 3).map((b) => b.hands)[0];
    expect(hands('Sir, put your hands behind your back.')).toBe('crossWrists');
    expect(hands('Turn around for me.')).toBe('turnRound');
    expect(hands('Okay, just take it easy.')).toBe('easyNow');
    expect(hands('I need your license and registration.')).toBe('handOut');
    expect(Object.keys(HANDS)).toContain(hands('You were doing sixty.')!);
  });

  it('a line can ask for a move of the officer by name, and not for one that does not exist', () => {
    expect(LineBeatSchema.safeParse({ hands: 'count', on: 'two' }).success).toBe(true);
    expect(LineBeatSchema.safeParse({ hands: 'juggle' }).success).toBe(false);
    expect(readActing('driver:caught, officer:count@two')![1]).toEqual({
      hands: 'count',
      who: 'officer',
      on: 'two',
    });
  });

  it('in an ordinary call the officer talks with empty hands only, and the words of an order wait for its own move', () => {
    const w = createWorld(REAL.levels[CALL.level]!, CALL, { seed: 3, driverMode: 'asHappened' });
    Object.assign(w.officer.pos, w.driver.pos, { x: w.driver.pos.x + 2 });
    const line = { type: 'cmd', id: 'x', text: 'So I am telling you now, take it easy, all right?', dur: 3 };
    const own = () => lineActs(w, line).filter((a) => a.hands);
    expect(own()[0]!.hands).toBe('easyNow');
    expect(own()[0]!.at).toBeGreaterThan(w.t + 0.8);
    w.officer.weapon = 1;
    expect(own()).toEqual([]);
  });

  it('every gesture written for the eighty dollar ticket is on words its line still has', () => {
    const lost = CALL.scenes!.flatMap((s) =>
      s.nodes.flatMap((n) =>
        n.steps.flatMap((x) =>
          'say' in x && x.beats ? [x.say].flat().flatMap((l) => lostBeats(l, x.beats!)) : [],
        ),
      ),
    );
    expect(lost).toEqual([]);
  });

  const stand = (call: typeof CALL, secs: number) => {
    const w = createWorld(REAL.levels[call.level]!, call, { seed: 3, driverMode: 'asHappened' });
    const did = new Set<string>();
    for (let i = 0; i < secs * 30; i++) {
      const p = pointAt(w, 'driverDoor')!;
      const [dx, dz] = [p.x - w.officer.pos.x, p.z - w.officer.pos.z];
      const far = Math.hypot(dx, dz) > 0.6;
      step(w, { ...emptyInput(w), yaw: Math.atan2(-dx, -dz), move: { x: 0, z: far ? 1 : 0 } });
      for (const b of w.driver.stage?.beats ?? []) did.add(`${b.do}@${b.from}`);
    }
    return { w, did };
  };

  it('she and the officer keep moving through a minute at the window', () => {
    const { w, did } = stand(CALL, 75);
    const hands = w.events.filter((e) => e.type === 'beat').length;
    expect(did.size).toBeGreaterThan(20);
    expect(hands).toBeGreaterThanOrEqual(4);
  });

  it('a call that does not ask for it gets none from its scenes, only the hands of ordinary talk', () => {
    const plain = {
      ...CALL,
      scenes: CALL.scenes!.map(({ acted: _, ...s }) => ({
        ...s,
        nodes: s.nodes.map((n) => ({
          ...n,
          steps: n.steps.map((x) => {
            if (!('say' in x)) return x;
            const { beats: _b, ...rest } = x;
            return rest;
          }),
        })),
      })),
    };
    const { w, did } = stand(plain, 40);
    expect(did.size).toBe(0);
    // The officer still talks with the hands, by the rules for ordinary lines (gestures.ts).
    expect(w.events.some((e) => e.type === 'beat' && e.do)).toBe(false);
  });
});
