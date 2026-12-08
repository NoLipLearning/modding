import { describe, expect, it } from 'vitest';
import { asString, bearingOf, clearLedger, ledger, record, summary } from '../src/audio/ledger';

describe('sound ledger', () => {
  it('says which side a sound is on', () => {
    const ear = { x: 0, y: 1.6, z: 0 };
    const ahead = { x: 0, y: 0, z: -1 };
    expect(bearingOf({ x: 0, y: 0, z: -5 }, ear, ahead).side).toBe('ahead');
    expect(bearingOf({ x: 5, y: 0, z: 0 }, ear, ahead)).toMatchObject({ side: 'right', bearing: 90 });
    expect(bearingOf({ x: -5, y: 0, z: 0 }, ear, ahead)).toMatchObject({ side: 'left', bearing: 270 });
    expect(bearingOf({ x: 0, y: 0, z: 5 }, ear, ahead).side).toBe('behind');
  });

  it('counts real clips against fallbacks per speaker and keeps the old strings', () => {
    clearLedger();
    record({ kind: 'clip', speaker: 'officer', text: 'Hands!', key: 'hands' });
    record({ kind: 'mumble', speaker: 'officer', text: 'Unvoiced line' });
    record({ kind: 'event', speaker: 'shot' });
    const s = summary(-Infinity);
    expect(s.speakers.officer).toEqual({ real: 1, fallback: 1 });
    expect(s.fallbacks).toEqual([{ speaker: 'officer', text: 'Unvoiced line', kind: 'mumble' }]);
    expect(ledger().map(asString)).toEqual(['clip:officer/hands', 'mumble:officer', 'shot']);
  });

  it('keeps only the last 2000 entries', () => {
    clearLedger();
    for (let i = 0; i < 2100; i++) record({ kind: 'event', speaker: `s${i}` });
    expect(ledger()).toHaveLength(2000);
    expect(ledger()[0]!.speaker).toBe('s100');
  });
});
