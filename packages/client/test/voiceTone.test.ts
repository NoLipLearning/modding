import { describe, expect, it } from 'vitest';
import { actorFor } from '@ci/shared';
import { castTone, DOWN, UP, setSlotSex, tellSexes, toneFor, womanPick } from '../src/audio/voiceTone';
import { voicePick } from '../src/audio/voicePick';

describe('men and women in the voices', () => {
  it("plays a man's take higher for a woman and a woman's take lower for a man", () => {
    setSlotSex('x/driver', 'f');
    setSlotSex('x/civ', 'm');
    expect(toneFor('x/driver', 'driver')).toBe(UP);
    expect(toneFor('x/civ', 'civilian')).toBe(DOWN);
    expect(toneFor('x/civ', 'driver')).toBe(1);
    expect(toneFor(undefined, 'driver')).toBe(1);
  });
  it('knows whose grunt is a woman’s from the call’s looks', () => {
    tellSexes(
      { id: 'call', civilians: [{ id: 'mom' }, { id: 'son' }] },
      { driver: { sex: 'm' }, civilians: [{ sex: 'f' }, { sex: 'm' }], extras: [{ sex: 'f' }] },
    );
    expect(womanPick(voicePick('call/driver'))).toBe(false);
    expect(womanPick(voicePick('call/extra0'))).toBe(true);
    expect(toneFor('call/mom', 'civilian')).toBe(1);
    expect(toneFor('call/son', 'civilian')).toBe(DOWN);
    expect(toneFor('dale', 'civilian')).toBe(DOWN); // the partner is a man
  });
  it('gives a walk-on their own voice on every call, as recorded when it fits their body', () => {
    const cast = {
      slots: { 'walkon/detector': 'w-detector' },
      seconds: {},
      sexes: { 'w-detector': 'm' as const },
    };
    expect(actorFor('bar-fight/detector', cast)).toBe('w-detector');
    expect(actorFor('bar-fight/bartender', cast)).toBeUndefined();
    setSlotSex('bar-fight/detector', 'm');
    expect(castTone('bar-fight/detector', cast)).toBe(1);
  });
});
