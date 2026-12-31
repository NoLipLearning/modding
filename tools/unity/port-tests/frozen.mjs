import { URL } from 'node:url';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// File digests from reference/typescript f796a634cb80666fb106ec8de1d876f34fde5483.
export function pinned(files) {
  for (const [name, digest] of Object.entries(files)) {
    const raw = readFileSync(new URL('../../../' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
    if (createHash('sha256').update(raw).digest('hex') !== digest) throw Error('Reference changed ' + name);
  }
}
export function stats(ms) {
  console.error('Node computation ms', ms, 'peak KiB', process.resourceUsage().maxRSS);
}
