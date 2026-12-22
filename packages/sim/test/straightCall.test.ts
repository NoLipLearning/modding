import { describe, expect, it } from 'vitest';
import crisis from '../../../content/incidents/person-in-crisis.json';

/** The person-in-crisis call is played straight: no walk-on gags, and he never dares the officer to shoot. */
describe('the person-in-crisis call', () => {
  const said = JSON.stringify(crisis).toLowerCase();

  it('has no passers-by doing bits', () => {
    expect(crisis.walkOns).toBe(false);
  });

  it('has none of the old jokes about his state or the hotline', () => {
    for (const joke of [
      'go ahead. do it',
      'hotline',
      'pigeon',
      'feelings form',
      'pointy pen',
      'bench had a policy',
    ])
      expect(said).not.toContain(joke);
  });
});
