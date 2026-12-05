import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { CREDITS } from '../src/credits';

describe('credits (D9)', () => {
  test('every source in docs/asset-licenses.md is on the credits screen', () => {
    const doc = readFileSync(new URL('../../../docs/asset-licenses.md', import.meta.url), 'utf8');
    const urls = [...doc.matchAll(/https?:\/\/[^\s|)]+/g)]
      .map((m) => m[0].replace(/[,.]$/, ''))
      // Licence texts are links about a licence, not sources.
      .filter((u) => !/creativecommons\.org|openfontlicense\.org/.test(u));
    const listed = new Set(CREDITS.map((c) => c.url));
    const missing = [...new Set(urls)].filter((u) => !listed.has(u));
    expect(missing).toEqual([]);
  });
});
