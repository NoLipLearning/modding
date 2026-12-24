import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step } from '../src';
import { othersIn } from '../src/others';
import { CATALOG } from '../test/content';

/**
 * Eric, Dec 24: nothing passes through anything. Sergeant Biscuit walks round people.
 * Before: on every traffic stop he walked in through the officer (34 cm deep) and out through them again.
 */
describe('the police dog walks round people', () => {
  test.each(['traffic-stop', 'domestic-3b', 'motel-noise', 'aftermath-gnomes', 'donut-heist'])('%s', (id) => {
    const call = CATALOG.incidents.find((i) => i.id === id)!;
    for (const seed of [1, 2]) {
      const driverMode = seed === 2 ? 'flee' : 'comply';
      const w = createWorld(CATALOG.levels[call.level]!, call, { seed, driverMode, twists: 'none', k9: true });
      let [deep, walked] = [0, 0];
      let where = '';
      for (let i = 0; i < 150 * 30; i++) {
        step(w, { ...emptyInput(w), ...(i === 300 ? { command: 'k9' as const } : {}) });
        const k = w.k9;
        if (!k || k.phase === 'waiting' || k.phase === 'gone' || k.dog.mode !== 'walk') continue;
        walked++;
        const people = [
          ...othersIn(w).filter((o) => o.up),
          ...w.civilians
            .filter((c) => c.hp > 0 && c.state !== 'gone' && c.state !== 'down')
            .map((c) => ({ who: c.id, pos: c.pos })),
          ...(w.driver.hp > 0 && !w.driver.ragdoll && w.driver.state !== 'in_car' && !k.chase
            ? [{ who: 'suspect', pos: w.driver.pos }]
            : []),
        ];
        for (const { who, pos } of people)
          for (const far of [-0.3, 0, 0.3]) {
            const x = k.dog.pos.x + Math.sin(k.dog.yaw) * far - pos.x;
            const z = k.dog.pos.z + Math.cos(k.dog.yaw) * far - pos.z;
            const inside = 0.37 - Math.hypot(x, z);
            if (inside > deep) [deep, where] = [inside, `${who} at ${w.t.toFixed(1)}`];
          }
      }
      expect(walked, `seed ${seed}: he came`).toBeGreaterThan(60);
      expect(deep, `seed ${seed}: ${where}`).toBeLessThan(0.16);
      // Nobody holds him up: he has been and gone (at the donut shop there is always somebody else to sit with).
      if (id !== 'donut-heist') expect(w.k9!.phase, `seed ${seed}`).toBe('gone');
    }
  });
});
