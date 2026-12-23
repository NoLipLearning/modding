import { describe, expect, test } from 'vitest';
import { emptyInput, setOfficerAway, stateHash, stepAll, useHint, viewAs, type World } from '../src/index';
import { officerFalls } from '../src/officerDown';
import { shadowed, twoOnCall, type Bot } from './coopNew';

/** Sergeant Biscuit with two officers: both reaching for him at once, and one gone in the middle of it. */
const PET = 'F  Pet Sergeant Biscuit';
const sniffed = (seed: number): World => {
  const w = twoOnCall('traffic-stop', seed, 'comply');
  w.opts.k9 = true;
  const idle = () => w.officers.map((_o, i) => emptyInput(w, i));
  for (let i = 0; i < 90 * 30 && w.k9?.phase !== 'result'; i++) stepAll(w, idle());
  expect(w.k9?.phase).toBe('result');
  const d = w.k9!.dog.pos;
  [1.2, -1.2].forEach((x, i) => {
    const o = w.officers[i]!;
    o.pos = { x: d.x + x, y: 0, z: d.z };
    o.yaw = (Math.sign(x) * Math.PI) / 2;
  });
  stepAll(w, idle());
  return w;
};
const both: Bot = (_w, _oi, tick) => (tick === 5 ? { interact: true } : {});
const pets = (w: World) => w.events.filter((e) => e.type === 'k9' && e.result === 'pet');

describe('two officers and the K9', { timeout: 120_000 }, () => {
  test.each([1, 2, 3])('both pet him on the same tick: one does, and every copy agrees (seed %i)', (seed) => {
    const w = sniffed(seed);
    for (const i of [0, 1]) {
      viewAs(w, i);
      expect(useHint(w)).toBe(PET);
    }
    // Rebuilt from a snapshot every half second, so several times in the middle of the pet.
    const r = shadowed(w, 45, both, { rebuild: 15 });
    expect(r.rebuilt).toBeGreaterThan(20);
    expect(pets(w)).toHaveLength(1);
    expect(w.officers.some((o) => o.seated)).toBe(false);
    expect(w.k9!.phase).toBe('gone');
  });

  test.each(['drops out', 'goes down'])('the one petting him %s: he finishes and goes home', (how) => {
    const w = sniffed(2);
    shadowed(w, 45, both, {
      rebuild: 15,
      each: (x, tick, all) => {
        if (tick !== 30) return;
        expect(x.k9!.dog.mode).toBe('pet');
        const oi = x.k9!.petBy!;
        all((y) => (how === 'drops out' ? setOfficerAway(y, oi, true) : officerFalls(y, y.officers[oi]!)));
      },
    });
    expect(w.k9!.dog.mode).not.toBe('pet');
    expect(w.k9!.phase).toBe('gone');
  });

  test('the other one can pet him afterwards', () => {
    const w = sniffed(1);
    shadowed(w, 12, (_w, oi, tick) => (tick === 5 + oi * 180 ? { interact: true } : {}), { rebuild: 15 });
    expect(pets(w).map((e) => e.oi ?? 0)).toEqual([0, 1]);
  });

  test('the hash sees where the dog is', () => {
    const w = sniffed(1);
    const was = stateHash(w);
    w.k9!.dog.pos.x += 1;
    expect(stateHash(w)).not.toBe(was);
  });
});
