import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
// @ts-expect-error plain JS module of the desktop app
import { BACKUPS, createSaveStore } from '../src/saves.js';

type Store = {
  file: string;
  read(): string | null;
  write(t: string): boolean;
  backup(now?: Date): string | null;
  log(l: string): void;
  tail(n?: number): string;
};

describe('desktop saves on disk (D3)', () => {
  test('writes whole files, reads them back, and keeps a few dated backups', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-saves-'));
    const s = createSaveStore(dir) as Store;
    expect(s.read()).toBeNull();
    expect(s.backup()).toBeNull();
    s.write('{"version":3,"career":{"xp":10}}');
    expect(s.read()).toContain('"xp":10');
    // A write that dies half way leaves only the temp file; the real save is untouched.
    writeFileSync(`${s.file}.tmp`, '{"version":3,"car');
    expect(s.read()).toContain('"xp":10');
    for (let i = 0; i < BACKUPS + 3; i++) s.backup(new Date(Date.UTC(2026, 11, 1 + i)));
    const backups = readdirSync(dir)
      .filter((f) => f.startsWith('save-backup-'))
      .sort();
    expect(backups).toHaveLength(BACKUPS);
    expect(backups.at(-1)).toContain('2026-12-08');
    expect(existsSync(join(dir, 'save.json'))).toBe(true);
  });

  test('the log keeps the latest lines for bug reports', () => {
    const s = createSaveStore(mkdtempSync(join(tmpdir(), 'ci-log-'))) as Store;
    for (let i = 0; i < 50; i++) s.log(`line ${i}`);
    const tail = s.tail(3).split('\n');
    expect(tail).toHaveLength(3);
    expect(tail[2]).toContain('line 49');
  });
});
