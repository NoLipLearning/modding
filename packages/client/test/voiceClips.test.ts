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

/**
 * Lines known to have no clip. New gaps fail. Dec 19: the 24 after-call radio lines
 * (content/dialogue/afterCall.json) were never in the voice list; they are now, and wait for the
 * next voice run on Eric's computer. Delete them from here once they are voiced.
 */
const KNOWN_MISSING: string[] = [
  'civilian/give-me-a-second-im-checking-ce0a0d',
  'civilian/i-can-get-the-strip-keep-88d98b',
  'civilian/i-got-the-time-ill-write-64a2d6',
  'civilian/i-had-a-whole-opening-worked-2f8ab9',
  'civilian/i-heard-her-the-first-time-2410bd',
  'civilian/ill-check-the-seat-before-we-6f44df',
  'civilian/ill-finish-the-notes-you-drive-5f2b30',
  'civilian/ill-take-the-second-statement-if-cf9a11',
  'civilian/ill-talk-to-her-you-take-ab2a15',
  'civilian/lets-get-back-behind-the-car-d3d253',
  'civilian/that-place-eats-quarters-im-still-e1968c',
  'civilian/want-me-to-do-the-talking-080c80',
  'dispatch/copy-if-youre-transporting-call-in-746efc',
  'dispatch/copy-stay-off-the-roadway-ill-968d3c',
  'dispatch/copy-twelve-ill-close-it-out-1300f4',
  'dispatch/copy-twelve-ill-keep-the-channel-01dbce',
  'dispatch/copy-twelve-mark-down-what-time-9b2a6e',
  'dispatch/copy-watch-your-step-picking-those-b81145',
  'dispatch/got-your-copy-twelve-i-was-39b89c',
  'dispatch/ive-got-the-market-manager-on-4c572d',
  'dispatch/the-callers-still-inside-spin-cycle-ae425e',
  'dispatch/twelve-i-need-a-head-count-adec10',
  'dispatch/twelve-youre-back-in-service-ce07d0',
  'dispatch/twelve-youre-clear-ill-get-the-c7c7e6',
];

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
