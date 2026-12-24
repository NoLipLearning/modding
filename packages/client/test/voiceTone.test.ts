import { describe, expect, it, test } from 'vitest';
import { actorFor } from '@ci/shared';
import {
  castTone,
  DOWN,
  effort,
  loudness,
  micGain,
  SCREAM,
  SHOUT,
  TALK,
  UP,
  setSlotSex,
  tellSexes,
  toneFor,
  womanPick,
} from '../src/audio/voiceTone';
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
    expect(womanPick(voicePick('call/extra1'))).toBe(true);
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

describe('how loud a line is', () => {
  test.each([
    ["Yeah, we're good. We were just going to bed.", TALK],
    ['Aah! My leg! My leg!', SCREAM],
    ['Ow! Ow! Ow! Ow!', SCREAM],
    ['Okay! Have a good one!', TALK],
    ["Man, it's cold out today!", TALK],
    ["Okay! I'm awake!", SHOUT],
    ["He doesn't say good morning! He just takes it!", SHOUT],
    ['Go to bed, Diane!', SHOUT],
    ["Get off me! I'm not even doing anything to anybody here!", SHOUT],
    ['Did he eat it, though? Is that, did he eat the whole thing? Hey!', TALK],
    ['GET ON THE GROUND', SCREAM],
  ])('%s', (text, want) => expect(effort(text)).toBe(want));

  it('is the same for whoever says it, and a radio or a narrator never shouts', () => {
    for (const who of ['officer', 'driver', 'civilian', 'medic', 'narrator', 'dispatch'])
      expect(loudness('Evening. How are you?', who)).toBe(TALK);
    expect(loudness('Officer down!', 'dispatch')).toBe(TALK);
    expect(loudness('Officer down!', 'officer')).toBe(SHOUT);
  });

  it("evens out the player's own microphone, pauses and all", () => {
    const say = (k: number) =>
      Float32Array.from({ length: 16000 }, (_, i) => (i < 8000 ? k * Math.sin(i / 5) : 0));
    expect(0.02 * micGain(say(0.02), 16000)).toBeCloseTo(0.4 * micGain(say(0.4), 16000), 3);
    expect(micGain(new Float32Array(16000), 16000)).toBe(1);
    expect(micGain(say(0.0001), 16000)).toBe(12);
  });

  it('comes out of the speakers that way: the last limiter does not flatten a shout into talk', () => {
    // What leaves the game for a voice going in at this level (dB), measured in Chrome through sfx.ts's
    // own chain: tanh at 2.2, then a compressor from -18 at 8 to 1.
    const chain = [[-30, -21.8], [-26.7, -19], [-23.7, -16.6], [-20.7, -14.4], [-17.7, -12.3], [-14.7, -10.3], [-11.7, -8.7], [-8.7, -7.3], [-5.7, -6], [-2.7, -4.9]] as const; // prettier-ignore
    const out = (gain: number) => {
      const db = -15.7 + 20 * Math.log10(gain);
      const i = chain.findIndex(([x]) => x > db);
      const [[x0, y0], [x1, y1]] = [chain[i - 1]!, chain[i]!];
      return y0 + ((y1 - y0) * (db - x0)) / (x1 - x0);
    };
    expect(out(SHOUT) - out(TALK)).toBeGreaterThan(4.5);
    expect(out(SCREAM) - out(TALK)).toBeGreaterThan(6);
    // As it was until Dec 23: talk at 1, a shout at 1.3 and 1.35 again.
    expect(out(1.3 * 1.35) - out(1)).toBeLessThan(3.3);
  });
});
