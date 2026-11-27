import { describe, expect, test } from 'vitest';
import level from '../../../content/levels/route9.json';
import incident from '../../../content/incidents/traffic-stop.json';
import { buildCatalog } from '../src/index';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('content catalog', () => {
  test('the shipped call and level link up', () => {
    const c = buildCatalog([level], [incident]);
    expect(Object.keys(c.levels)).toEqual(['route9']);
    expect(c.incidents.map((i) => i.id)).toEqual(['traffic-stop']);
  });

  test('missions are sorted by number', () => {
    const second = { ...clone(incident), id: 'later', mission: 2 };
    const first = { ...clone(incident), id: 'earlier', mission: 1 };
    expect(buildCatalog([level], [second, first]).incidents.map((i) => i.id)).toEqual(['earlier', 'later']);
  });

  test('broken links are content errors', () => {
    expect(() => buildCatalog([level], [{ ...clone(incident), level: 'nowhere' }])).toThrow(/nowhere/);
    expect(() => buildCatalog([level], [{ ...clone(incident), site: { kind: 'bank' } }])).toThrow(/bank/);
    expect(() => buildCatalog([level, level], [incident])).toThrow(/two levels/);
    expect(() => buildCatalog([level], [incident, { ...clone(incident), id: 'x' }])).toThrow(/mission 1/);
    expect(() => buildCatalog([level], [incident, clone(incident)])).toThrow(/two incidents/);
  });

  test('a level without sites hosts any call on its own points', () => {
    const bare = clone(level) as { sites?: unknown };
    delete bare.sites;
    expect(() => buildCatalog([bare], [{ ...clone(incident), site: { kind: 'anything' } }])).not.toThrow();
  });

  test('a level that places a missing building, or places itself, is refused', () => {
    const at = { x: 0, z: 0 };
    const host = { ...clone(level), id: 'host', place: [{ id: 'b', level: 'nowhere', at }] };
    expect(() => buildCatalog([level, host], [incident])).toThrow(/nowhere/);
    const loop = { ...clone(level), id: 'loop', place: [{ id: 'b', level: 'loop', at }] };
    expect(() => buildCatalog([level, loop], [incident])).toThrow(/deep/);
    const twice = {
      ...clone(level),
      id: 'twice',
      sites: [],
      place: [
        { id: 'b', level: 'route9', at },
        { id: 'b', level: 'route9', at },
      ],
    };
    expect(() => buildCatalog([level, twice], [incident])).toThrow(/two sites "b"/);
  });
});
