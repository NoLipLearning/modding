import { describe, expect, test } from 'vitest';
import { RADIO_ADS, RADIO_BLOCK_S, RADIO_SONG_S, radioAt } from '../src/carRadio';
import { fromWire, toWire } from '../src/net';

describe('the car radio (plan S6)', () => {
  test('what plays follows the shift clock and seed alone: songs, then an ad, every block', () => {
    expect(radioAt(4, 10)).toEqual(radioAt(4, 10));
    expect(radioAt(4, 10).kind).toBe('song');
    expect(radioAt(4, RADIO_SONG_S + 1).kind).toBe('ad');
    const kinds = new Set<string>();
    const ads = new Set<number>();
    for (let b = 0; b < 40; b++) {
      const song = radioAt(9, b * RADIO_BLOCK_S + 5);
      if (song.kind === 'song') kinds.add(song.song);
      const ad = radioAt(9, b * RADIO_BLOCK_S + RADIO_SONG_S + 1);
      if (ad.kind === 'ad') ads.add(ad.ad);
    }
    expect(kinds.size).toBe(2);
    expect(ads.size).toBe(RADIO_ADS.length);
  });

  test('a song is joined part-way through when the radio goes on mid-block', () => {
    const r = radioAt(1, 3 * RADIO_BLOCK_S + 12.5);
    expect(r).toMatchObject({ kind: 'song', block: 3, at: 12.5 });
  });

  test('the radio switch goes over the wire for co-op', () => {
    const w = toWire({
      move: { x: 0, z: 0 },
      yaw: 0,
      pitch: 0,
      sprint: false,
      crouchToggle: false,
      aim: false,
      fire: false,
      reload: false,
      flashlightToggle: false,
      interact: false,
      aid: false,
      clear: false,
      carRadio: true,
    });
    expect(fromWire(w).carRadio).toBe(true);
  });
});
