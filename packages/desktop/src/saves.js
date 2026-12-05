/**
 * Saves on disk for the desktop app (plan D3). The career lives in `save.json` in the app's own
 * folder (Electron's userData), written whole to a temporary file and then renamed over the old one,
 * so killing the app mid-write can never leave half a save. Each launch keeps a dated backup copy
 * (the last BACKUPS of them). A small log file keeps the app's own messages for bug reports.
 */
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

export const BACKUPS = 5;
/** Biggest log kept before it starts again (bytes). */
export const LOG_MAX = 256 * 1024;

export function createSaveStore(dir) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'save.json');
  const logFile = join(dir, 'app.log');
  return {
    file,
    /** The save's text, or null before the first one. */
    read() {
      try {
        return readFileSync(file, 'utf8');
      } catch {
        return null;
      }
    },
    /** Whole-file write: temp file, then rename (atomic on the same disk). */
    write(text) {
      if (typeof text !== 'string' || text.length > 4 * 1024 * 1024) return false;
      const tmp = `${file}.tmp`;
      writeFileSync(tmp, text);
      renameSync(tmp, file);
      return true;
    },
    /** A dated copy of the save at launch; only the newest BACKUPS are kept. */
    backup(now = new Date()) {
      if (!existsSync(file)) return null;
      const name = `save-backup-${now.toISOString().replace(/[:.]/g, '-')}.json`;
      copyFileSync(file, join(dir, name));
      const old = readdirSync(dir)
        .filter((f) => f.startsWith('save-backup-'))
        .sort()
        .reverse()
        .slice(BACKUPS);
      for (const f of old) rmSync(join(dir, f));
      return name;
    },
    log(line) {
      try {
        if (existsSync(logFile) && statSync(logFile).size > LOG_MAX) writeFileSync(logFile, '');
        appendFileSync(logFile, `${new Date().toISOString()} ${line}\n`);
      } catch {
        /* a log must never break the game */
      }
    },
    /** The last `n` lines of the log (attached to bug reports). */
    tail(n = 40) {
      try {
        return readFileSync(logFile, 'utf8').trimEnd().split('\n').slice(-n).join('\n');
      } catch {
        return '';
      }
    },
  };
}
