import { describe, expect, test } from 'vitest';
import { createBodyActing, TAKE_S, type Acting, type ActingInput } from '../src/render/bodyActing';

const STAND: number[] = Array.from({ length: 16 }, (_, i) => (i === 0 ? 1 : 0));
const base = { x: 0, z: 0, yaw: 0, voice: 0, lookAt: { x: 0, z: 3 } };
const flat = (a: Acting) => [...Object.values(a).flat(3)] as number[];

function run(secs: number, f: (t: number) => Partial<ActingInput>, pose = STAND, seed = 3) {
  const b = createBodyActing(seed);
  const out: Acting[] = [];
  for (let i = 0; i <= secs * 60; i++) out.push(b.step(pose, { ...base, t: i / 60, ...f(i / 60) }));
  return out;
}

describe('body acting', () => {
  test('the feet stay under a body that shifts its weight, and it does shift', () => {
    const all = run(20, () => ({}));
    expect(Math.max(...all.map((a) => Math.abs(a.hipsX)))).toBeGreaterThan(0.04);
    for (const a of all) {
      expect(Math.abs(a.hipsX + 0.85 * Math.sin(a.hipsRoll + a.legRoll))).toBeLessThan(0.002);
      expect(a.hipsYaw + a.legYaw).toBeCloseTo(0, 6);
    }
  });

  test('talking leans in and lifts one hand more than the other; cuffed hands stay put', () => {
    const talk = () => ({ voice: 3 });
    const a = run(2, talk).at(-1)!;
    expect(a.spineX).toBeGreaterThan(0.1);
    const [l, r] = a.arms.map((x) => -x[2]) as [number, number];
    expect(Math.max(l, r)).toBeGreaterThan(0.8);
    expect(Math.min(l, r)).toBeLessThan(0.5);
    const cuffed = run(2, () => ({ voice: 3, armsHeld: true })).at(-1)!;
    expect(cuffed.arms.flat().every((x) => Math.abs(x) < 1e-9)).toBe(true);
  });

  test('a take goes up, holds still for a second, and leaves no trace', () => {
    for (const kind of ['jump', 'freeze'] as const) {
      const all = run(6, (t) => (t >= 2 ? { take: { at: 2, kind } } : {}));
      const hold = all.slice(Math.round(2.65 * 60), Math.round(3.45 * 60));
      expect(Math.abs(hold[10]!.spineX)).toBeGreaterThan(kind === 'jump' ? 0.25 : 0.08);
      for (const k of ['spineX', 'neckX', 'hipsX'] as const) {
        const v = hold.map((a) => a[k]);
        expect(Math.max(...v) - Math.min(...v), `${kind} ${k}`).toBeLessThan(0.03);
      }
      const plain = run(6, () => ({}));
      const end = Math.round((2 + TAKE_S + 0.1) * 60);
      flat(all[end]!).forEach((v, i) => expect(v).toBeCloseTo(flat(plain[end]!)[i]!, 5));
    }
  });

  test('nothing jumps from one picture to the next: starting, stopping, a weapon coming out', () => {
    const all = run(12, (t) => ({
      voice: t % 3 < 1.6 ? 3 : 0,
      off: t > 9,
      lookAt: { x: t > 5 ? 3 : -3, z: 1 },
      ...(t > 6 ? { take: { at: 6, kind: 'jump' as const } } : {}),
    }));
    for (let i = 1; i < all.length; i++) {
      const [a, b] = [flat(all[i - 1]!), flat(all[i]!)];
      a.forEach((v, k) => expect(Math.abs(v - b[k]!), `${i / 60}`).toBeLessThan(0.17));
    }
    expect(flat(all.at(-1)!).every((v) => Math.abs(v) < 0.001)).toBe(true);
  });

  test('sitting, kneeling and leaning over are left alone', () => {
    for (const change of [{ 0: 0.5 }, { 2: 0.7 }, { 12: -1.4, 14: -1.4, 13: 1.4, 15: 1.4 }] as Record<
      number,
      number
    >[]) {
      const pose = STAND.map((v, i) => change[i] ?? v);
      expect(flat(run(3, () => ({ voice: 3 }), pose).at(-1)!).every((v) => Math.abs(v) < 1e-9)).toBe(true);
    }
  });
});
