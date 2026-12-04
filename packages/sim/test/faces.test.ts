import { describe, expect, test } from 'vitest';
import { FACES, MOOD_POSES, faceOf, moodPose, POSES, POSE_KEYS, recordFrame } from '../src/index';
import { makeWorld } from './helpers';

const KINDS = ['calm', 'nervous', 'drunk', 'hostile'] as const;
const k = (key: (typeof POSE_KEYS)[number]) => POSE_KEYS.indexOf(key);

describe('faces and body language (plan C9)', () => {
  test('the face follows the temper, then pain, then out cold', () => {
    const w = makeWorld({ seed: 3 });
    const d = w.driver;
    for (const kind of KINDS) {
      d.temper.kind = kind;
      expect(faceOf(d)).toBe(kind);
    }
    d.flinch = 0.3;
    expect(faceOf(d)).toBe('pain');
    d.flinch = 0;
    d.hp = 0;
    expect(faceOf(d)).toBe('out');
    expect(FACES).toContain(faceOf(d));
  });

  test('the frame carries the face, so co-op and the replay see the same', () => {
    const w = makeWorld({ seed: 4 });
    w.driver.temper.kind = 'drunk';
    recordFrame(w);
    expect(w.frames.at(-1)!.driver.face).toBe('drunk');
  });

  test('each mood stands differently, and nobody stands with arms flung out', () => {
    const w = makeWorld({ seed: 5 });
    const seen = new Set<string>();
    for (const kind of KINDS) {
      w.driver.temper.kind = kind;
      const p = moodPose(w.driver, 1.2, false);
      expect(p).toHaveLength(POSES.idle.length);
      expect(p.every(Number.isFinite)).toBe(true);
      // Left arm out is shLz > 0, right arm out is shRz < 0: never as wide as the old agitated stance.
      expect(p[k('shLz')]!).toBeLessThan(0.4);
      expect(p[k('shRz')]!).toBeGreaterThan(-0.4);
      seen.add(p.map((v) => v.toFixed(2)).join());
    }
    expect(seen.size).toBe(KINDS.length);
  });

  test('a calm or nervous person half raises their hands at gunpoint; a hostile one does not', () => {
    const w = makeWorld({ seed: 6 });
    w.driver.temper.kind = 'nervous';
    expect(moodPose(w.driver, 0, true)).toEqual(MOOD_POSES.halfUp);
    w.driver.temper.kind = 'hostile';
    expect(moodPose(w.driver, 0, true)[k('shLz')]).toBeCloseTo(MOOD_POSES.hostile[k('shLz')]!);
  });

  test('a drunk sways and a nervous one fidgets over time', () => {
    const w = makeWorld({ seed: 7 });
    for (const kind of ['drunk', 'nervous'] as const) {
      w.driver.temper.kind = kind;
      expect(moodPose(w.driver, 0.3, false)).not.toEqual(moodPose(w.driver, 1.1, false));
    }
  });
});
