import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { HORDE, hordeCivilians } from '../src/horde';
import { contentFolder } from './content';

/** Plan 13, step 2: the hidden horde arena. */

const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));

export function hordeWorld(seed = 1): World {
  const base = catalog.incidents.find((i) => i.id === 'bar-fight')!;
  const incident = { ...base, civilians: hordeCivilians(base.civilians![0]!) };
  return createWorld(catalog.levels[incident.level]!, incident, { seed, driverMode: 'comply', horde: true });
}

/** A bot officer: turns to the nearest fighter and shoots (or punches with nothing drawn). */
function botInput(w: World) {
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
  if (!best) return input;
  const dx = best.pos.x - o.pos.x;
  const dz = best.pos.z - o.pos.z;
  return {
    ...input,
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(0.82 - 1.38, Math.hypot(dx, dz)),
    fire: w.tick % 6 === 0,
    reload: o.ammo === 0,
  };
}

describe('horde arena (plan 13)', () => {
  test('ten waves with a bot: finite, inside the arena, never more than 2 swinging at once', () => {
    const w = hordeWorld(2);
    w.officer.hp = 1e9;
    let maxSwing = 0;
    let maxDown = 0;
    const t0 = performance.now();
    let ticks = 0;
    for (let i = 0; i < 30 * 60 * 8 && w.horde!.wave < 11; i++) {
      step(w, botInput(w));
      ticks++;
      // The bot is a poor shot: every second, the nearest standing fighter also drops (keeps waves moving).
      if (i % 30 === 0) {
        const up = w.civilians.find((c) => c.fighter && c.state !== 'down' && c.state !== 'gone');
        if (up) up.state = 'down';
      }
      const swing = w.civilians.filter(
        (c) => c.fighter && c.fighter.weapon !== 'pistol' && c.fighter.windAt >= 0,
      ).length;
      maxSwing = Math.max(maxSwing, swing);
      maxDown = Math.max(maxDown, w.civilians.filter((c) => c.state === 'down').length);
      for (const c of w.civilians) {
        if (c.state === 'gone') continue;
        expect(Number.isFinite(c.pos.x) && Number.isFinite(c.pos.z)).toBe(true);
      }
      const h = w.horde!;
      expect(Math.hypot(w.officer.pos.x - h.center.x, w.officer.pos.z - h.center.z)).toBeLessThanOrEqual(
        HORDE.fence + 0.01,
      );
    }
    const ms = (performance.now() - t0) / ticks;
    console.log(
      `horde: wave ${w.horde!.wave}, ${w.horde!.downed} down, ${ms.toFixed(3)} ms per tick, most on floor ${maxDown}`,
    );
    expect(w.horde!.wave).toBeGreaterThanOrEqual(10);
    expect(maxSwing).toBeLessThanOrEqual(HORDE.meleeSlots);
    expect(maxDown).toBeLessThanOrEqual(HORDE.bodyCap + 1);
    expect(w.mission.ended).toBe(false);
  }, 120_000);

  test('the run ends only when the officer goes down', () => {
    const w = hordeWorld(3);
    for (let i = 0; i < 30 * 240 && !w.mission.ended; i++) step(w, emptyInput(w));
    expect(w.mission.ended).toBe(true);
    expect(w.mission.endReason).toBe('hordeOver');
    expect(w.events.some((e) => e.type === 'officerHit')).toBe(true);
  }, 60_000);
});

describe('horde v2 (plan 13 step 11)', () => {
  test('pick up a bottle, break it over someone; a chair lasts three hits', () => {
    const w = hordeWorld(2);
    const h = w.horde!;
    const o = w.officer;
    const bottle = h.props!.find((p) => p.kind === 'bottle')!;
    o.pos = { ...bottle.pos, z: bottle.pos.z + 0.5 };
    step(w, { ...emptyInput(w), weapon: 0, interact: true });
    expect(o.carry?.id).toBe(bottle.id);
    expect(w.events.some((e) => e.type === 'hordeProp' && e.phase === 'pick')).toBe(true);
    // A fighter right in front: swing.
    run(w, 4, { weapon: 0 });
    const c = w.civilians.find((x) => x.fighter && x.state !== 'down' && x.state !== 'gone');
    expect(c).toBeDefined();
    if (!c) return;
    c.pos = { x: o.pos.x - Math.sin(o.yaw) * 0.9, y: 0, z: o.pos.z - Math.cos(o.yaw) * 0.9 };
    step(w, { ...emptyInput(w), yaw: o.yaw, weapon: 0, fire: true });
    run(w, 0.6, { yaw: o.yaw, weapon: 0 });
    expect(w.events.some((e) => e.type === 'hordeProp' && e.phase === 'break')).toBe(true);
    expect(o.carry).toBeUndefined();
  });

  test('special waves: a tough guy on wave 3, a wedding party on 4, a shootout on 5', () => {
    const w = hordeWorld(3);
    const h = w.horde!;
    for (const wave of [3, 4, 5]) {
      h.wave = wave - 1;
      for (const c of w.civilians) if (c.fighter) c.state = 'down';
      h.toSpawn = 0;
      h.nextWaveAt = w.t;
      const from = w.events.length;
      run(w, 4, { weapon: 1 });
      const spawns = w.events.slice(from).filter((e) => e.type === 'hordeSpawn');
      expect(spawns.length).toBeGreaterThan(0);
      if (wave === 3) expect(spawns.some((e) => e.type === 'hordeSpawn' && e.special === 'tough')).toBe(true);
      if (wave === 4)
        expect(spawns.every((e) => e.type === 'hordeSpawn' && e.special !== undefined)).toBe(true);
      if (wave === 5)
        expect(spawns.every((e) => e.type === 'hordeSpawn' && e.weapon === 'pistol')).toBe(true);
    }
  });
});

function run(w: World, s: number, input: Record<string, unknown> = {}) {
  for (let i = 0; i < Math.round(s * 30); i++) step(w, { ...emptyInput(w), ...input });
}
