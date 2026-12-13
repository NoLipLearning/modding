import { describe, expect, test } from 'vitest';
import { addOfficer, computeReview, emptyInput, stepAll, toRecording, type World } from '../src/index';
import { OFFICER_TASED_S, tasePartner } from '../src/combat';
import { cuffTantrum } from '../src/ragdoll/control';
import { makeWorld, run } from './helpers';

/** Eric (Dec 12): the taser works on everybody, and co-op players can hurt each other. */

function pair(): World {
  const w = makeWorld({ seed: 4 });
  addOfficer(w, 'P2');
  run(w, 1);
  return w;
}
const idle = (w: World, s: number) => {
  for (let i = 0; i < s * 30; i++) stepAll(w, [emptyInput(w, 0), emptyInput(w, 1)]);
};

describe('player vs player', () => {
  test('a tased partner goes down unhurt for one cycle, then gets up alone, every time', () => {
    const w = pair();
    const p2 = w.officers[1]!;
    for (let k = 0; k < 30; k++) {
      const hp = p2.hp;
      tasePartner(w, 1, 0);
      expect(p2.down?.tased).toBe(true);
      expect(p2.alive).toBe(false);
      idle(w, OFFICER_TASED_S + 0.2);
      expect(p2.down).toBeUndefined();
      expect(p2.alive).toBe(true);
      expect(p2.hp).toBe(hp);
    }
    expect(w.events.some((e) => e.type === 'officerHit' && e.by === 'taser' && e.ff === 0)).toBe(true);
  });

  test('the IA card treats tasing your partner as paid leave, with its own line', () => {
    const w = pair();
    tasePartner(w, 1, 0);
    idle(w, 1);
    const ia = computeReview(toRecording(w)).ia!;
    expect(ia.consequence).toBe('Paid leave');
    expect(ia.violations.some((v) => /Tased your own partner/.test(v.text))).toBe(true);
  });

  test('about 1 in 20 cuffed suspects throws a spinning tantrum, decided the same on every machine', () => {
    let n = 0;
    for (let s = 0; s < 400; s++) if (cuffTantrum(makeWorld({ seed: s }))) n++;
    expect(n).toBeGreaterThan(8);
    expect(n).toBeLessThan(40);
  });
});
