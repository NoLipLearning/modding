import { describe, expect, test } from 'vitest';
import { createWorld, findPath, matchingSites, pointAt } from '../src/index';
import { ALL_INCIDENTS, CATALOG } from './content';

// Every on-foot call, at every place it can run: the officer can walk to the suspect, and a
// suspect who runs has a way out to where he runs to (a chair in a doorway once walled a house off).
describe('every call can be walked', () => {
  for (const inc of ALL_INCIDENTS.filter((i) => i.roles.driver.onFoot && !i.roles.driver.startsDown)) {
    const level = CATALOG.levels[inc.level]!;
    const sites = level.sites?.length ? matchingSites(level, inc) : [undefined];
    for (const site of sites)
      test(`${inc.id}${site ? ` at ${site.id}` : ''}`, () => {
        const w = createWorld(level, inc, {
          seed: 1,
          driverMode: 'comply',
          ...(site ? { site: site.id } : {}),
        });
        expect(findPath(level, w.officer.pos, w.driver.pos), 'officer to suspect').not.toBeNull();
        const to = inc.roles.driver.fleeTo && pointAt(w, inc.roles.driver.fleeTo);
        if (to) expect(findPath(level, w.driver.pos, to), 'suspect to where he runs').not.toBeNull();
      });
  }
});
