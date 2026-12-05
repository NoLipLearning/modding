import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module of the desktop app
import { downloadPath, freePath } from '../src/downloads.js';

const dirs = { videos: '/v', downloads: '/d' };

describe('desktop downloads (D4)', () => {
  it('puts clips in Videos/Critical Incident and the rest in Downloads', () => {
    expect(downloadPath('clip.webm', dirs, () => false).path).toBe(
      join('/v', 'Critical Incident', 'clip.webm'),
    );
    expect(downloadPath('save.json', dirs, () => false).path).toBe(join('/d', 'save.json'));
  });
  it('never overwrites an older file', () => {
    const taken = new Set([join('/d', 'a.webm'), join('/d', 'a (2).webm')]);
    expect(freePath('/d', 'a.webm', (p: string) => taken.has(p))).toBe(join('/d', 'a (3).webm'));
  });
  it('keeps names inside the folder', () => {
    expect(downloadPath('../../evil.webm', dirs, () => false).path).toBe(
      join('/v', 'Critical Incident', 'evil.webm'),
    );
  });
});
