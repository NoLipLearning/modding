import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { REAL_SOURCES, UNLISTED } from '../src/ui/realSources';

const dir = new URL('../../../content/real/', import.meta.url);
const files = readdirSync(dir).map((f) => readFileSync(new URL(f, dir), 'utf8'));

describe('the videos behind the Real Calls', () => {
  it('has one for every call that is not made up', () => {
    for (const text of files) {
      const c = JSON.parse(text) as { id: string; real: { practice?: true } };
      expect(!!REAL_SOURCES[c.id], c.id).toBe(!c.real.practice && !UNLISTED.includes(c.id));
    }
  });
  it('is nowhere in the calls themselves, which players read', () => {
    for (const text of files) expect(text).not.toMatch(/https?:|youtu/i);
  });
});
