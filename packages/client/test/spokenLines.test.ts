import { readdirSync, readFileSync } from 'node:fs';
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

  test("every line and choice in the calls' conversations", () => {
    type Step = { who?: string; say?: unknown };
    type Scene = { nodes: { steps: Step[]; fork?: { choices: Step[] } }[] };
    const voice = (who: string): string =>
      who === 'officer' || who === 'dispatch'
        ? who
        : who === 'driver' || /^extra\d$/.test(who)
          ? 'driver'
          : 'civilian';
    const dir = join(root, 'content/incidents');
    const said = readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .flatMap((f) => read<{ scenes?: Scene[] }>(`content/incidents/${f}`).scenes ?? [])
      .flatMap((s) => s.nodes)
      .flatMap((n) => [
        ...n.steps.map((x) => ({ voice: voice(x.who ?? 'officer'), say: x.say })),
        ...(n.fork?.choices ?? []).map((x) => ({ voice: 'officer', say: x.say })),
      ])
      .flatMap((x) => words(x.say).map((text) => ({ voice: x.voice, text })))
      .filter((l) => /[a-z]/i.test(l.text) && !l.text.includes('{'));
    expect(said.length).toBeGreaterThan(3000);
    expect(notListed(said)).toEqual([]);
  });
});
