import { describe, expect, test } from 'vitest';
import { computeReview, toRecording } from '@ci/sim';
import { incident, makeWorld, run } from '../../sim/test/helpers';
import { buildPlan } from '../src/index';

/** Plan 13 step 13: the incident video speaks about the new moments. */
describe('plan 13 narration', () => {
  test('a wildcard, a punch, a lost grab and a bystander all get their lines', () => {
    const w = makeWorld({ seed: 3 });
    run(w, 4);
    const t = w.t;
    w.events.push(
      { t: t - 3, type: 'punch', by: 'officer', hand: 'R', phase: 'land', hit: true, target: 'driver' },
      { t: t - 2.5, type: 'wildcard', id: 'playsDead', phase: 'fire' },
      { t: t - 2, type: 'grab', phase: 'lose' },
      { t: t - 1.5, type: 'intervene', id: 'c1', weapon: 'fist', phase: 'rush' },
    );
    const rec = toRecording(w);
    const plan = buildPlan(rec, computeReview(rec), incident.intro);
    const said = [...plan.freezes.map((f) => f.text), ...plan.voiceovers.map((v) => v.text)].join(' | ');
    expect(said).toMatch(/punch|strike|winds up|connects/i);
    expect(said).toMatch(/gets back up/);
    expect(said).toMatch(/grabs the officer's weapon/);
    expect(said).toMatch(/bystander/i);
  });
});
