import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { buildCatalog, checkCallFiles, isCommunity } from '../src/index';

const dir = new URL('../../../content/', import.meta.url);
const read = (p: string) => JSON.parse(readFileSync(new URL(p, dir), 'utf8')) as unknown;
const levels = readdirSync(new URL('levels/', dir)).map((f) => read(`levels/${f}`));
const cat = buildCatalog(levels, [read('incidents/shoplifter.json')]);
const sample = readFileSync(new URL('../../../docs/calls/sample-call.json', import.meta.url), 'utf8');

describe('community calls (D6)', () => {
  test('the sample call is playable, under an id of its own', () => {
    const c = checkCallFiles([{ file: 'sample-call.json', text: sample }], cat)[0]!;
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.incident.id).toBe('community:coupon-dispute');
    expect(isCommunity(c.incident.id)).toBe(true);
    expect(c.incident.mission).toBeGreaterThan(1000);
  });

  test('broken files are listed with a plain reason and never throw', () => {
    const wrongPlace = sample.replace('"level": "neighborhood"', '"level": "moon-base"');
    const out = checkCallFiles(
      [
        { file: 'a.json', text: '{ not json' },
        { file: 'b.json', text: '{"id": "x"}' },
        { file: 'c.json', text: wrongPlace },
        { file: 'd.json', text: sample },
        { file: 'e.json', text: sample },
        { file: 'f.json', text: 'x'.repeat(300 * 1024) },
      ],
      cat,
    );
    expect(out.map((c) => c.ok)).toEqual([false, false, false, true, false, false]);
    const reasons = out.flatMap((c) => (c.ok ? [] : [c.reason]));
    expect(reasons[0]).toMatch(/not valid JSON/);
    expect(reasons[2]).toMatch(/moon-base/);
    expect(reasons[3]).toMatch(/already has the id/);
    expect(reasons[4]).toMatch(/too big/);
  });
});
