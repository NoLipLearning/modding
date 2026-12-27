import { describe, expect, test } from 'vitest';
import { createLiftCrew, HOLD } from '../src/render/liftCrew';

/** Eric's crew calls: when it takes everybody, everybody's hands are on it (they used to lift a door from across the hall). */
const spots = [
  { x: 1.6, z: 2 },
  { x: 0.1, z: 2.2 },
  { x: -0.6, z: 1.9 },
];
const take = (crew: ReturnType<typeof createLiftCrew>, at: { x: number; z: number }, t = 1) =>
  spots.forEach((_, oi) =>
    crew.note({ t, type: 'heave', n: oi + 1, of: 3, at, ...(oi ? { oi } : {}) }, (i) => spots[i]),
  );
const door = { hinge: { x: -0.5, z: 0 }, rotY: 0, width: 1 };

describe('hands on what the crew lifts', () => {
  test('at a door: an arm away, side by side, facing it', () => {
    const crew = createLiftCrew();
    take(crew, { x: 0, z: 0 });
    const at = spots.map((p, oi) => crew.place(oi, p, 1.5, [door])!);
    for (const p of at.slice(1)) {
      expect(p.w).toBeCloseTo(1);
      expect(Math.abs(p.z)).toBeLessThan(0.8);
      expect(Math.cos(p.yaw)).toBeLessThan(-0.95);
    }
    const x = at.map((p) => p.x).sort((a, b) => a - b);
    expect(x[1]! - x[0]!).toBeGreaterThan(0.55);
    expect(x[2]! - x[1]!).toBeGreaterThan(0.55);
  });

  test('they have the door until it stands again, then let go', () => {
    const crew = createLiftCrew();
    take(crew, { x: 0, z: 0 });
    const see = (t: number, k?: number) =>
      crew.place(1, spots[1]!, t, [door], k === undefined ? [] : [{ i: 0, k, side: 1 }]);
    expect(see(4.5)!.w).toBeCloseTo(1);
    const early = see(5, 0.1)!;
    const late = see(6, 0.8)!;
    expect(early.w).toBeCloseTo(1);
    expect(late.x).toBeGreaterThan(early.x + 0.5);
    expect(see(6.5, 1)!.w).toBeCloseTo(1);
    expect(see(6.5 + HOLD.step, 1)).toBeUndefined();
  });

  test('round a man: near enough to hold, no noses in his face, not in each other', () => {
    const crew = createLiftCrew();
    take(crew, { x: 0, z: 0 });
    const at = spots.map((p, oi) => crew.place(oi, p, 1.5)!);
    for (const p of at) expect(Math.hypot(p.x, p.z)).toBeGreaterThan(0.8);
    for (const p of at.slice(1)) expect(Math.hypot(p.x, p.z)).toBeLessThan(1);
    expect(Math.hypot(at[1]!.x - at[2]!.x, at[1]!.z - at[2]!.z)).toBeGreaterThan(0.45);
  });

  test('walking off lets go, and it is over by itself', () => {
    const crew = createLiftCrew();
    take(crew, { x: 0, z: 0 });
    expect(crew.place(1, { x: 3, z: 2 }, 1.5)).toBeUndefined();
    expect(crew.place(1, spots[1]!, 1 + HOLD.after + 0.1)).toBeUndefined();
  });

  test('a whole lawn of something: hold of its edge until it goes, in with it, then let go', () => {
    const crew = createLiftCrew();
    const wide = [
      { x: 2.7, z: 0 },
      { x: -1, z: 2.4 },
      { x: 0, z: -2.6 },
    ];
    wide.forEach((_, oi) =>
      crew.note(
        { t: 1, type: 'heave', n: oi + 1, of: 3, at: { x: 0, z: 0, r: 2.1 }, ...(oi ? { oi } : {}) },
        (i) => wide[i],
      ),
    );
    const far = (t: number, moved?: number) => {
      const p = crew.place(1, wide[1]!, t, [], [], moved);
      return p && Math.hypot(p.x, p.z);
    };
    expect(far(1.5)).toBeCloseTo(2.3);
    expect(far(4.5, 0.5)).toBeCloseTo(2.3);
    expect(far(5.75, 5)).toBeCloseTo(HOLD.shoved);
    expect(far(5 + HOLD.shove, 5)).toBeUndefined();
  });
});
