import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCREENS } from '../src/ui/menu';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const all = (re: RegExp) => [...new Set([...html.matchAll(re)].map((m) => m[1]!))];

describe('menu screens', () => {
  it('every button that opens a screen has one to open (Credits & legal showed an empty page)', () => {
    const known: readonly string[] = SCREENS;
    expect(all(/data-go="([^"]+)"/g).filter((s) => !known.includes(s))).toEqual([]);
    expect(all(/<section[^>]*data-screen="([^"]+)"/g).sort()).toEqual([...known].sort());
  });
  it('the controls list names the key that really does each job', () => {
    const row = (act: string) => new RegExp(`data-act="${act}">[^<]*</kbd>([^<]*)`).exec(html)![1];
    expect(row('use')).not.toMatch(/aid/i);
    expect(row('bandage')).toMatch(/aid/i);
  });
});
