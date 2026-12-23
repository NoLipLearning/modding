import { describe, expect, test } from 'vitest';
import { CATALOG } from './content';
import { createWorld, emptyInput, step } from '../src/index';
import { DISTRICT_LINE_AT, districtLineFor } from '../src/districts';

// Places-and-calls plan, step P7: district flavour. Dispatch adds a word about the part of town.
const town = CATALOG.levels['neighborhood']!;

describe('districts', () => {
  test('every town site is in a district, and every district has lines', () => {
    const districts = town.districts ?? {};
    expect(Object.keys(districts).length).toBeGreaterThanOrEqual(4);
    for (const s of town.sites!) expect(districts[s.district ?? ''], s.id).toBeDefined();
    for (const [k, d] of Object.entries(districts)) {
      expect(d.radio.length, k).toBeGreaterThanOrEqual(3);
      expect(
        town.sites!.some((s) => s.district === k),
        k,
      ).toBe(true);
    }
  });

  test('a call says its district line once, the same for the same seed', () => {
    // (Without its conversation: colour gives way to people talking.)
    const inc = { ...CATALOG.incidents.find((i) => i.id === 'flamingo-violation')!, scenes: undefined };
    const lines = (seed: number) => {
      const w = createWorld(town, inc, { seed, driverMode: 'comply', site: 'park-lane' });
      // It is colour, so it waits for a quiet moment at the scene (up to RADIO_ASIDE_KEEP seconds).
      for (let i = 0; i < 30 * (DISTRICT_LINE_AT + 30); i++) step(w, emptyInput(w));
      const pool = town.districts![w.site!.district!]!.radio;
      return w.events
        .filter((e) => e.type === 'speak' || e.type === 'radio')
        .map((e) => (e as { text: string }).text)
        .filter((t) => pool.includes(t));
    };
    const a = lines(5);
    expect(a).toHaveLength(1);
    expect(lines(5)).toEqual(a);
    expect(a[0]).toBe(
      districtLineFor(
        town,
        town.sites!.find((s) => s.id === 'park-lane')!,
        5,
      ),
    );
  }, 60_000);

  test('different districts say different things', () => {
    const said = new Set(
      ['park-lane', 'church-lawn', 'harbor-pier', 'rail-crossing', 'gas-station'].map((id) =>
        districtLineFor(
          town,
          town.sites!.find((s) => s.id === id)!,
          1,
        ),
      ),
    );
    expect(said.size).toBe(5);
  });
});
