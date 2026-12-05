import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { computeReview, toRecording } from '../src/index';
import { moodCause } from '../src/review';
import { aimAtDriver, makeWorld, run } from './helpers';

const ev = (list: Partial<SimEvent>[]) => list as SimEvent[];

describe('moods that read (plan W10)', () => {
  test('the review names the cause: drunk, shouted, swung', () => {
    const main = ev([
      { t: 10, type: 'cmd', id: 'hands', group: 'order' },
      { t: 11, type: 'firm', mood: 'drunk' },
      { t: 14, type: 'brawlHit', by: 'driver', id: 'a' },
    ]);
    expect(moodCause({ temper: 'drunk' }, main, ['drunk'])).toBe('He was drunk. You shouted. He swung.');
  });

  test('a gun in a calm face that made him run is named too', () => {
    const main = ev([
      { t: 5, type: 'mood', from: 'calm', to: 'nervous', why: 'gun', text: '' },
      { t: 9, type: 'flee' },
    ]);
    expect(moodCause({ temper: 'calm' }, main, ['calm', 'nervous'])).toBe(
      'He was nervous. You pointed a gun at him. He ran.',
    );
  });

  test('calm when it went bad, or nothing went bad: no cause line', () => {
    expect(moodCause({ temper: 'calm' }, ev([{ t: 9, type: 'flee' }]), ['calm'])).toBeNull();
    expect(moodCause({ temper: 'hostile' }, ev([{ t: 9, type: 'cuffed' }]), ['hostile'])).toBeNull();
  });

  test('a drunk suspect sounds drunk: the first lines carry a (slurring) tag, then it stops', () => {
    const w = makeWorld({ seed: 3, temper: 'drunk', driverMode: 'comply' });
    w.officer.pos.x = w.driver.pos.x - 1.5;
    w.officer.pos.z = w.driver.pos.z + 1.5;
    for (const id of ['license', 'whose', 'calm', 'weapons', 'license', 'whose', 'calm'] as const) {
      run(w, 0.05, { ...aimAtDriver(w), command: id });
      run(w, 6, aimAtDriver(w));
    }
    const lines = w.events.filter((e) => e.type === 'speak' && e.who === 'driver');
    const tagged = lines.filter((e) => e.type === 'speak' && e.tag === 'slurring');
    expect(tagged.length).toBeGreaterThan(0);
    expect(tagged.length).toBeLessThanOrEqual(4);
  });

  test('across 200 seeded calls, every mood that turned a call bad got a review line', () => {
    let turned = 0;
    for (let s = 1; s <= 200; s++) {
      const w = makeWorld({ seed: s, driverMode: 'random', twists: 'random' });
      w.officer.hp = 1e6;
      const cmds = ['out', 'hands', 'ground', 'license', 'calm'] as const;
      for (let k = 0; k < 8 && !w.mission.ended; k++) {
        const dx = w.driver.pos.x - w.officer.pos.x;
        const dz = w.driver.pos.z - w.officer.pos.z;
        const far = Math.hypot(dx, dz) > 3;
        run(w, 0.05, { ...aimAtDriver(w), command: cmds[(s + k) % cmds.length], firm: (s + k) % 3 === 0 });
        run(w, 3, { ...aimAtDriver(w), move: { x: 0, z: far ? 1 : 0 }, aim: s % 4 === 0 });
      }
      const rec = toRecording(w);
      const main = rec.events.filter((e) => !e.si);
      const bad = main.find(
        (e) =>
          e.type === 'flee' ||
          e.type === 'reach' ||
          e.type === 'stab' ||
          e.type === 'aggression' ||
          (e.type === 'brawlHit' && e.by === 'driver') ||
          (e.type === 'shot' && e.by === 'driver'),
      );
      if (!bad || !rec.temper) continue;
      let mood = rec.temper;
      for (const e of main) if (e.type === 'mood' && e.t <= bad.t) mood = e.to;
      if (mood === 'calm') continue;
      turned++;
      const items = computeReview(rec).items.map(([text]) => text);
      expect(
        items.some((t) => t.startsWith(`He was ${mood}.`)),
        `seed ${s}: ${items.join(' | ')}`,
      ).toBe(true);
    }
    expect(turned).toBeGreaterThan(10);
  });
});
