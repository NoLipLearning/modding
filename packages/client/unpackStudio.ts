import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Expand once at build time. Browsers fetch single AAC clips, never an entire pack. */
export function unpackStudio(root = fileURLToPath(new URL('../../', import.meta.url))) {
  const dir = join(root, 'content/voice-packs');
  const dest = join(root, 'packages/client/public/voice/studio');
  const parts = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as Record<
    string,
    [number, number, number, string]
  >;
  let pack = -1;
  let bytes: Buffer = Buffer.alloc(0);
  for (const [key, [id, offset, size, hash]] of Object.entries(parts)) {
    if (!/^[a-z]+\/[a-z0-9-]+$/.test(key) || !Number.isSafeInteger(id)) throw Error('Invalid pack key');
    const file = join(dest, key + '.m4a');
    const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
    if (existsSync(file) && sha(readFileSync(file)) === hash) continue;
    if (id !== pack) {
      bytes = readFileSync(join(dir, 'voices-' + String(id).padStart(2, '0') + '.bin'));
      pack = id;
    }
    const clip = bytes.subarray(offset, offset + size);
    if (clip.length !== size || sha(clip) !== hash) throw Error('Invalid clip ' + key);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, clip);
  }
}
