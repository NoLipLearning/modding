import { afterEach, expect, test, vi } from 'vitest';
import { clipIndexSize, loadIndex, resetClipIndex } from '../src/audio/clips';

/**
 * ChatGPT's bug list (Dec 19): one failed download of voice/index.json left every line on the
 * stand-in voice until the page was refreshed. Now the list is fetched again with growing waits.
 */
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetClipIndex();
});

test('a failed clip list download is tried again and the clips come back', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { baseURI: 'http://localhost/' });
  let calls = 0;
  const get = (() => {
    calls++;
    if (calls === 1) return Promise.reject(new Error('network down'));
    if (calls === 2) return Promise.resolve({ ok: false } as Response);
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ clips: { 'officer/hi': 'ai/officer/hi.m4a' } }),
    } as Response);
  }) as typeof fetch;
  await loadIndex(0, get);
  expect(clipIndexSize()).toBeNull();
  await vi.advanceTimersByTimeAsync(2000);
  expect(calls).toBe(2);
  expect(clipIndexSize()).toBeNull();
  await vi.advanceTimersByTimeAsync(4000);
  expect(calls).toBe(3);
  expect(clipIndexSize()).toBe(1);
});

test('after the last try it gives up quietly (lines use the stand-in voice)', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { baseURI: 'http://localhost/' });
  let calls = 0;
  const get = (() => {
    calls++;
    return Promise.reject(new Error('down'));
  }) as typeof fetch;
  await loadIndex(0, get);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(calls).toBe(5);
  expect(clipIndexSize()).toBe(0);
});
