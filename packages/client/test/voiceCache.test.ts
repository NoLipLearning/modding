import { expect, test } from 'vitest';
import { VoiceCache, voiceKey, warmList } from '../src/audio/voiceCache';
import { person } from '../src/audio/identity';
const buf = (length: number) => ({ length, numberOfChannels: 1 }) as AudioBuffer;
test('50,000 decoded entries stay inside the byte budget', () => {
  const c = new VoiceCache(1024);
  for (let i = 0; i < 50000; i++) c.set(String(i), buf(64));
  expect(c.size).toBe(4);
  expect(c.bytes).toBe(1024);
  c.get('49996');
  c.set('new', buf(64));
  expect(c.has('49997')).toBe(false);
  expect(c.has('49996')).toBe(true);
  c.set('oversized', buf(5000));
  expect(c.has('oversized')).toBe(false);
  expect(warmList(Array.from({ length: 50000 }, (_, i) => 'officer/' + i))).toHaveLength(12);
});
test('the same words can have distinct actors, with legacy fallback', () => {
  const index = { 'cast/Len-Pike/driver/shared': 'file' };
  expect(voiceKey(index, 'driver/shared', person('birch-produce'))).toBe('cast/Len-Pike/driver/shared');
  expect(voiceKey(index, 'driver/shared', person('spin-cycle'))).toBe('driver/shared');
  expect(person('spin-cycle', 'clerk')).toBe('June');
  expect(person('birch-produce', 'pizza')).toBe('Cal');
  expect(person('spin-cycle', 'pizza')).toBe('Inez');
});
