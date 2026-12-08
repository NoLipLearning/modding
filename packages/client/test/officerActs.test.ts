import { describe, expect, test } from 'vitest';
import { POSES } from '@ci/sim';
import { actOf, actPose } from '../src/render/officerActs';

/** Plan 13 step 13: a partner's body throws the same wind-up and hook the bodycam hands do. */
describe('officer acts', () => {
  test('a punch winds up, then hooks, then settles back', () => {
    const base = POSES.offLow;
    const wind = actOf({
      t: 1,
      type: 'punch',
      oi: 1,
      by: 'officer',
      hand: 'R',
      phase: 'windup',
      hit: false,
    })!;
    expect(wind.oi).toBe(1);
    const mid = actPose(base, wind.act, 1.3);
    expect(mid[3]).toBeCloseTo(POSES.hookWindR[3]!, 1); // shoulders twisted away
    const hook = actOf({ t: 1.6, type: 'punch', oi: 1, by: 'officer', hand: 'R', phase: 'land', hit: true })!;
    expect(actPose(base, hook.act, 1.75)[3]).toBeCloseTo(POSES.hookR[3]!, 1);
    expect(actPose(base, hook.act, 3)).toEqual(base);
  });

  test('a suspect punch and unrelated events do nothing', () => {
    expect(actOf({ t: 1, type: 'punch', by: 'driver', hand: 'L', phase: 'land', hit: true })).toBeNull();
    expect(actOf({ t: 1, type: 'jump' })?.act.kind).toBe('jump');
    expect(actOf({ t: 1, type: 'cuffed' })?.act.kind).toBe('reach');
  });
});
