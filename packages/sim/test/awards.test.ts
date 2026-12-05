import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import {
  addOfficer,
  banterLine,
  computeReview,
  emptyInput,
  officerForward,
  personnelEntries,
  shiftAwards,
  stepAll,
  toRecording,
  type Recording,
  type World,
} from '../src/index';
import { makeWorld } from './helpers';

const rec = (events: Partial<SimEvent>[], duration = 100): Recording =>
  ({ events: events as SimEvent[], duration }) as unknown as Recording;

describe('end-of-shift awards (plan O9)', () => {
  test('four officers who did different things get four different awards', () => {
    const r = rec([
      ...Array.from({ length: 6 }, () => ({ type: 'shot', by: 'officer', oi: 0 }) as Partial<SimEvent>),
      { type: 'taser', oi: 1 },
      { type: 'taser', oi: 1 },
      ...Array.from({ length: 9 }, () => ({ type: 'cmd', oi: 2 }) as Partial<SimEvent>),
      { type: 'officerHit', oi: 3 },
      { type: 'officerHit', oi: 3 },
    ]);
    const a = shiftAwards([r], ['Ann', 'Bo', 'Cy', 'Di']);
    expect(a.map((x) => x.award)).toEqual([
      'Most Paperwork',
      'Tase First',
      'Community Relations',
      'Human Shield',
    ]);
    expect(new Set(a.map((x) => x.award)).size).toBe(4);
    expect(a[0]!.why).toContain('6 rounds');
  });

  test('time spent down wins Paid Leave, and a quiet crew still gets different awards', () => {
    const r = rec([
      { type: 'officerFell', t: 10, oi: 1 },
      { type: 'officerUp', t: 50, oi: 1 },
    ]);
    const a = shiftAwards([r], ['A', 'B', 'C', 'D', 'E']);
    expect(a[1]!.award).toBe('Paid Leave');
    expect(a[1]!.why).toContain('40 s');
    expect(new Set(a.map((x) => x.award)).size).toBe(5);
    expect(shiftAwards([r], ['Solo'])).toEqual([]);
  });
});

/** Officer 1 stands 3 m in front of officer 0, who faces away from the suspect. */
function lineUp(): World {
  const w = makeWorld({ seed: 3 });
  addOfficer(w, 'Partner');
  const [a, b] = w.officers;
  a!.yaw = Math.atan2(a!.pos.x - w.driver.pos.x, a!.pos.z - w.driver.pos.z);
  a!.pitch = -0.05;
  const f = officerForward(w);
  b!.pos = { x: a!.pos.x + f.x * 3, y: 0, z: a!.pos.z + f.z * 3 };
  return w;
}
const fire = (w: World, extra: Record<string, unknown>) =>
  stepAll(w, [
    { ...emptyInput(w, 0), yaw: w.officers[0]!.yaw, pitch: -0.05, aim: true, ...extra },
    emptyInput(w, 1),
  ]);

describe('friendly fire (plan O9)', () => {
  test('a round into a partner wounds them, costs points, and goes in the shooter file only', () => {
    const w = lineUp();
    fire(w, { weapon: 1 });
    for (let i = 0; i < 40; i++) fire(w, {});
    const hp = w.officers[1]!.hp;
    fire(w, { fire: true });
    const hit = w.events.find((e) => e.type === 'officerHit');
    expect(hit && hit.type === 'officerHit' && hit.ff).toBe(0);
    expect(w.officers[1]!.hp).toBeLessThan(hp);
    expect(w.officers[1]!.wound?.bleed).toBeGreaterThan(0);
    const r = computeReview(toRecording(w));
    expect(r.items.some(([t]) => t.startsWith('Shot a partner'))).toBe(true);
    expect(r.officers?.map((o) => o.friendly)).toEqual([1, 0]);
    const file = (you: number) => personnelEntries({ ...r, you }).map((e) => e.text);
    expect(file(0).some((t) => t.startsWith('Shot a partner'))).toBe(true);
    expect(file(1).some((t) => t.startsWith('Shot a partner'))).toBe(false);
  });
});

describe('crew radio lines (plan O9)', () => {
  test('only a crew hears them', () => {
    const said = (crew: number) => {
      const out = new Set<string>();
      for (let t = 0; t < 95 * 60; t += 1 / 30) {
        const l = banterLine(11, t, 1 / 30, 'night', crew);
        if (l) out.add(l);
      }
      return [...out];
    };
    const crewOnly = (l: string) => /partner|buddy|crew|carpool|two to a car|friendly fire/i.test(l);
    expect(said(1).some(crewOnly)).toBe(false);
    expect(said(3).filter(crewOnly).length).toBeGreaterThan(3);
  });
});
