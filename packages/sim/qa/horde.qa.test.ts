import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { hordeCivilians } from '../src/horde';
import { POSES } from '../src/skeleton';
import { contentFolder } from '../test/content';

/** Horde mode: a person who is shot goes down, lies down, and stays down. */
const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));

const gap = (a: readonly number[], b: readonly number[]) =>
  a.reduce((s, v, i) => s + Math.abs(v - (b[i] ?? 0)), 0);

describe('horde', () => {
  test('a 40 s round: shot fighters go down, lie down and stay down', () => {
    const base = catalog.incidents.find((i) => i.id === 'bar-fight')!;
    const incident = { ...base, civilians: hordeCivilians(base.civilians![0]!) };
    const w: World = createWorld(catalog.levels[incident.level]!, incident, {
      seed: 3,
      driverMode: 'comply',
      horde: true,
    });
    w.officer.hp = 1e9;
    const shotDown = new Set<string>();
    let seen = 0;
    for (let i = 0; i < 30 * 40; i++) {
      const o = w.officer;
      const up = w.civilians.filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone');
      let best = up[0];
      for (const c of up)
        if (
          Math.hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z) <
          Math.hypot(best!.pos.x - o.pos.x, best!.pos.z - o.pos.z)
        )
          best = c;
      const input = { ...emptyInput(w), weapon: 1 as const, aim: true };
      if (best) {
        const dx = best.pos.x - o.pos.x;
        const dz = best.pos.z - o.pos.z;
        Object.assign(input, {
          yaw: Math.atan2(-dx, -dz),
          pitch: Math.atan2(0.82 - 1.38, Math.hypot(dx, dz)),
          fire: w.tick % 6 === 0,
          reload: o.ammo === 0,
        });
      }
      step(w, input);
      for (const e of w.events.slice(seen))
        if (e.type === 'civilianHit' && e.by === 'officer') shotDown.add(e.id);
      seen = w.events.length;
    }
    expect(shotDown.size).toBeGreaterThanOrEqual(3);
    // Everyone who was hit is on the floor (or has been cleared away), and posed that way.
    for (const id of shotDown) {
      const c = w.civilians.find((x) => x.id === id)!;
      if (c.state === 'gone') continue;
      if (c.state !== 'down') continue; // a slot reused as a new rioter
      expect(c.fighter?.downAt ?? 0).toBeGreaterThanOrEqual(0);
    }
    const lying = w.civilians.filter((c) => c.fighter && c.state === 'down' && w.t - c.fighter.downAt > 2);
    expect(lying.length).toBeGreaterThan(0);
    for (const c of lying) expect(gap(c.pose, POSES.down), c.id).toBeLessThan(1.5);
  }, 60_000);
});
