import { describe, expect, test } from 'vitest';
import { clampVolume, iceConfig, micLevel, STUN, teammateMix, voiceTrouble } from '../src/net/voiceMix';

describe('voice polish (plan O7)', () => {
  test('without a relay address nothing changes: STUN only', () => {
    expect(iceConfig({})).toEqual({ iceServers: [{ urls: STUN }] });
    expect(iceConfig({ url: '  ', user: 'u', pass: 'p' })).toEqual({ iceServers: [{ urls: STUN }] });
  });

  test('a relay address adds a TURN server with its login', () => {
    const c = iceConfig({ url: 'turn:relay.example:3478, turns:relay.example:443', user: 'u', pass: 'p' });
    expect(c.iceServers).toEqual([
      { urls: STUN },
      { urls: ['turn:relay.example:3478', 'turns:relay.example:443'], username: 'u', credential: 'p' },
    ]);
  });

  test('your volume for a teammate scales their voice and radio, within 0 to 200%', () => {
    const base = teammateMix({ dist: 1, radio: true, muted: false, alive: true });
    const loud = teammateMix({ dist: 1, radio: true, muted: false, alive: true, volume: 2 });
    const off = teammateMix({ dist: 1, radio: true, muted: false, alive: true, volume: 0 });
    expect(loud.prox).toBeCloseTo(base.prox * 2);
    expect(loud.radio).toBe(2);
    expect(off.prox + off.radio).toBe(0);
    expect(clampVolume(5)).toBe(2);
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume(Number.NaN)).toBe(1);
  });

  test('the mic meter reads silence as 0 and talking as a clear level', () => {
    expect(micLevel(new Uint8Array(512).fill(128))).toBe(0);
    const wave = Uint8Array.from({ length: 512 }, (_v, i) => 128 + Math.round(30 * Math.sin(i / 5)));
    expect(micLevel(wave)).toBeGreaterThan(0.5);
    expect(micLevel([])).toBe(0);
  });

  test('voice trouble is said in words instead of silence', () => {
    expect(voiceTrouble('on', [{ name: 'Dana', state: 'connected' }])).toBe('');
    expect(voiceTrouble('denied', [])).toMatch(/blocked/);
    expect(voiceTrouble('unsupported', [])).toMatch(/can’t use a microphone/);
    const t = voiceTrouble('on', [
      { name: 'Dana', state: 'failed' },
      { name: 'Sam', state: 'connected' },
      { name: 'Lee', state: 'failed' },
    ]);
    expect(t).toMatch(/Dana, Lee/);
    expect(t).not.toMatch(/Sam/);
  });
});

describe('lobby pings (plan O8)', () => {
  test('a ping reads as a number and a feel', async () => {
    const { pingWord } = await import('../src/ui/voiceUi');
    expect(pingWord(undefined)).toEqual({ text: '', grade: '' });
    expect(pingWord(42.4)).toEqual({ text: '42 ms', grade: 'good' });
    expect(pingWord(150)).toEqual({ text: '150 ms', grade: 'ok' });
    expect(pingWord(260)).toEqual({ text: '260 ms (laggy)', grade: 'bad' });
  });
});
