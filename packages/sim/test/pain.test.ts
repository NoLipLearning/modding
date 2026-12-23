import { describe, expect, it } from 'vitest';
import { IncidentSchema } from '@ci/shared';
import { painOf, SPRAY_LINES } from '../src/driver/yelps';
import { makeWorld, incident, level } from './helpers';
import { createWorld } from '../src/index';
import { giveUp } from '../src/driver/struggle';
import shoplifterJson from '../../../content/incidents/shoplifter.json';
import realJson from '../../../content/real/eighty-dollar-ticket.json';

/** Dec 22: what each person yells when force is used is written for them, in their own voice. */
describe('pain lines written for a call', () => {
  const pain = { driver: { givesUp: ['Mine.'], sprayed: ['My own eyes.'] }, extra1: { hit: ['His.'] } };
  const world = () =>
    createWorld(level, IncidentSchema.parse({ ...incident, pain }), { seed: 1, driverMode: 'comply' });

  it('the suspect gives up in his own words', () => {
    const w = world();
    giveUp(w);
    expect(w.events.filter((e) => e.type === 'speak').map((e) => e.type === 'speak' && e.text)).toContain(
      'Mine.',
    );
  });

  it('each person has their own, and whatever is left out uses the shared ones', () => {
    const w = world();
    expect(painOf(w, 'sprayed', SPRAY_LINES)).toEqual(['My own eyes.']);
    expect(painOf(w, 'hit', ['shared'])).toEqual(['shared']);
    expect(painOf(w, 'hit', ['shared'], 'extra1')).toEqual(['His.']);
    expect(
      painOf(
        createWorld(level, { ...incident, pain: undefined }, { seed: 1, driverMode: 'comply' }),
        'sprayed',
        SPRAY_LINES,
      ),
    ).toBe(SPRAY_LINES);
  });

  it('is only for people who are on the call', () => {
    for (const json of [shoplifterJson, realJson]) {
      const inc = IncidentSchema.parse(json);
      const people = ['driver', 'extra1', ...(inc.civilians ?? []).map((c) => c.id)];
      for (const id of Object.keys(inc.pain!)) expect(people).toContain(id);
    }
  });
});
