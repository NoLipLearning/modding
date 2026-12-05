/**
 * Where the game's downloads land in the desktop app (plan D4). A browser asks where to save;
 * the app puts clips and incident videos straight into Videos/Critical Incident and saves the rest
 * (a save file, a level) in Downloads, never over an older file.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { extname, basename, join } from 'node:path';

const VIDEO = new Set(['.webm', '.mp4', '.mkv', '.gif']);

/** A free path in `dir` for `name`: name.webm, then name (2).webm, name (3).webm... */
export function freePath(dir, name, exists = existsSync) {
  const ext = extname(name);
  const stem = basename(name, ext);
  let p = join(dir, name);
  for (let i = 2; exists(p) && i < 1000; i++) p = join(dir, `${stem} (${i})${ext}`);
  return p;
}

/** The folder and full path a download goes to. `dirs` = { videos, downloads }. */
export function downloadPath(name, dirs, exists = existsSync) {
  const safe = basename(String(name || 'download')).replace(/[<>:"/\\|?*]/g, '_') || 'download';
  const video = VIDEO.has(extname(safe).toLowerCase());
  const dir = video ? join(dirs.videos, 'Critical Incident') : dirs.downloads;
  return { dir, path: freePath(dir, safe, exists), video };
}

/** Hooks the window's session so downloads save without a dialog; `log` gets one line each. */
const hooked = new WeakSet();
export function routeDownloads(session, dirs, log, shell) {
  if (hooked.has(session)) return;
  hooked.add(session);
  session.on('will-download', (_e, item) => {
    const { dir, path, video } = downloadPath(item.getFilename(), dirs());
    mkdirSync(dir, { recursive: true });
    item.setSavePath(path);
    item.once('done', (_ev, state) => {
      log(`download ${state}: ${path}`);
      if (state === 'completed' && video) shell.showItemInFolder(path);
    });
  });
}
