import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { lineKey } from '@ci/shared';

const root = join(import.meta.dirname, '../../..');
// Loaded by path: the tools sit outside this package's own TypeScript project.
const { spokenInCode } = (await import(join(root, 'tools/spoken.ts'))) as {
  spokenInCode: (dir: string) => { voice: string; text: string }[];
};
const read = <T>(f: string): T => JSON.parse(readFileSync(join(root, f), 'utf8')) as T;
const listed = new Set(
  read<{ voice: string; key: string }[]>('content/voices/lines.json').map((l) => `${l.voice}/${l.key}`),
);
const notListed = (lines: { voice: string; text: string }[]): string[] =>
  lines.filter((l) => !listed.has(`${l.voice}/${lineKey(l.text)}`)).map((l) => `${l.voice}: ${l.text}`);
const words = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(words) : [];

/** A line that isn't on the list never gets recorded, and nothing else says so: it plays as a murmur. */
describe('every spoken line is on the recording list (npm run voices)', () => {
  test("lines written into the rules' code", () => {
    const spoken = spokenInCode(join(root, 'packages/sim/src'));
    expect(spoken.length).toBeGreaterThan(300);
    expect(notListed(spoken)).toEqual([]);
  });

  test('small talk by mic, and what each kind of driver says', () => {
    const common = read<{ chat: { officer: unknown; reply: unknown } }>('content/dialogue/common.json');
    const people = read<{ personalities: { lines: unknown }[] }>('content/dialogue/personalities.json');
    const said = (voice: string, v: unknown) =>
      words(v)
        .filter((t) => !t.includes('{'))
        .map((text) => ({ voice, text }));
    expect(
      notListed([
        ...said('officer', common.chat.officer),
        ...said('driver', common.chat.reply),
        ...people.personalities.flatMap((p) => said('driver', p.lines)),
      ]),
    ).toEqual([]);
  });
});
