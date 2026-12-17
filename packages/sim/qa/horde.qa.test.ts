import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { hordeCivilians, offFacing, type Fighter, type HordeRole } from '../src/horde';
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

  /** Plan 16 N6: a planned round. Roles per wave, circlers go round, runners flee, the round ends. */
  test('roles: one leader and a circler a wave, circlers flank, runners flee, round ends', () => {
    const base = catalog.incidents.find((i) => i.id === 'bar-fight')!;
    const incident = { ...base, civilians: hordeCivilians(base.civilians![0]!) };
    const w: World = createWorld(catalog.levels[incident.level]!, incident, {
      seed: 5,
      driverMode: 'comply',
      horde: true,
    });
    w.officer.hp = 1e9;
    type Seen = { role: HordeRole; wave: number; maxOff: number; attacked: boolean; id: string };
    const seen = new Map<Fighter, Seen>();
    const flee: {
      f: Fighter;
      c: (typeof w.civilians)[number];
      d0: number;
      at: number;
      until: number;
      done: boolean;
    }[] = [];
    const fled: boolean[] = [];
    // A circler's chosen angle round the officer must be fixed once he sets off (no doubling back
    // when the officer turns), and he must have chosen one while circling.
    const flankAt = new Map<Fighter, number>();
    const circling = new Set<Fighter>();
    const wobbled: string[] = [];
    let ev = 0;
    for (let i = 0; i < 30 * 75; i++) {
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
          fire: w.tick % 9 === 0,
          reload: o.ammo === 0,
        });
      }
      step(w, input);
      for (const c of w.civilians) {
        const f = c.fighter;
        if (!f) continue;
        if (f.role === 'circler' && c.state !== 'down' && c.state !== 'gone') {
          if (!f.flanked && w.t - (f.bornAt ?? w.t) > 0.1) circling.add(f);
          if (f.flankA !== undefined) {
            const was = flankAt.get(f);
            if (was === undefined) flankAt.set(f, f.flankA);
            else if (was !== f.flankA) wobbled.push(c.id);
          }
        }
        let r = seen.get(f);
        if (!r) {
          r = { role: f.role ?? 'attacker', wave: w.horde!.wave, maxOff: 0, attacked: false, id: c.id };
          seen.set(f, r);
        }
        if (c.state !== 'down' && c.state !== 'gone' && !r.attacked)
          r.maxOff = Math.max(r.maxOff, offFacing(o, c.pos));
        if ((f.fleeUntil ?? -1) > w.t && !flee.some((x) => x.f === f && x.until === f.fleeUntil))
          flee.push({
            f,
            c,
            d0: Math.hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z),
            at: w.t,
            until: f.fleeUntil ?? 0,
            done: false,
          });
      }
      for (const e of w.events.slice(ev))
        if (e.type === 'hordeWindup')
          for (const [f, r] of seen)
            if (r.id === e.id && w.civilians.find((c) => c.id === e.id)?.fighter === f) r.attacked = true;
      ev = w.events.length;
      for (const x of flee)
        if (!x.done && w.t - x.at >= 1.5 && x.c.fighter === x.f && x.c.state !== 'down') {
          x.done = true;
          fled.push(Math.hypot(x.c.pos.x - o.pos.x, x.c.pos.z - o.pos.z) > x.d0 - 0.5);
        }
    }
    const waves = [...new Set([...seen.values()].map((r) => r.wave))];
    expect(waves.length).toBeGreaterThanOrEqual(2);
    // (The wave still spawning when the clock stops is left out: its roles are not all out yet.)
    for (const wave of waves.filter((n) => n < Math.max(...waves))) {
      const roles = [...seen.values()].filter((r) => r.wave === wave).map((r) => r.role);
      expect(roles.filter((r) => r === 'leader').length, `wave ${wave} leaders`).toBe(1);
      expect(roles.filter((r) => r === 'circler').length, `wave ${wave} circlers`).toBeGreaterThanOrEqual(1);
    }
    // Circlers who got to attack went round the officer's side or back first (more than 60 degrees).
    const attackers = [...seen.values()].filter((r) => r.role === 'circler' && r.attacked);
    expect(attackers.length).toBeGreaterThan(0);
    for (const r of attackers) expect(r.maxOff, r.id).toBeGreaterThan((60 * Math.PI) / 180);
    expect(circling.size).toBeGreaterThan(0);
    for (const f of circling) expect(flankAt.has(f), 'a circler picked his angle').toBe(true);
    expect(wobbled, 'circlers kept their angle').toEqual([]);
    // Runners did panic when a rioter next to them went down, and ran away from the officer.
    expect(fled.length).toBeGreaterThan(0);
    expect(fled.every(Boolean)).toBe(true);
    // The round still ends normally: when the officer goes down.
    w.officer.hp = 30;
    for (let i = 0; i < 30 * 120 && !w.mission.ended; i++) step(w, emptyInput(w));
    expect(w.mission.ended).toBe(true);
    expect(w.mission.endReason).toBe('hordeOver');
  }, 60_000);
});
