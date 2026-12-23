import { existsSync, readFileSync } from 'node:fs';
import { suspectSlot, voiceCast } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import { voicePick, voiceRate } from '../src/audio/voicePick';
import { DOWN, UP, WOMAN_PITCH, WOMAN_SOUND } from '../src/audio/voiceTone';

// The voice cast sheet (public/cast.html) is a plain page, so it carries its own copy of the game's
// pitch rules. These checks keep that copy the same as the game's, so what Eric hears there is what
// the game plays.
const page = readFileSync(new URL('../public/cast.html', import.meta.url), 'utf8');
const script = page.slice(page.indexOf("'use strict';"), page.indexOf('// ---------- notes'));
const copy = new Function(
  `${script}; return { voicePick, voiceRate, UP, DOWN, WOMAN_PITCH, WOMAN_SOUND };`,
)() as {
  voicePick: typeof voicePick;
  voiceRate: typeof voiceRate;
  UP: number;
  DOWN: number;
  WOMAN_PITCH: number;
  WOMAN_SOUND: Record<string, string>;
};

describe('voice cast sheet', () => {
  test('picks the same take and pitch for each person as the game', () => {
    for (const slot of [
      'bar-fight/driver',
      'traffic-stop/driver',
      'domestic-3b/kara',
      'walkon/podcaster',
      'x',
    ]) {
      expect(copy.voicePick(slot)).toBe(voicePick(slot));
      expect(copy.voiceRate(voicePick(slot))).toBe(voiceRate(voicePick(slot)));
    }
    expect([copy.UP, copy.DOWN, copy.WOMAN_PITCH]).toEqual([UP, DOWN, WOMAN_PITCH]);
    expect(copy.WOMAN_SOUND).toEqual(WOMAN_SOUND);
  });

  test('every character with a body has a picture', () => {
    const cast = JSON.parse(readFileSync(new URL('../public/cast/cast.json', import.meta.url), 'utf8')) as {
      characters: { id: string; group: string; slot?: string }[];
    };
    // Voices with nobody to see: the radio, the narrator and whoever is on the other end of a phone.
    const icons = new Set(['dispatch', 'narrator', 'unit14']);
    const missing = cast.characters
      .filter((c) => c.group !== 'shared' && !icons.has(c.id) && !c.slot?.includes('/phone:'))
      .filter((c) => !existsSync(new URL(`../public/cast/img/${c.id}.webp`, import.meta.url)))
      .map((c) => c.id);
    expect(missing).toEqual([]);
  });

  test('a second suspect speaks with his own voice, not the next one along', () => {
    // The calls, the sheet and the recordings number them from 1 ("extra1" is the first after the main suspect).
    const { characters } = JSON.parse(
      readFileSync(new URL('../public/cast/cast.json', import.meta.url), 'utf8'),
    ) as { characters: { id: string; slot?: string }[] };
    const extras = characters.flatMap((c) => {
      const m = /^(.+)\/extra(\d)$/.exec(c.slot ?? '');
      return m ? [{ id: c.id, call: m[1]!, si: Number(m[2]) }] : [];
    });
    expect(extras.length).toBeGreaterThan(5);
    for (const { id, call, si } of extras) {
      expect(suspectSlot(call, si)).toBe(`${call}/extra${si}`);
      expect([undefined, id]).toContain(voiceCast.slots[suspectSlot(call, si)]);
    }
  });
});
