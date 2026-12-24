import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createOrder, FILMS } from '../src/ui/backdrop';

describe('the scenes behind the menu', () => {
  it('opens with the raccoons, then plays every scene before any comes round again, never twice running', () => {
    let n = 7;
    const random = () => (n = (n * 48271) % 2147483647) / 2147483647;
    const next = createOrder(FILMS, random);
    const seen = Array.from({ length: 400 }, () => next().file);
    expect(seen[0]).toBe('raccoons');
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
    const all = FILMS.map((f) => f.file).sort();
    for (let i = 0; i + all.length <= seen.length; i += all.length)
      expect(seen.slice(i, i + all.length).sort()).toEqual(all);
  });
  it('has a film on disk for each', () => {
    for (const f of FILMS)
      expect(existsSync(new URL(`../public/menu/${f.file}.webm`, import.meta.url)), f.file).toBe(true);
  });
});
