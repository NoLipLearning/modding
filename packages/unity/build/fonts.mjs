// The fonts of today's display and menus, out of the packages the browser game already uses, as plain .ttf data:
// the web's .woff is the same font with every table squeezed (zlib). Both fonts are free to sell with (OFL).
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Buffer } from 'node:buffer';
import { inflateSync } from 'node:zlib';

const from = resolve(dirname(fileURLToPath(import.meta.url)), '../../../node_modules/@fontsource');
/** What `packages/client/src/main.ts` loads. */
export const FONTS = [
  ['Barlow Condensed', 'barlow-condensed', [500, 600, 700]],
  ['Barlow', 'barlow', [400, 500, 600]],
  ['IBM Plex Mono', 'ibm-plex-mono', [400, 500, 600]],
].flatMap(([name, folder, weights]) => weights.map((weight) => ({ name, folder, weight, file: `${folder}-${weight}` }))); // prettier-ignore

/** .woff to .ttf. */
export function plain(woff) {
  const n = woff.readUInt16BE(12);
  const head = Buffer.alloc(12 + n * 16);
  woff.copy(head, 0, 4, 8);
  head.writeUInt16BE(n, 4);
  const top = 2 ** Math.floor(Math.log2(n));
  head.writeUInt16BE(top * 16, 6);
  head.writeUInt16BE(Math.log2(top), 8);
  head.writeUInt16BE((n - top) * 16, 10);
  const parts = [head];
  let at = head.length;
  for (let i = 0; i < n; i++) {
    const d = 44 + i * 20;
    const [offset, squeezed, length] = [4, 8, 12].map((k) => woff.readUInt32BE(d + k));
    const raw = woff.subarray(offset, offset + squeezed);
    const table = squeezed < length ? inflateSync(raw) : raw;
    const o = 12 + i * 16;
    woff.copy(head, o, d, d + 4);
    woff.copy(head, o + 4, d + 16, d + 20);
    head.writeUInt32BE(at, o + 8);
    head.writeUInt32BE(length, o + 12);
    const room = Buffer.alloc((length + 3) & ~3);
    table.copy(room);
    parts.push(room);
    at += room.length;
  }
  return Buffer.concat(parts);
}

/** One of `FONTS` by its file's name, such as `barlow-500`. */
export function letter(file) {
  const { folder, weight } = FONTS.find((f) => f.file === file);
  return plain(readFileSync(`${from}/${folder}/files/${folder}-latin-${weight}-normal.woff`));
}

/** Writes `barlow-500.<ext>` and so on, and `fonts.json`, which says what they are called. */
export function writeFonts(to, ext = 'bytes') {
  mkdirSync(to, { recursive: true });
  for (const f of FONTS) writeFileSync(`${to}/${f.file}.${ext}`, letter(f.file));
  writeFileSync(
    `${to}/fonts.json`,
    JSON.stringify(FONTS.map(({ name, weight, file }) => ({ name, weight, file }))),
  );
  return readdirSync(to);
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log(writeFonts(process.argv[2], process.argv[3]));
