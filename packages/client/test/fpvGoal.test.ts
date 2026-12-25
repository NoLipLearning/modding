import { describe, expect, it } from 'vitest';
import { nextStep, type FpvHelp, type FpvMark } from '../src/hud/fpvHud';

// Eric, Dec 24: "i didnt know what to do really". While you fly there is always one next step on the screen.
const mark = (dist: number, edge?: 1 | -1): FpvMark => ({
  name: 'LORNA',
  bag: 5,
  x: 640,
  y: 300,
  dist,
  ...(edge ? { edge } : {}),
});
const help = (marks: FpvMark[]): FpvHelp => ({ marks, names: ['LORNA', 'KEITH'], up: 'SPACE', go: 'W' });
type F = Parameters<typeof nextStep>[0];
const fly = (o: Partial<F>) => ({ phase: 'fly', swipes: 0, ammo: 1, caught: 0, speed: 8, ...o }) as F;

describe('the next step in the drone call', () => {
  it('always says something, short enough for its box', () => {
    for (const marks of [[], [mark(4)], [mark(20)], [mark(6, 1)]])
      for (const swipes of [0, 1, 6])
        for (const ammo of [0, 2])
          for (const netted of [undefined, [{ si: 0 }], [{ si: 1 }], [{ si: 1, up: true }]] as F['netted'][])
            for (let t = 0; t < 30; t += 3) {
              const s = nextStep(
                fly({ swipes, ammo, speed: t, ...(netted ? { netted } : {}) }),
                t,
                help(marks),
              );
              expect(s.length, s).toBeGreaterThan(10);
              expect(s.length, s).toBeLessThan(58);
            }
  });
  it('tells a lost player where to look, and a slow one to speed up', () => {
    expect(nextStep(fly({}), 0, help([]))).toMatch(/CAN'T SEE THEM/);
    expect(nextStep(fly({}), 0, help([mark(6, -1)]))).toMatch(/ARROW/);
    expect(nextStep(fly({ speed: 2 }), 0, help([mark(6)]))).toMatch(/SLOW/);
  });
});
