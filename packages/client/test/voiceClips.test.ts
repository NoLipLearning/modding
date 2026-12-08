import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The missing-voice check: every line in content/voices/lines.json must have a
 * clip in packages/client/public/voice/index.json. A line with no clip plays a murmur in the game
 * (Eric hears it as "hands rubbing"), so this fails with the list of lines that need voicing.
 * Fix: run the voice run on the Mac (`bash tools/make-voices.sh`, then `npm run voices -- --index`).
 */
const root = join(__dirname, '..', '..', '..');
const lines = JSON.parse(readFileSync(join(root, 'content/voices/lines.json'), 'utf8')) as {
  voice: string;
  key: string;
  text: string;
}[];
const clips = (
  JSON.parse(readFileSync(join(root, 'packages/client/public/voice/index.json'), 'utf8')) as {
    clips: Record<string, string>;
  }
).clips;

/**
 * Lines that fill in a name, address or reason while the game runs ("{address}") can't be voiced
 * ahead of time as written. The explicit marker is the `{placeholder}` itself; nothing else is skipped.
 */
const FILLED_AT_RUNTIME = /\{[a-zA-Z]+\}/;

/** Lines known to have no clip when this check was added (Dec 8, 2026): none. New gaps fail. */
const KNOWN_MISSING: string[] = [];

describe('voice clips', () => {
  it('every spoken line has a recorded clip', () => {
    const missing = lines
      .filter((l) => !FILLED_AT_RUNTIME.test(l.text))
      .filter((l) => !clips[`${l.voice}/${l.key}`])
      .map((l) => `${l.voice}/${l.key}  "${l.text}"`)
      .filter((id) => !KNOWN_MISSING.includes(id.split('  ')[0]!));
    expect(missing, `Lines with no clip (voice them on the Mac):\n${missing.join('\n')}`).toEqual([]);
  });

  it('the list of lines is not empty (the check really ran)', () => {
    expect(lines.length).toBeGreaterThan(1000);
  });
});
