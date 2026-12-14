import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { hordeCivilians } from '../src/horde';
import { damageCivilian } from '../src/civilians/ai';
import { POSES } from '../src/skeleton';
import { buildCatalog } from '@ci/shared';
import { contentFolder } from './content';

const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));

function horde(seed = 3): World {
  const base = catalog.incidents.find((i) => i.id === 'bar-fight')!;
  const incident = { ...base, civilians: hordeCivilians(base.civilians![0]!) };
  return createWorld(catalog.levels[incident.level]!, incident, { seed, driverMode: 'comply', horde: true });
}

/** How far a pose is from another, summed over every joint angle. */
const gap = (a: readonly number[], b: readonly number[]) =>
  a.reduce((s, v, i) => s + Math.abs(v - (b[i] ?? 0)), 0);

describe('horde fighters fall when shot (playtest Dec 13)', () => {
  test('a fighter hit once goes to the ground pose and stays there', () => {
    const w = horde();
    w.officer.hp = 1e9;
    for (let i = 0; i < 30 * 12 && !w.civilians.some((c) => c.fighter && c.state !== 'gone'); i++)
      step(w, emptyInput(w));
    const c = w.civilians.find((x) => x.fighter && x.state !== 'gone')!;
    expect(c).toBeTruthy();
    for (let i = 0; i < 20; i++) step(w, emptyInput(w));
    const standing = gap(c.pose, POSES.down);
    damageCivilian(w, c, 'torso', 40, 'officer', 'pistol');
    expect(c.state).toBe('down');
    for (let i = 0; i < 60; i++) step(w, emptyInput(w));
    // Two seconds later he is lying down, not frozen on his feet.
    expect(gap(c.pose, POSES.down)).toBeLessThan(standing * 0.25);
    expect(gap(c.pose, POSES.down)).toBeLessThan(1.5);
  });
});
