import { expect, test } from 'vitest';
import { CATALOG, incidentById, levelById } from '../src/content';

test('every content file loads and every call has its level', () => {
  expect(CATALOG.incidents.length).toBeGreaterThan(0);
  for (const inc of CATALOG.incidents) expect(levelById(inc.level).id).toBe(inc.level);
});

test('unknown ids fall back safely', () => {
  expect(incidentById('no-such-call')).toBe(CATALOG.incidents[0]);
  expect(levelById(undefined).id).toBe('route9');
  expect(() => levelById('nope')).toThrow(/nope/);
});
