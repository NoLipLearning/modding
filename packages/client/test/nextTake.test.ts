import { expect, test, vi } from 'vitest';

/** An order gets angrier each time it is repeated: every repeat is another recording. */
vi.mock('../src/audio/sfx', async (real) => ({
  ...(await real<typeof import('../src/audio/sfx')>()),
  audioGraph: () => ({ ctx: { decodeAudioData: () => Promise.resolve({ duration: 1, length: 1 }) } }),
}));
vi.stubGlobal('document', { baseURI: 'http://game/' });
const { lineKey, takeKey } = await import('@ci/shared');
const { loadIndex, playClip } = await import('../src/audio/clips');

test('saying an order fetches its next, angrier recording, so the repeat is never a murmur', async () => {
  const text = 'Get on your knees! Now!';
  const at = (n: number) => `${takeKey(lineKey(text), n)}.m4a`;
  const fill = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`civilian/line-${i}`, 'x.m4a']));
  const takes = Object.fromEntries([1, 2, 3].map((n) => [`officer/${takeKey(lineKey(text), n)}`, at(n)]));
  const clips = { ...fill, ...takes };
  const asked: string[] = [];
  vi.stubGlobal('fetch', (url: string) => {
    asked.push(String(url));
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ clips }),
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
    });
  });
  await loadIndex(0);
  asked.length = 0;
  playClip(text, 'officer', 1, undefined, 1, undefined, 0, undefined, undefined, { take: 2 });
  expect(asked.some((u) => u.endsWith(at(3)))).toBe(true);
});

test('the orders an officer repeats (the ones with more recordings) are loaded before anything else', async () => {
  const { startupIds } = await import('../src/audio/workingSet');
  const other = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`civilian/line-${i}`, 'x']));
  const ids = startupIds({
    ...other,
    'officer/hands-1': 'x',
    'officer/hands-1-t2': 'x',
    'officer/hi-2': 'x',
  });
  expect(ids[0]).toBe('officer/hands-1');
  expect(ids).toHaveLength(24);
  expect(ids).not.toContain('officer/hands-1-t2');
});
