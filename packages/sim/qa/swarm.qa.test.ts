import { describe, expect, test } from 'vitest';
import { setOfficerAway, step, emptyInput } from '../src/index';
import { shadowed, twoOnCall, type Bot } from './coopNew';

/** The drones over the data center with two players, and what must hold on every seed. */
const shooter: Bot = (w, oi, tick) => {
  const o = w.officers[oi]!;
  const c = w.swarm!.list.filter((x) => x.st !== 'fall')[oi % Math.max(1, w.swarm!.list.length)];
  if (!c) return { reload: tick % 40 === 0 };
  const [x, y, z] = [c.x - o.pos.x, c.y - 1.45, c.z - o.pos.z];
  return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)), fire: tick % 6 === 0 };
};

describe('the data center', { timeout: 60_000 }, () => {
  test('two players: three copies stay the same through every wave, a drop-out and a late join', () => {
    const w = twoOnCall('data-center', 2, 'asHappened');
    const r = shadowed(w, 170, shooter, {
      each: (_w, tick, all) => {
        if (tick === 320) all((x) => x.mission.flags.push('ready', 'giveRifle'));
        if (tick > 320 && w.swarm!.phase === 'break') all((x) => x.mission.flags.push('ready'));
        if (tick === 900) all((x) => setOfficerAway(x, 1, true));
        if (tick === 1500) all((x) => setOfficerAway(x, 1, false));
      },
    });
    expect(r.rebuilt).toBeGreaterThan(10);
    expect(w.swarm!.n).toBeGreaterThan(2);
    expect(w.swarm!.killed).toBeGreaterThan(20);
    // More people, more drones.
    expect(w.officers.every((o) => o.longGun)).toBe(true);
  });

  test('every wave ends by itself on every seed, and nothing flies through the roof', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const w = twoOnCall('data-center', seed, 'asHappened');
      setOfficerAway(w, 1, true);
      while (w.swarm!.phase !== 'done' && w.swarm!.phase !== 'down' && w.t < 400) {
        step(w, emptyInput(w));
        const inside = w.swarm!.list.find((c) => c.y < -0.4 && Math.abs(c.x) < 31 && Math.abs(c.z) < 21);
        expect(inside, `seed ${seed} at ${w.t.toFixed(1)} s`).toBeUndefined();
        expect(w.swarm!.list.length).toBeLessThanOrEqual(40);
      }
      expect(w.t, `seed ${seed}`).toBeLessThan(400);
    }
  });
});
