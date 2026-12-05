import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AFTERMATHS } from '@ci/sim';
import { DEMO_CALLS, demoCalls, demoEndText } from '../src/demo';

const dir = join(__dirname, '../../../content/incidents');
const ids = readdirSync(dir).map(
  (f) => (JSON.parse(readFileSync(join(dir, f), 'utf8')) as { id: string }).id,
);

describe('the demo (D10)', () => {
  it('names calls that exist', () => {
    for (const id of DEMO_CALLS) expect(ids).toContain(id);
  });
  it('keeps the three calls and the crash calls only', () => {
    const all = ids.map((id) => ({ id })) as Parameters<typeof demoCalls>[0];
    const kept = demoCalls(all).map((i) => i.id);
    expect(kept.filter((id) => !AFTERMATHS.includes(id as never)).sort()).toEqual([...DEMO_CALLS].sort());
  });
  it('closes on the full game', () => {
    expect(demoEndText(40, 13).lines[0]).toContain('40 calls, 13 story cases');
  });
});
