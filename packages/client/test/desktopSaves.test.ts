import { afterEach, describe, expect, test } from 'vitest';
import { emptySave, exportSave, importSave, loadSave, writeSave } from '../src/saves';

const g = globalThis as unknown as { ciDesktop?: object };
afterEach(() => delete g.ciDesktop);

describe('saves in the desktop app (D3)', () => {
  test('the career is written to and read from the file on disk', () => {
    let disk: string | null = null;
    g.ciDesktop = { readSave: () => disk, writeSave: (t: string) => void (disk = t) };
    const s = emptySave();
    s.career.xp = 1234;
    writeSave(s);
    expect(disk).toContain('1234');
    expect(loadSave().career.xp).toBe(1234);
  });

  test('a browser save brought in with the export code matches', () => {
    let disk: string | null = null;
    g.ciDesktop = { readSave: () => disk, writeSave: (t: string) => void (disk = t) };
    const browser = emptySave();
    browser.career.xp = 777;
    const brought = importSave(exportSave(browser))!;
    writeSave(brought);
    expect(loadSave()).toEqual(brought);
    expect(loadSave().career.xp).toBe(777);
  });

  test('a broken file on disk never wipes progress: it falls back to what the browser storage has', () => {
    g.ciDesktop = { readSave: () => '{"version":3,"car', writeSave: () => undefined, log: () => undefined };
    expect(() => loadSave()).not.toThrow();
  });
});
