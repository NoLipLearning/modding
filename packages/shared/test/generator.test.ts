import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  assembleSituation,
  buildCatalog,
  callKey,
  IncidentSchema,
  missingPoints,
  SituationSchema,
  withWalkOns,
  type Incident,
} from '../src/index';

const files = (name: string) => {
  const dir = new URL(`../../../content/${name}/`, import.meta.url);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as unknown);
};
const levels = files('levels');
const incidentFiles = files('incidents');
const catalog = buildCatalog(levels, incidentFiles);
const byId = (id: string) => catalog.incidents.find((i) => i.id === id)!;
const raw = (id: string) => IncidentSchema.parse(incidentFiles.find((f) => (f as { id?: string }).id === id));

describe('call generator', () => {
  test('a situation keeps its base call’s working parts and swaps the premise', () => {
    const bar = raw('bar-fight');
    const drunk = byId('drunk-disorderly');
    expect(drunk.from).toBe('bar-fight');
    expect(callKey(drunk)).toBe('bar-fight');
    expect(drunk.site).toEqual(bar.site);
    expect(drunk.beats).toEqual(bar.beats);
    // Merged key by key: the label changes, the place he runs to doesn't; null removes the fight.
    expect(drunk.roles.driver.label).toBe('The Regular');
    expect(drunk.roles.driver.fleeTo).toBe(bar.roles.driver.fleeTo);
    expect(drunk.roles.driver.brawlWith).toBeUndefined();
    // The premise's words replace the base's whole.
    expect(drunk.lines?.agit).not.toEqual(bar.lines?.agit);
    expect(drunk.story?.facts.map((f) => f.id)).not.toContain('bottle');
  });

  test('civilians, objectives and triggers change by id', () => {
    const base = raw('domestic-3b');
    const s = SituationSchema.parse({
      id: 'x',
      base: 'domestic-3b',
      mission: 999,
      civilians: {
        kara: { name: 'Guest' },
        mom: null,
        extra: {
          name: 'New',
          start: 'hallExit',
          exit: 'hallExit',
          odds: { calm: 1 },
          asHappened: 'calm',
          say: ['Hi.'],
        },
      },
      objectives: { custody: { optional: true }, clear: null },
    });
    const out = IncidentSchema.parse(assembleSituation(base, s));
    expect(out.civilians!.map((c) => c.id)).toEqual(['kara', 'neighbor', 'extra']);
    expect(out.civilians![0]!.name).toBe('Guest');
    expect(out.civilians![0]!.start).toBe(base.civilians![0]!.start);
    expect(out.objectives!.find((o) => o.id === 'custody')!.optional).toBe(true);
    expect(out.objectives!.find((o) => o.id === 'custody')!.done).toEqual(
      base.objectives!.find((o) => o.id === 'custody')!.done,
    );
    expect(out.objectives!.some((o) => o.id === 'clear')).toBe(false);
    expect(out.mission).toBe(999);
    expect(out.case).toBeUndefined();
  });

  test('odds are replaced whole, so they still add up to 1', () => {
    const base = raw('bar-fight');
    const s = SituationSchema.parse({
      id: 'x',
      base: 'bar-fight',
      mission: 999,
      civilians: { patron: { odds: { calm: 1 } } },
    });
    const out = IncidentSchema.parse(assembleSituation(base, s));
    expect(out.civilians!.find((c) => c.id === 'patron')!.odds).toEqual({ calm: 1 });
  });

  test('a situation whose base doesn’t exist, or that removes what isn’t there, is refused', () => {
    expect(() => buildCatalog(levels, [...incidentFiles, { id: 'x', base: 'nope', mission: 998 }])).toThrow(
      /builds on "nope"/,
    );
    expect(() =>
      assembleSituation(
        raw('bar-fight'),
        SituationSchema.parse({ id: 'x', base: 'bar-fight', mission: 1, civilians: { ghost: null } }),
      ),
    ).toThrow(/no "ghost"/);
  });

  test('a call that names points its places don’t have is refused', () => {
    const level = catalog.levels.neighborhood!;
    const bad: Incident = { ...raw('shoplifter'), site: { kind: 'prowler' } };
    expect(missingPoints(level, bad)).toEqual(expect.arrayContaining(['lookoutStart', 'shopperStart']));
    expect(missingPoints(level, byId('alley-prowler'))).toEqual([]);
  });

  test('there are at least 16 kinds of call, each with three ways to end and two twists', () => {
    const calls = catalog.incidents.filter((i) => !i.tutorial && !i.case);
    expect(calls.length).toBeGreaterThanOrEqual(16);
    // A medical call (built on the welfare check) ends by how fast help comes, not by what the suspect does.
    for (const c of catalog.incidents.filter((i) => i.from && i.from !== 'welfare-check')) {
      expect(Object.values(c.intents).filter((p) => p > 0).length, c.id).toBe(3);
      expect(c.twists?.length ?? 0, c.id).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('walk-ons', () => {
  test('come in where the call’s own bystanders leave, after them', () => {
    const shop = byId('shoplifter');
    const own = raw('shoplifter').civilians!;
    expect(shop.civilians!.slice(0, own.length)).toEqual(own);
    const walk = shop.civilians!.slice(own.length);
    expect(walk.length).toBeGreaterThanOrEqual(5);
    for (const w of walk) {
      expect(w.start).toBe(own[0]!.exit);
      expect(w.chance).toBeGreaterThan(0);
      expect(w.gag).toBeTruthy();
    }
  });

  test('stay off calls with nobody else there, the tutorial and calls that opt out', () => {
    const pool = [
      { id: 'w', name: 'W', odds: { calm: 1 }, asHappened: 'calm' as const, chance: 0.5, gag: 'g' },
    ];
    expect(byId('traffic-stop').civilians ?? []).toHaveLength(0);
    expect(byId('ride-along').civilians ?? []).toHaveLength(0);
    const bar = raw('bar-fight');
    expect(withWalkOns({ ...bar, walkOns: false }, pool)).toEqual({ ...bar, walkOns: false });
    expect(withWalkOns(bar, pool).civilians!.at(-1)!.id).toBe('w');
  });
});
